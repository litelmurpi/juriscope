import { readFile, rename, mkdir, writeFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { gzip, gunzip } from "node:zlib";
import { sql } from "drizzle-orm";
import { isOfficialSignatureFooter } from "@juriscope/legal-engine";
import { getDb } from "../../db/index";
import {
  officialDiffCache,
  officialDocuments,
  officialMetadataCache,
  type CachedPairingPayload,
  type CachedPasalWorkPayload,
} from "../../db/schema/official-documents";
import type { OfficialDiffApiResponse } from "./diff-types";
import { MAX_ON_DEMAND_PAGES, parserVersion } from "./extract";
import { characterCount, garbledTextLayerLines, isGarbledTextLayerLine, isOfficialPdfArtifact, repairOcrLines } from "./layout";
import { missingCatalogPdfs, type OfficialDocument, type OfficialDocumentResult, type OfficialNode } from "./types";

type Ready = Extract<OfficialDocumentResult, { state: "ready" }>;
export type ReadyDiffPayload = Extract<OfficialDiffApiResponse, { state: "ready" }>;

export const DIFF_CACHE_VERSION = "official-diff-v7";
export const legacyParserVersions = ["official-layout-6", "official-layout-5"] as const;
const DOC_L1_TTL_MS = 30 * 60_000;
const PARTIAL_DOC_L1_TTL_MS = 15_000;
const DOC_L1_MAX_ENTRIES = 24;
const DOC_L1_MAX_BYTES = 48 * 1024 * 1024;
const META_L1_TTL_MS = 30 * 60_000;
const META_L1_MAX_ENTRIES = 200;
const META_L2_TTL_MS = 24 * 60 * 60_000;
const DIFF_L1_TTL_MS = 30 * 60_000;
const DIFF_L1_MAX_ENTRIES = 32;
const DIFF_L2_TTL_MS = 7 * 24 * 60 * 60_000;
const EVICTION_WRITE_INTERVAL = 10;
const EVICTION_TIME_INTERVAL_MS = 5 * 60_000;

const compress = promisify(gzip);
const decompress = promisify(gunzip);

export interface CachedMetadataRecord {
  work: CachedPasalWorkPayload;
  sourceUrl: string | null;
  sourceCandidates: string[];
  fetchedAt: number;
  expiresAt: number;
}

interface DocCacheEntry {
  result: Ready;
  expires: number;
  bytes: number;
}

interface MetaCacheEntry {
  record: CachedMetadataRecord;
  l1Expires: number;
}

interface PairingCacheEntry {
  pairing: CachedPairingPayload;
  expires: number;
}

interface DiffCacheEntry {
  payload: ReadyDiffPayload;
  expires: number;
}

interface GlobalCacheStore {
  docs: Map<string, DocCacheEntry>;
  docBytes: number;
  meta: Map<string, MetaCacheEntry>;
  pairing: Map<string, PairingCacheEntry>;
  diffs: Map<string, DiffCacheEntry>;
  docWritesSinceEviction: number;
  docLastEvictionAt: number;
  diffWritesSinceEviction: number;
  diffLastEvictionAt: number;
}

const GLOBAL_CACHE_KEY = "__juriscopeOfficialCachesV4";

function getCacheStore(): GlobalCacheStore {
  const g = globalThis as typeof globalThis & { [GLOBAL_CACHE_KEY]?: GlobalCacheStore };
  if (!g[GLOBAL_CACHE_KEY]) {
    g[GLOBAL_CACHE_KEY] = {
      docs: new Map(),
      docBytes: 0,
      meta: new Map(),
      pairing: new Map(),
      diffs: new Map(),
      docWritesSinceEviction: 0,
      docLastEvictionAt: 0,
      diffWritesSinceEviction: 0,
      diffLastEvictionAt: 0,
    };
  }
  return g[GLOBAL_CACHE_KEY];
}

export function resetOfficialCachesForTest() {
  const store = getCacheStore();
  store.docs.clear();
  store.docBytes = 0;
  store.meta.clear();
  store.pairing.clear();
  store.diffs.clear();
  store.docWritesSinceEviction = 0;
  store.docLastEvictionAt = 0;
  store.diffWritesSinceEviction = 0;
  store.diffLastEvictionAt = 0;
}

function localPath(frbr: string) {
  return join(process.cwd(), ".cache", "official-documents", frbr.replaceAll("/", "_") + ".json");
}

function cleanCachedDocument(result: Ready): Ready {
  const pages = new Set<number>();
  let removed = 0;
  let retained = 0;
  const ocr = result.document.extraction.method === "ocr";
  const visit = (nodes: OfficialNode[]) => {
    for (const node of nodes) {
      node.lines = node.lines.filter((line) => !isOfficialPdfArtifact(line.text));
      if (ocr) repairOcrLines(node.lines);
      const badLines = garbledTextLayerLines(node.lines);
      if (badLines.length) {
        const rejected = new Set(badLines);
        node.lines = node.lines.filter((line) => !rejected.has(line));
        for (const { page, text } of badLines) {
          pages.add(page);
          removed += characterCount(text);
        }
      }
      for (const line of node.lines) {
        if (!line.cells && isOfficialSignatureFooter(line.text)) line.furniture = "copy-mark";
        retained += characterCount(line.text);
      }
      if (node.heading && isGarbledTextLayerLine(node.heading)) node.heading = null;
      visit(node.children);
    }
  };
  visit(result.document.nodes);
  if (removed) {
    const { extraction } = result.document;
    if (extraction.method === "text-layer") extraction.coverage *= retained / (retained + removed);
    extraction.issues.push(`Bagian teks yang rusak tidak ditampilkan pada halaman ${[...pages].sort((a, b) => a - b).join(", ")}.`);
    for (const item of result.outline) {
      if (item.heading && isGarbledTextLayerLine(item.heading)) item.heading = null;
    }
  }
  return result;
}

function deleteDocFromL1(store: GlobalCacheStore, frbr: string) {
  const existing = store.docs.get(frbr);
  if (existing) {
    store.docBytes = Math.max(0, store.docBytes - existing.bytes);
    store.docs.delete(frbr);
  }
}

export function peekMemoryCachedDocument(frbr: string, version = parserVersion): Ready | undefined {
  const key = frbr.replace(/^\//, "").toLowerCase();
  const store = getCacheStore();
  const cached = store.docs.get(key);
  if (!cached) return undefined;
  if (cached.expires <= Date.now()) {
    deleteDocFromL1(store, key);
    return undefined;
  }
  if (cached.result.document.extraction.parserVersion !== version) return undefined;
  // Refresh LRU order
  store.docs.delete(key);
  store.docs.set(key, cached);
  return cached.result;
}

export function rememberCachedDocument(result: Ready): void {
  const key = result.document.frbr.replace(/^\//, "").toLowerCase();
  const store = getCacheStore();
  const partial = missingCatalogPdfs(result.document).length > 0;
  const existing = store.docs.get(key);
  if (partial && existing && existing.expires > Date.now() && !missingCatalogPdfs(existing.result.document).length) return;
  deleteDocFromL1(store, key);
  const estimatedBytes = Buffer.byteLength(JSON.stringify(result.document), "utf8");
  store.docs.set(key, {
    result,
    expires: Date.now() + (partial ? PARTIAL_DOC_L1_TTL_MS : DOC_L1_TTL_MS),
    bytes: estimatedBytes,
  });
  store.docBytes += estimatedBytes;

  while (
    store.docs.size > DOC_L1_MAX_ENTRIES ||
    (store.docBytes > DOC_L1_MAX_BYTES && store.docs.size > 1)
  ) {
    const oldestKey = store.docs.keys().next().value;
    if (!oldestKey) break;
    deleteDocFromL1(store, oldestKey);
  }
}

export async function readLocalDocument(frbr: string, version = parserVersion) {
  if (process.env.NODE_ENV === "production") return;
  try {
    const result: Ready = JSON.parse(await readFile(localPath(frbr), "utf8"));
    if (result.state === "ready" && result.document.frbr === frbr &&
        result.document.extraction.parserVersion === version &&
        !missingCatalogPdfs(result.document).length) return cleanCachedDocument(result);
  } catch { /* Optional cache can be absent or stale. */ }
}

export async function writeLocalDocument(result: Ready) {
  if (missingCatalogPdfs(result.document).length) return;
  const filename = localPath(result.document.frbr);
  const temporary = filename + "." + randomUUID();
  await mkdir(dirname(filename), { recursive: true });
  try {
    await writeFile(temporary, JSON.stringify(result));
    await rename(temporary, filename);
  } finally { await unlink(temporary).catch(() => undefined); }
}

export async function readCachedDocument(
  frbr: string,
  strategy: "current" | "legacy-offline" | "legacy" = "current",
): Promise<Ready | undefined> {
  const normalized = frbr.replace(/^\//, "").toLowerCase();
  const offlineOnly = strategy === "legacy-offline";
  const versions = strategy === "current" ? [parserVersion, ...legacyParserVersions] : legacyParserVersions;
  const usable = ({ document }: Ready) => !offlineOnly || document.extraction.method === "ocr" ||
    document.pageCount > MAX_ON_DEMAND_PAGES;
  const memHit = peekMemoryCachedDocument(normalized, versions[0]);
  if (memHit && usable(memHit)) return memHit;

  try {
    const db = getDb();
    if (db) {
      const acceptedVersions = sql.join(versions.map((version) => sql`${version}`), sql`, `);
      const offlineFilter = offlineOnly ? sql`and (method = 'ocr' or page_count > ${MAX_ON_DEMAND_PAGES})` : sql``;
      const data = await db.execute<{ payload: string; outline: Ready["outline"] }>(sql`
        with touched as (
          update ${officialDocuments} set last_read_at = now()
          where frbr = ${normalized} and parser_version in (${acceptedVersions})
            ${offlineFilter}
            and last_read_at <= now() - interval '1 hour'
        )
        select encode(bytes_compressed, 'base64') as payload, outline
        from ${officialDocuments}
        where frbr = ${normalized} and parser_version in (${acceptedVersions})
          ${offlineFilter}
      `);
      const [row] = "rows" in data ? data.rows : data;
      if (row) {
        const document: OfficialDocument = JSON.parse((await decompress(Buffer.from(row.payload, "base64"))).toString("utf8"));
        const result: Ready = { state: "ready", document, outline: row.outline };
        if (versions.some((version) => document.extraction.parserVersion === version) &&
            !missingCatalogPdfs(document).length && usable(result)) {
          cleanCachedDocument(result);
          rememberCachedDocument(result);
          return result;
        }
      }
    }
  } catch { /* The optional database or migration may not be available. */ }
  for (const version of versions) {
    const memory = peekMemoryCachedDocument(normalized, version);
    if (memory && usable(memory)) return memory;
    const local = await readLocalDocument(normalized, version);
    if (local && usable(local)) {
      rememberCachedDocument(local);
      return local;
    }
  }
}

export function selectNodes(nodes: OfficialNode[], ids: string[]) {
  const found = new Map<string, OfficialNode>();
  const wanted = new Set(ids);
  const visit = (list: OfficialNode[]) => {
    for (const node of list) {
      if (wanted.has(node.id)) found.set(node.id, node);
      visit(node.children);
    }
  };
  visit(nodes);
  return ids.flatMap((id) => found.get(id) ?? []);
}

// An older deployment never overwrites a row that a newer parser wrote ("official-layout-8" over "-7").
const parserVersionNumber = Number(/(\d+)$/.exec(parserVersion)?.[1] ?? 0);

export async function writeCachedDocument(result: Ready, pinned = false) {
  if (result.document.extraction.parserVersion !== parserVersion || missingCatalogPdfs(result.document).length) return false;
  rememberCachedDocument(result);
  const db = getDb();
  if (!db) {
    if (process.env.NODE_ENV !== "production") {
      await writeLocalDocument(result).catch(() => undefined);
    }
    return false;
  }

  const { frbr, extraction, pageCount } = result.document;
  try {
    const payload = await compress(JSON.stringify(result.document));
    await db.execute(sql`
      insert into official_documents (frbr, parser_version, method, page_count, bytes_compressed, outline, pinned, extracted_at)
      values (${frbr}, ${parserVersion}, ${extraction.method}, ${pageCount},
        decode(${payload.toString("base64")}, 'base64'), ${JSON.stringify(result.outline)}::jsonb, ${pinned}, ${extraction.extractedAt}::timestamptz)
      on conflict (frbr) do update set
        parser_version = excluded.parser_version, method = excluded.method, page_count = excluded.page_count,
        bytes_compressed = excluded.bytes_compressed, outline = excluded.outline,
        pinned = official_documents.pinned or excluded.pinned, extracted_at = excluded.extracted_at, last_read_at = now()
      where coalesce(substring(official_documents.parser_version from '([0-9]+)$')::int, 0) < ${parserVersionNumber}
        or (official_documents.parser_version = excluded.parser_version
          and official_documents.extracted_at <= excluded.extracted_at)
    `);
  } catch {
    if (process.env.NODE_ENV !== "production") {
      await writeLocalDocument(result).catch(() => undefined);
    }
    return false;
  }

  const store = getCacheStore();
  store.docWritesSinceEviction += 1;
  const now = Date.now();
  if (
    store.docWritesSinceEviction >= EVICTION_WRITE_INTERVAL ||
    now - store.docLastEvictionAt >= EVICTION_TIME_INTERVAL_MS
  ) {
    store.docWritesSinceEviction = 0;
    store.docLastEvictionAt = now;
    const configured = Math.floor(Number(process.env.OFFICIAL_CACHE_MAX_MB) * 1024 ** 2);
    const budget = Number.isSafeInteger(configured) && configured > 0 ? configured : 200 * 1024 ** 2;
    await db.execute(sql`
      with excess as (
        select coalesce(sum(octet_length(bytes_compressed)::bigint + pg_column_size(outline)), 0) - ${budget} as bytes
        from official_documents
      ), ranked as (
        select frbr, last_read_at,
          coalesce(sum(octet_length(bytes_compressed)::bigint + pg_column_size(outline)) over (
            order by last_read_at, frbr rows between unbounded preceding and 1 preceding
          ), 0) as preceding_bytes
        from official_documents
        where not pinned and (select bytes from excess) > 0
      )
      delete from official_documents as target
      using ranked, excess
      where target.frbr = ranked.frbr and not target.pinned
        and target.last_read_at = ranked.last_read_at and ranked.preceding_bytes < excess.bytes
    `).catch(() => undefined);
  }
  return true;
}

export async function readCachedMetadata(
  frbr: string,
  options?: { allowStale?: boolean },
): Promise<CachedMetadataRecord | undefined> {
  const key = frbr.replace(/^\//, "").toLowerCase();
  const allowStale = Boolean(options?.allowStale);
  const store = getCacheStore();
  const now = Date.now();
  const mem = store.meta.get(key);
  if (mem) {
    if ((allowStale || mem.record.expiresAt > now) && mem.l1Expires > now) {
      store.meta.delete(key);
      store.meta.set(key, mem);
      return mem.record;
    }
    if (!allowStale) store.meta.delete(key);
  }

  try {
    const db = getDb();
    if (!db) return allowStale ? mem?.record : undefined;
    const data = await db.execute<{
      work_json: CachedPasalWorkPayload;
      source_url: string | null;
      source_candidates: string[] | null;
      fetched_at: string | Date;
      expires_at: string | Date;
    }>(sql`
      select work_json, source_url, source_candidates, fetched_at, expires_at
      from ${officialMetadataCache}
      where frbr = ${key}
        ${allowStale ? sql`` : sql`and expires_at > now()`}
      limit 1
    `);
    const [row] = "rows" in data ? data.rows : data;
    if (!row) return allowStale ? mem?.record : undefined;
    const record: CachedMetadataRecord = {
      work: row.work_json,
      sourceUrl: row.source_url,
      sourceCandidates: Array.isArray(row.source_candidates) ? row.source_candidates : [],
      fetchedAt: new Date(row.fetched_at).getTime(),
      expiresAt: new Date(row.expires_at).getTime(),
    };
    store.meta.set(key, { record, l1Expires: now + META_L1_TTL_MS });
    while (store.meta.size > META_L1_MAX_ENTRIES) {
      const oldest = store.meta.keys().next().value;
      if (!oldest) break;
      store.meta.delete(oldest);
    }
    return record;
  } catch {
    return allowStale ? mem?.record : undefined;
  }
}

export async function writeCachedMetadata(
  frbr: string,
  payload: {
    work: CachedPasalWorkPayload;
    sourceUrl: string | null;
    sourceCandidates: string[];
  },
): Promise<void> {
  const key = frbr.replace(/^\//, "").toLowerCase();
  const now = Date.now();
  const expiresAt = now + META_L2_TTL_MS;
  const store = getCacheStore();
  const record: CachedMetadataRecord = {
    work: payload.work,
    sourceUrl: payload.sourceUrl,
    sourceCandidates: payload.sourceCandidates,
    fetchedAt: now,
    expiresAt,
  };
  store.meta.delete(key);
  store.meta.set(key, { record, l1Expires: now + META_L1_TTL_MS });
  while (store.meta.size > META_L1_MAX_ENTRIES) {
    const oldest = store.meta.keys().next().value;
    if (!oldest) break;
    store.meta.delete(oldest);
  }

  try {
    const db = getDb();
    if (!db) return;
    const expiresIso = new Date(expiresAt).toISOString();
    await db.execute(sql`
      insert into official_metadata_cache (frbr, work_json, source_url, source_candidates, fetched_at, expires_at)
      values (${key}, ${JSON.stringify(payload.work)}::jsonb, ${payload.sourceUrl},
        ${JSON.stringify(payload.sourceCandidates)}::jsonb, now(), ${expiresIso}::timestamptz)
      on conflict (frbr) do update set
        work_json = excluded.work_json,
        source_url = excluded.source_url,
        source_candidates = excluded.source_candidates,
        fetched_at = now(),
        expires_at = excluded.expires_at
    `);
  } catch { /* Non-fatal cache write error */ }
}

export async function readCachedPairing(frbr: string): Promise<CachedPairingPayload | undefined> {
  const key = frbr.replace(/^\//, "").toLowerCase();
  const store = getCacheStore();
  const now = Date.now();
  const mem = store.pairing.get(key);
  if (mem) {
    if (mem.expires > now) {
      store.pairing.delete(key);
      store.pairing.set(key, mem);
      return mem.pairing;
    }
    store.pairing.delete(key);
  }

  try {
    const db = getDb();
    if (!db) return undefined;
    const data = await db.execute<{ pairing_json: CachedPairingPayload | null }>(sql`
      select pairing_json
      from ${officialMetadataCache}
      where frbr = ${key}
        and pairing_json is not null
        and pairing_cached_at > now() - interval '24 hours'
      limit 1
    `);
    const [row] = "rows" in data ? data.rows : data;
    if (!row?.pairing_json) return undefined;
    store.pairing.set(key, { pairing: row.pairing_json, expires: now + META_L1_TTL_MS });
    while (store.pairing.size > META_L1_MAX_ENTRIES) {
      const oldest = store.pairing.keys().next().value;
      if (!oldest) break;
      store.pairing.delete(oldest);
    }
    return row.pairing_json;
  } catch {
    return undefined;
  }
}

export async function writeCachedPairing(
  frbr: string,
  pairing: CachedPairingPayload,
  workFallback?: CachedPasalWorkPayload,
): Promise<void> {
  const key = frbr.replace(/^\//, "").toLowerCase();
  const now = Date.now();
  const store = getCacheStore();
  store.pairing.delete(key);
  store.pairing.set(key, { pairing, expires: now + META_L1_TTL_MS });
  while (store.pairing.size > META_L1_MAX_ENTRIES) {
    const oldest = store.pairing.keys().next().value;
    if (!oldest) break;
    store.pairing.delete(oldest);
  }

  try {
    const db = getDb();
    if (!db) return;
    if (workFallback) {
      const expiresIso = new Date(now + META_L2_TTL_MS).toISOString();
      const sourceCandidates = workFallback.source_url ? [workFallback.source_url] : [];
      await db.execute(sql`
        insert into official_metadata_cache (
          frbr, work_json, source_url, source_candidates, pairing_json, pairing_cached_at, fetched_at, expires_at
        )
        values (
          ${key}, ${JSON.stringify(workFallback)}::jsonb, ${workFallback.source_url ?? null},
          ${JSON.stringify(sourceCandidates)}::jsonb, ${JSON.stringify(pairing)}::jsonb,
          now(), now(), ${expiresIso}::timestamptz
        )
        on conflict (frbr) do update set
          pairing_json = excluded.pairing_json,
          pairing_cached_at = now()
      `);
    } else {
      await db.execute(sql`
        update ${officialMetadataCache}
        set pairing_json = ${JSON.stringify(pairing)}::jsonb,
            pairing_cached_at = now()
        where frbr = ${key}
      `);
    }
  } catch { /* Non-fatal cache write error */ }
}

export function diffCacheKey(beforeFrbr: string, afterFrbr: string): string {
  const b = beforeFrbr.replace(/^\//, "").toLowerCase();
  const a = afterFrbr.replace(/^\//, "").toLowerCase();
  return `${b}|${a}|${parserVersion}|${DIFF_CACHE_VERSION}`;
}

export function peekMemoryCachedDiff(
  beforeFrbr: string,
  afterFrbr: string,
): ReadyDiffPayload | undefined {
  const key = diffCacheKey(beforeFrbr, afterFrbr);
  const store = getCacheStore();
  const mem = store.diffs.get(key);
  if (!mem) return undefined;
  if (mem.expires <= Date.now()) {
    store.diffs.delete(key);
    return undefined;
  }
  store.diffs.delete(key);
  store.diffs.set(key, mem);
  return mem.payload;
}

export function rememberCachedDiff(
  beforeFrbr: string,
  afterFrbr: string,
  payload: ReadyDiffPayload,
): void {
  const key = diffCacheKey(beforeFrbr, afterFrbr);
  const store = getCacheStore();
  store.diffs.delete(key);
  store.diffs.set(key, { payload, expires: Date.now() + DIFF_L1_TTL_MS });
  while (store.diffs.size > DIFF_L1_MAX_ENTRIES) {
    const oldest = store.diffs.keys().next().value;
    if (!oldest) break;
    store.diffs.delete(oldest);
  }
}

export async function readCachedDiff(
  beforeFrbr: string,
  afterFrbr: string,
): Promise<ReadyDiffPayload | undefined> {
  const mem = peekMemoryCachedDiff(beforeFrbr, afterFrbr);
  if (mem) return mem;

  const key = diffCacheKey(beforeFrbr, afterFrbr);
  try {
    const db = getDb();
    if (!db) return undefined;
    const data = await db.execute<{ payload: string }>(sql`
      with touched as (
        update ${officialDiffCache} set last_read_at = now()
        where cache_key = ${key}
          and expires_at > now()
          and last_read_at <= now() - interval '1 hour'
      )
      select encode(bytes_compressed, 'base64') as payload
      from ${officialDiffCache}
      where cache_key = ${key} and expires_at > now()
      limit 1
    `);
    const [row] = "rows" in data ? data.rows : data;
    if (!row) return undefined;
    const parsed: ReadyDiffPayload = JSON.parse(
      (await decompress(Buffer.from(row.payload, "base64"))).toString("utf8"),
    );
    rememberCachedDiff(beforeFrbr, afterFrbr, parsed);
    return parsed;
  } catch {
    return undefined;
  }
}

export async function writeCachedDiff(
  beforeFrbr: string,
  afterFrbr: string,
  payload: ReadyDiffPayload,
): Promise<boolean> {
  rememberCachedDiff(beforeFrbr, afterFrbr, payload);
  const db = getDb();
  if (!db) return false;

  const key = diffCacheKey(beforeFrbr, afterFrbr);
  const b = beforeFrbr.replace(/^\//, "").toLowerCase();
  const a = afterFrbr.replace(/^\//, "").toLowerCase();
  const expiresIso = new Date(Date.now() + DIFF_L2_TTL_MS).toISOString();

  try {
    const compressed = await compress(JSON.stringify(payload));
    await db.execute(sql`
      insert into official_diff_cache (
        cache_key, before_frbr, after_frbr, parser_version, diff_version,
        bytes_compressed, created_at, last_read_at, expires_at
      )
      values (
        ${key}, ${b}, ${a}, ${parserVersion}, ${DIFF_CACHE_VERSION},
        decode(${compressed.toString("base64")}, 'base64'), now(), now(), ${expiresIso}::timestamptz
      )
      on conflict (cache_key) do update set
        bytes_compressed = excluded.bytes_compressed,
        last_read_at = now(),
        expires_at = excluded.expires_at
    `);
  } catch {
    return false;
  }

  const store = getCacheStore();
  store.diffWritesSinceEviction += 1;
  const now = Date.now();
  if (
    store.diffWritesSinceEviction >= EVICTION_WRITE_INTERVAL ||
    now - store.diffLastEvictionAt >= EVICTION_TIME_INTERVAL_MS
  ) {
    store.diffWritesSinceEviction = 0;
    store.diffLastEvictionAt = now;
    const maxBytes = 100 * 1024 * 1024;
    await db.execute(sql`
      with expired as (
        delete from official_diff_cache where expires_at <= now()
          and parser_version = ${parserVersion} and diff_version = ${DIFF_CACHE_VERSION}
      ), excess as (
        select coalesce(sum(octet_length(bytes_compressed)::bigint), 0) - ${maxBytes} as bytes
        from official_diff_cache
        where parser_version = ${parserVersion} and diff_version = ${DIFF_CACHE_VERSION}
      ), ranked as (
        select cache_key, last_read_at,
          coalesce(sum(octet_length(bytes_compressed)::bigint) over (
            order by last_read_at, cache_key rows between unbounded preceding and 1 preceding
          ), 0) as preceding_bytes
        from official_diff_cache
        where parser_version = ${parserVersion} and diff_version = ${DIFF_CACHE_VERSION}
          and (select bytes from excess) > 0
      )
      delete from official_diff_cache as target
      using ranked, excess
      where target.cache_key = ranked.cache_key
        and target.last_read_at = ranked.last_read_at
        and ranked.preceding_bytes < excess.bytes
    `).catch(() => undefined);
  }
  return true;
}
