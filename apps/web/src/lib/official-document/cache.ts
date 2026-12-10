import { readFile, rename, mkdir, writeFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { gzip, gunzip } from "node:zlib";
import { sql } from "drizzle-orm";
import { getDb } from "../../db/index";
import { officialDocuments } from "../../db/schema/official-documents";
import { parserVersion } from "./extract";
import type { OfficialDocument, OfficialDocumentResult, OfficialNode } from "./types";

type Ready = Extract<OfficialDocumentResult, { state: "ready" }>;
const compress = promisify(gzip);
const decompress = promisify(gunzip);
const recent = new Map<string, { result: Ready; expires: number }>();

function localPath(frbr: string) {
  return join(process.cwd(), ".cache", "official-documents", frbr.replaceAll("/", "_") + ".json");
}

export async function readLocalDocument(frbr: string) {
  if (process.env.NODE_ENV === "production") return;
  try {
    const result: Ready = JSON.parse(await readFile(localPath(frbr), "utf8"));
    if (result.state === "ready" && result.document.frbr === frbr &&
        result.document.extraction.parserVersion === parserVersion) return result;
  } catch { /* Optional cache can be absent or stale. */ }
}

export async function writeLocalDocument(result: Ready) {
  const filename = localPath(result.document.frbr);
  const temporary = filename + "." + randomUUID();
  await mkdir(dirname(filename), { recursive: true });
  try {
    await writeFile(temporary, JSON.stringify(result));
    await rename(temporary, filename);
  } finally { await unlink(temporary).catch(() => undefined); }
}

export async function readCachedDocument(frbr: string): Promise<Ready | undefined> {
  const cached = recent.get(frbr);
  if (cached) {
    recent.delete(frbr);
    if (cached.expires > Date.now()) {
      recent.set(frbr, cached);
      return cached.result;
    }
  }
  try {
    const db = getDb();
    if (db) {
      const data = await db.execute<{ payload: string; outline: Ready["outline"] }>(sql`
        with touched as (
          update ${officialDocuments} set last_read_at = now()
          where frbr = ${frbr} and parser_version = ${parserVersion}
            and last_read_at <= now() - interval '1 hour'
        )
        select encode(bytes_compressed, 'base64') as payload, outline
        from ${officialDocuments}
        where frbr = ${frbr} and parser_version = ${parserVersion}
      `);
      const [row] = "rows" in data ? data.rows : data;
      if (row) {
        const document: OfficialDocument = JSON.parse((await decompress(Buffer.from(row.payload, "base64"))).toString("utf8"));
        const result: Ready = { state: "ready", document, outline: row.outline };
        recent.set(frbr, { result, expires: Date.now() + 5 * 60_000 });
        if (recent.size > 4) recent.delete(recent.keys().next().value!);
        return result;
      }
    }
  } catch { /* The optional database or migration may not be available. */ }
  return readLocalDocument(frbr);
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

export async function writeCachedDocument(result: Ready, pinned = false) {
  const db = getDb();
  if (!db) return false;
  const { frbr, extraction, pageCount } = result.document;
  const payload = await compress(JSON.stringify(result.document));
  await db.execute(sql`
    insert into official_documents (frbr, parser_version, method, page_count, bytes_compressed, outline, pinned, extracted_at)
    values (${frbr}, ${parserVersion}, ${extraction.method}, ${pageCount},
      decode(${payload.toString("base64")}, 'base64'), ${JSON.stringify(result.outline)}::jsonb, ${pinned}, ${extraction.extractedAt}::timestamptz)
    on conflict (frbr) do update set
      parser_version = excluded.parser_version, method = excluded.method, page_count = excluded.page_count,
      bytes_compressed = excluded.bytes_compressed, outline = excluded.outline,
      pinned = official_documents.pinned or excluded.pinned, extracted_at = excluded.extracted_at, last_read_at = now()
    where official_documents.extracted_at <= excluded.extracted_at
  `);
  const configured = Math.floor(Number(process.env.OFFICIAL_CACHE_MAX_MB) * 1024 ** 2);
  recent.delete(frbr);
  const budget = Number.isSafeInteger(configured) && configured > 0 ? configured : 200 * 1024 ** 2;
  // A fresh snapshot includes the committed upsert. Protect rows pinned or read while eviction was running.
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
  `);
  return true;
}
