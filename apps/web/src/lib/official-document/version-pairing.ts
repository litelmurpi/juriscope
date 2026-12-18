import "server-only";

import { getRegulation, regulationPath, searchRegulations } from "../pasal-id";
import type { RegulationKindCode } from "../regulation-catalog";
import { readCachedDocument, readCachedPairing, writeCachedPairing } from "./cache";

export type SupportedPairingKind = RegulationKindCode;

export interface AmendmentTargetInfo {
  parentType: SupportedPairingKind;
  parentNumber: string;
  parentYear: number;
  parentFrbr: string;
  amendmentOrder: number;
}

export interface PairingWorkMeta {
  frbr_uri?: string;
  title: string;
  type: string;
  type_name?: string | null;
  number?: string | null;
  year?: number | null;
  status?: string | null;
  source_url?: string | null;
}

export interface VersionCandidate {
  frbr: string;
  title: string;
  type: string;
  number: string | null;
  year: number | null;
  amendmentOrder: number;
  shortCode: string;
  status?: string | null;
}

export interface VersionPairingCurrentWork {
  frbr: string;
  title: string;
  shortCode: string;
  type: string;
  type_name?: string | null;
  number?: string | null;
  year?: number | null;
  status?: string | null;
  source_url?: string | null;
}

export interface VersionPairingDiscovery {
  status: "paired" | "unpaired";
  beforeFrbr: string | null;
  afterFrbr: string | null;
  candidates: VersionCandidate[];
  chainFrbrs: string[];
  chainStatus: "complete" | "incomplete" | "single";
  chainWarning: string | null;
  metadataStatus?: "ready" | "busy" | "offline";
  searchStatus?: "ready" | "busy" | "offline";
  unsupportedReason?: "unsupported_document_type";
  pairingReason: string;
  currentWork: VersionPairingCurrentWork | null;
}

const ORDINAL_ORDER_MAP: Record<string, number> = {
  pertama: 1,
  kesatu: 1,
  kedua: 2,
  ketiga: 3,
  keempat: 4,
  kelima: 5,
  keenam: 6,
  ketujuh: 7,
  kedelapan: 8,
  kesembilan: 9,
  kesepuluh: 10,
};

const KIND_FULL_NAME_MAP: Record<SupportedPairingKind, string> = {
  uu: "Undang-Undang",
  pp: "Peraturan Pemerintah",
  perpres: "Peraturan Presiden",
  perppu: "Peraturan Pemerintah Pengganti Undang-Undang",
  permen: "Peraturan Menteri",
  perda: "Peraturan Daerah",
};

const ORDINAL_WORD_BY_ORDER: Record<number, string> = {
  1: "Pertama",
  2: "Kedua",
  3: "Ketiga",
  4: "Keempat",
  5: "Kelima",
  6: "Keenam",
  7: "Ketujuh",
  8: "Kedelapan",
  9: "Kesembilan",
  10: "Kesepuluh",
};

const JUDICIAL_REVIEW_TYPES = new Set(["putusan", "putusan-mk", "putusan-ma", "mk", "ma"]);

export function isJudicialReviewCandidate(candidate: {
  frbr: string;
  title: string;
  type?: string | null;
}): boolean {
  const lowerType = (candidate.type ?? "").trim().toLowerCase();
  if (JUDICIAL_REVIEW_TYPES.has(lowerType)) return true;
  const lowerFrbr = candidate.frbr.toLowerCase();
  if (
    lowerFrbr.includes("/putusan/") ||
    lowerFrbr.includes("putusan-mk") ||
    lowerFrbr.includes("putusan-ma") ||
    lowerFrbr.includes("puu-") ||
    lowerFrbr.includes("/mk/") ||
    lowerFrbr.includes("/ma/")
  ) {
    return true;
  }
  const cleanTitle = candidate.title.trim();
  if (/^(?:putusan|penetapan)\b/i.test(cleanTitle)) return true;
  if (/\bPUU[-\s]?[IVXLCDM\d]+\/\d{4}\b/i.test(cleanTitle)) return true;
  if (/\b(?:mahkamah\s+konstitusi|mahkamah\s+agung)\b/i.test(cleanTitle) && /\bputusan\b/i.test(cleanTitle)) {
    return true;
  }
  return false;
}

export const isJudicialDecisionWork = isJudicialReviewCandidate;

function isCompatibleAmendmentCandidate(
  candidate: { frbr: string; title: string; type?: string | null },
  expectedType: string,
  referenceFrbr: string,
): boolean {
  if (isJudicialReviewCandidate(candidate)) return false;
  const parts = parseFrbrParts(candidate.frbr);
  const candidateType = (candidate.type || parts.type).toLowerCase();
  return candidateType === expectedType.toLowerCase() &&
    perdaJurisdiction(candidate.frbr) === perdaJurisdiction(referenceFrbr);
}

function perdaJurisdiction(frbr: string) {
  return /\/perda-((?:kab|kota|prov)-[a-z0-9-]+)\//.exec(normalizePerdaFrbr(frbr))?.[1];
}

function normalizePerdaFrbr(frbr: string) {
  return frbr
    .replace(/\/perda\/(?=(?:kab|kota|prov))/, "/perda-")
    .replace("/perda-kabupaten-", "/perda-kab-")
    .replace("/perda-provinsi-", "/perda-prov-");
}

function pairingKindName(type: SupportedPairingKind, frbr: string) {
  const jurisdiction = perdaJurisdiction(frbr);
  if (!jurisdiction) return KIND_FULL_NAME_MAP[type];
  const [level, ...name] = jurisdiction.split("-");
  const issuer = { kab: "Kabupaten", kota: "Kota", prov: "Provinsi" }[level];
  return `Peraturan Daerah ${issuer} ${name.join(" ")}`;
}

export function isLegalAmendmentRelationship(
  frbrA: string,
  titleA: string,
  frbrB: string,
  titleB: string,
): boolean {
  const normA = normalizePerdaFrbr(frbrA.replace(/^\//, "").toLowerCase());
  const normB = normalizePerdaFrbr(frbrB.replace(/^\//, "").toLowerCase());
  const targetA = parseAmendmentTarget(titleA, normA);
  const targetB = parseAmendmentTarget(titleB, normB);
  if (targetB?.parentFrbr === normA || targetA?.parentFrbr === normB) {
    return true;
  }
  if (targetA && targetB && targetA.parentFrbr === targetB.parentFrbr) {
    return true;
  }
  return false;
}

function findMissingIntermediateOrders(
  candidates: VersionCandidate[],
  maxOrder: number,
): number[] {
  if (maxOrder <= 1) return [];
  const presentOrders = new Set(
    candidates.map((c) => c.amendmentOrder).filter((order) => order > 0),
  );
  const missing: number[] = [];
  for (let order = 1; order < maxOrder; order++) {
    if (!presentOrders.has(order)) missing.push(order);
  }
  return missing;
}

// The search index can miss an intermediate amendment (UU 15/2019 between UU 12/2011 and UU 13/2022), but the
// newest amendment's own preamble cites it: "sebagaimana telah diubah dengan Undang-Undang Nomor 15 Tahun 2019".
// Only an already cached document is read; each cited work is confirmed through its own title.
const CITED_AMENDMENT_RE =
  /diubah(?:\s+terakhir)?\s+dengan\s+(Undang-Undang|Peraturan Pemerintah Pengganti Undang-Undang|Peraturan Pemerintah|Peraturan Presiden)\s+Nomor\s+(\d+)\s+Tahun\s+(\d{4})/gi;

async function citedEarlierAmendments(
  candidates: VersionCandidate[],
  parent: { parentType: SupportedPairingKind; parentNumber: string; parentYear: number },
): Promise<VersionCandidate[]> {
  const latest = [...candidates].sort((a, b) => b.amendmentOrder - a.amendmentOrder)[0];
  if (!latest || latest.amendmentOrder < 2) return [];
  const cached = await readCachedDocument(latest.frbr);
  if (!cached) return [];
  const text = cached.document.nodes
    .filter((node) => node.kind === "approval" || node.kind === "considering" || node.label === "Pasal I")
    .flatMap((node) => node.lines.filter((line) => !line.furniture).map((line) => line.text))
    .join(" ")
    .replace(/Undang-\s+Undang/g, "Undang-Undang")
    .replace(/\s+/g, " ");
  const known = new Set(candidates.map((c) => c.frbr));
  const found: VersionCandidate[] = [];
  for (const [, phrase, number, year] of text.matchAll(CITED_AMENDMENT_RE)) {
    const type = normalizeKindFromPhrase(phrase);
    const frbr = `akn/id/act/${type}/${year}/${number}`;
    if (!type || known.has(frbr)) continue;
    known.add(frbr);
    const meta = await getRegulation(frbr);
    const title = meta.state === "ready" ? meta.work.title : "";
    if (title && matchesParentReference(title, parent)) {
      found.push(toCandidate({ frbr, title, type, year: Number(year), status: meta.state === "ready" ? meta.work.status : null }));
    }
  }
  return found;
}

async function resolveMissingIntermediateCandidates(params: {
  candidates: VersionCandidate[];
  maxOrder: number;
  parentType: SupportedPairingKind;
  parentNumber: string;
  parentYear: number;
  referenceFrbr: string;
}): Promise<{
  candidates: VersionCandidate[];
  chainStatus: "complete" | "incomplete";
  chainWarning: string | null;
}> {
  let current = params.candidates;
  let missingOrders = findMissingIntermediateOrders(current, params.maxOrder);

  if (missingOrders.length > 0) {
    const kindName = pairingKindName(params.parentType, params.referenceFrbr);
    const baseCite = `${kindName} Nomor ${params.parentNumber} Tahun ${params.parentYear}`;
    const targetedQueries = missingOrders.slice(0, 3).map((order) => {
      const ordWord = ORDINAL_WORD_BY_ORDER[order];
      if (order === 1) {
        return `Perubahan atas ${baseCite}`.slice(0, 120);
      }
      return ordWord
        ? `Perubahan ${ordWord} atas ${baseCite}`.slice(0, 120)
        : `Perubahan ke-${order} atas ${baseCite}`.slice(0, 120);
    });

    const searches = await Promise.all(
      targetedQueries.map((q) =>
        withBudget(searchRegulations(q, 10), { state: "offline", results: [] }),
      ),
    );

    const extra: VersionCandidate[] = [];
    for (const search of searches) {
      for (const hit of search.results) {
        const validId = hit.id ? regulationPath(hit.id)?.toLowerCase() : null;
        if (!validId) continue;
        if (
          !isCompatibleAmendmentCandidate(
            { frbr: validId, title: hit.title, type: hit.kind },
            params.parentType,
            params.referenceFrbr,
          )
        ) {
          continue;
        }
        if (
          matchesParentReference(hit.title, {
            parentType: params.parentType,
            parentNumber: params.parentNumber,
            parentYear: params.parentYear,
          })
        ) {
          extra.push(
            toCandidate({
              frbr: validId,
              title: hit.title,
              type: hit.kind,
              year: hit.year,
              status: hit.status,
            }),
          );
        }
      }
    }

    if (extra.length > 0) {
      current = mergeCandidates([...current, ...extra]);
      missingOrders = findMissingIntermediateOrders(current, params.maxOrder);
    }
  }

  if (missingOrders.length > 0 && params.parentType !== "perda") {
    const cited = await withBudget(citedEarlierAmendments(current, params), []);
    if (cited.length > 0) {
      current = mergeCandidates([...current, ...cited]);
      missingOrders = findMissingIntermediateOrders(current, params.maxOrder);
    }
  }

  if (missingOrders.length > 0) {
    const parentShort = formatVersionShortCode(
      params.parentType,
      params.parentNumber,
      params.parentYear,
    );
    return {
      candidates: current,
      chainStatus: "incomplete",
      chainWarning: `Rantai perubahan belum lengkap: versi Perubahan ke-${missingOrders.join(", ")} atas ${parentShort} tidak ditemukan otomatis. Kamu tetap dapat memilih peraturan pembanding secara manual.`,
    };
  }

  return {
    candidates: current,
    chainStatus: "complete",
    chainWarning: null,
  };
}

const VALID_KINDS = new Set<SupportedPairingKind>([
  "uu",
  "pp",
  "perpres",
  "perppu",
  "permen",
  "perda",
]);

const DISCOVERY_TIMEOUT_MS = 4500;

function withBudget<T>(promise: Promise<T>, fallback: T, timeoutMs = DISCOVERY_TIMEOUT_MS): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => {
      setTimeout(() => resolve(fallback), timeoutMs);
    }),
  ]);
}

export function parseFrbrParts(frbrPath: string): {
  frbr: string;
  type: string;
  year: number | null;
  number: string | null;
} {
  const normalized = frbrPath.replace(/^\//, "").toLowerCase();
  const parts = normalizePerdaFrbr(normalized).split("/");
  const type = perdaJurisdiction(normalized) ? "perda" : parts[3] ?? "";
  const year = parts[4] && /^\d{4}$/.test(parts[4]) ? Number(parts[4]) : null;
  const number = parts[5] ?? null;
  return { frbr: normalized, type, year, number };
}

export function formatVersionShortCode(
  type: string,
  number?: string | null,
  year?: number | null,
  frbrPath?: string,
): string {
  const fallback = frbrPath ? parseFrbrParts(frbrPath) : null;
  const rawType = (type || fallback?.type || "REG").toUpperCase();
  const num = number ?? fallback?.number ?? null;
  const yr = year ?? fallback?.year ?? null;
  if (num && yr) return `${rawType} No. ${num}/${yr}`;
  if (num) return `${rawType} No. ${num}`;
  return rawType;
}

function normalizeKindFromPhrase(phrase: string): SupportedPairingKind | null {
  const clean = phrase.toLowerCase().replace(/\s+/g, " ").trim();
  if (
    clean.includes("peraturan pemerintah pengganti undang-undang") ||
    clean === "perppu"
  ) {
    return "perppu";
  }
  if (clean.includes("peraturan pemerintah") || clean === "pp") {
    return "pp";
  }
  if (clean.includes("peraturan presiden") || clean === "perpres") {
    return "perpres";
  }
  if (clean.includes("peraturan menteri") || clean.startsWith("permen")) {
    return "permen";
  }
  if (clean.includes("peraturan daerah") || clean === "perda") {
    return "perda";
  }
  if (clean.includes("undang-undang") || clean.includes("undang undang") || clean === "uu") {
    return "uu";
  }
  return null;
}

const AMENDMENT_TARGET_RE =
  /\bperubahan(?:\s+(pertama|kesatu|kedua|ketiga|keempat|kelima|keenam|ketujuh|kedelapan|kesembilan|kesepuluh|ke-?\d{1,2}))?\s+atas\s+(peraturan\s+pemerintah\s+pengganti\s+undang-undang|peraturan\s+pemerintah|peraturan\s+presiden|peraturan\s+menteri(?:\s+(?!nomor\b|no\b)[a-z][a-z,&/-]*){0,8}|peraturan\s+daerah(?:\s+(?!nomor\b|no\b)[a-z][a-z,&/-]*){0,8}|undang[\s-]+undang|perppu|perpres|permen[a-z]*|perda|pp|uu)(?:\s+republik\s+indonesia)?\s+(?:nomor|no\.?)\s+([0-9]+(?:[a-z]+)?)\s+tahun\s+(\d{4})\b/i;

export function parseAmendmentTarget(title: string, frbr?: string): AmendmentTargetInfo | null {
  if (!title) return null;
  const normalized = title.replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
  const match = AMENDMENT_TARGET_RE.exec(normalized);
  if (!match) return null;

  const [, rawOrdinal, rawKindPhrase, rawNumber, rawYear] = match;
  const parentType = normalizeKindFromPhrase(rawKindPhrase);
  if (!parentType) return null;

  const parentYear = Number(rawYear);
  if (!Number.isInteger(parentYear) || parentYear < 1945 || parentYear > 2100) {
    return null;
  }

  let amendmentOrder = 1;
  if (rawOrdinal) {
    const ordLower = rawOrdinal.toLowerCase();
    if (ordLower in ORDINAL_ORDER_MAP) {
      amendmentOrder = ORDINAL_ORDER_MAP[ordLower];
    } else {
      const numMatch = /(\d+)/.exec(ordLower);
      if (numMatch) {
        const parsed = Number(numMatch[1]);
        if (parsed >= 1) amendmentOrder = parsed;
      }
    }
  }

  const parentNumber = rawNumber.replace(/^0+(?=\d)/, "").toLowerCase();
  const parentId = `${parentYear}/${parentNumber}`;
  const parentFrbr = parentType === "perda" && frbr && perdaJurisdiction(frbr)
    ? frbr.replace(/\/\d{4}\/[^/]+$/, `/${parentId}`)
    : `akn/id/act/${parentType}/${parentId}`;

  return {
    parentType,
    parentNumber,
    parentYear,
    parentFrbr,
    amendmentOrder,
  };
}

function toCandidate(input: {
  frbr: string;
  title: string;
  type?: string | null;
  number?: string | null;
  year?: number | null;
  status?: string | null;
}): VersionCandidate {
  const parts = parseFrbrParts(input.frbr);
  const type = (input.type ?? parts.type).toLowerCase();
  const number = input.number ?? parts.number;
  const year = input.year ?? parts.year;
  const amendmentInfo = parseAmendmentTarget(input.title);
  return {
    frbr: parts.frbr,
    title: input.title,
    type,
    number,
    year,
    amendmentOrder: amendmentInfo?.amendmentOrder ?? 0,
    shortCode: formatVersionShortCode(type, number, year, parts.frbr),
    status: input.status ?? null,
  };
}

function sortCandidatesChronologically(candidates: VersionCandidate[]): VersionCandidate[] {
  return [...candidates].sort((a, b) => {
    if (a.amendmentOrder !== b.amendmentOrder) {
      return a.amendmentOrder - b.amendmentOrder;
    }
    const yearA = a.year ?? 0;
    const yearB = b.year ?? 0;
    if (yearA !== yearB) return yearA - yearB;
    const numA = Number(a.number ?? 0);
    const numB = Number(b.number ?? 0);
    if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
      return numA - numB;
    }
    return a.frbr.localeCompare(b.frbr);
  });
}

function mergeCandidates(list: VersionCandidate[]): VersionCandidate[] {
  const byFrbr = new Map<string, VersionCandidate>();
  for (const item of list) {
    const existing = byFrbr.get(item.frbr);
    if (!existing) {
      byFrbr.set(item.frbr, item);
      continue;
    }
    // Prefer entry with richer metadata
    byFrbr.set(item.frbr, {
      ...existing,
      title: existing.title.length >= item.title.length ? existing.title : item.title,
      number: existing.number ?? item.number,
      year: existing.year ?? item.year,
      amendmentOrder: Math.max(existing.amendmentOrder, item.amendmentOrder),
      status: existing.status ?? item.status,
    });
  }
  return sortCandidatesChronologically(Array.from(byFrbr.values()));
}

function matchesParentReference(
  candidateTitle: string,
  target: { parentType: string; parentNumber: string; parentYear: number },
): boolean {
  const info = parseAmendmentTarget(candidateTitle);
  if (!info) return false;
  return (
    info.parentType === target.parentType &&
    info.parentNumber.toLowerCase() === target.parentNumber.toLowerCase() &&
    info.parentYear === target.parentYear
  );
}

function stripSubjectForSearch(title: string): string {
  const idx = title.toLowerCase().lastIndexOf("tentang ");
  if (idx === -1) return "";
  return title
    .slice(idx + "tentang ".length)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

function toCurrentWorkSummary(
  frbr: string,
  work: PairingWorkMeta,
): VersionPairingCurrentWork {
  const parts = parseFrbrParts(frbr);
  const type = (work.type || parts.type).toLowerCase();
  const number = work.number ?? parts.number;
  const year = work.year ?? parts.year;
  return {
    frbr: parts.frbr,
    title: work.title,
    shortCode: formatVersionShortCode(type, number, year, parts.frbr),
    type,
    type_name: work.type_name ?? null,
    number,
    year,
    status: work.status ?? null,
    source_url: work.source_url ?? null,
  };
}

const GLOBAL_PAIRING_STORE_KEY = "__juriscopePairingStore";

interface PairingGlobalStore {
  inFlight: Map<string, Promise<VersionPairingDiscovery>>;
  enableCacheInTest: boolean;
}

function getPairingStore(): PairingGlobalStore {
  const g = globalThis as typeof globalThis & { [GLOBAL_PAIRING_STORE_KEY]?: PairingGlobalStore };
  if (!g[GLOBAL_PAIRING_STORE_KEY]) {
    g[GLOBAL_PAIRING_STORE_KEY] = {
      inFlight: new Map(),
      enableCacheInTest: false,
    };
  }
  return g[GLOBAL_PAIRING_STORE_KEY];
}

export function resetVersionPairingCacheForTest(enableInTest = false) {
  const store = getPairingStore();
  store.inFlight.clear();
  store.enableCacheInTest = enableInTest;
}

function isDeterministicPairing(result: VersionPairingDiscovery): boolean {
  // An incomplete chain depends on search coverage; retry it instead of pinning the gap for 24 hours.
  if (result.status === "paired") return result.chainStatus !== "incomplete";
  if (result.unsupportedReason === "unsupported_document_type") return true;
  return result.metadataStatus === "ready" && result.searchStatus === "ready";
}

export async function discoverVersionPair(
  frbrPath: string,
  providedWork?: PairingWorkMeta | null,
  providedMetaStatus?: "ready" | "busy" | "offline",
): Promise<VersionPairingDiscovery> {
  const normalizedFrbr = (regulationPath(frbrPath) ?? frbrPath.replace(/^\//, "")).toLowerCase();
  const store = getPairingStore();
  const useCache = !process.env.VITEST || store.enableCacheInTest;

  if (!useCache) {
    return discoverVersionPairInternal(frbrPath, providedWork, providedMetaStatus);
  }

  const inflight = store.inFlight.get(normalizedFrbr);
  if (inflight) return inflight;

  const promise = (async () => {
    const cached = await readCachedPairing(normalizedFrbr);
    const jurisdiction = perdaJurisdiction(normalizedFrbr);
    const needsRegionalLookup = jurisdiction && cached?.status === "unpaired" &&
      (providedWork?.status ?? cached.currentWork?.status)?.toLowerCase() === "diubah";
    if (cached && !needsRegionalLookup && cached.chainStatus !== "incomplete" && cached.candidates.every(({ frbr }) =>
      perdaJurisdiction(frbr) === jurisdiction)) return cached;

    const result = await discoverVersionPairInternal(
      frbrPath,
      providedWork,
      providedMetaStatus,
    );
    if (isDeterministicPairing(result)) {
      const workFallback = result.currentWork
        ? {
            frbr_uri: result.currentWork.frbr,
            title: result.currentWork.title,
            type: result.currentWork.type,
            type_name: result.currentWork.type_name ?? null,
            number: result.currentWork.number ?? null,
            year: result.currentWork.year ?? null,
            status: result.currentWork.status ?? null,
            source_url: result.currentWork.source_url ?? null,
          }
        : undefined;
      void writeCachedPairing(normalizedFrbr, result, workFallback).catch(() => undefined);
    }
    return result;
  })().finally(() => {
    store.inFlight.delete(normalizedFrbr);
  });

  store.inFlight.set(normalizedFrbr, promise);
  return promise;
}

async function discoverVersionPairInternal(
  frbrPath: string,
  providedWork?: PairingWorkMeta | null,
  providedMetaStatus?: "ready" | "busy" | "offline",
): Promise<VersionPairingDiscovery> {
  const normalizedFrbr = (regulationPath(frbrPath) ?? frbrPath.replace(/^\//, "")).toLowerCase();
  const frbrParts = parseFrbrParts(normalizedFrbr);

  if (
    isJudicialDecisionWork({
      frbr: normalizedFrbr,
      title: providedWork?.title ?? "",
      type: providedWork?.type ?? frbrParts.type,
    })
  ) {
    return {
      status: "unpaired",
      beforeFrbr: null,
      afterFrbr: null,
      candidates: [],
      chainFrbrs: [],
      chainStatus: "single",
      chainWarning: null,
      metadataStatus: providedMetaStatus ?? "ready",
      unsupportedReason: "unsupported_document_type",
      pairingReason:
        "Putusan pengadilan atau Mahkamah Konstitusi tidak didukung untuk perbandingan naskah peraturan.",
      currentWork: providedWork ? toCurrentWorkSummary(normalizedFrbr, providedWork) : null,
    };
  }

  let work: PairingWorkMeta | null = providedWork ?? null;
  let metadataStatus: "ready" | "busy" | "offline" = work ? "ready" : (providedMetaStatus ?? "ready");
  if (!work && metadataStatus === "ready") {
    const regResult = await withBudget(getRegulation(normalizedFrbr), {
      state: "offline" as const,
      reason: "source-unreachable" as const,
    });
    if (regResult.state === "ready") {
      work = regResult.work;
      metadataStatus = "ready";
    } else if (regResult.state === "offline") {
      metadataStatus = regResult.reason === "rate-limited" ? "busy" : "offline";
    } else {
      metadataStatus = "offline";
    }
  }

  if (!work) {
    const fallbackShortCode = formatVersionShortCode(
      frbrParts.type,
      frbrParts.number,
      frbrParts.year,
      normalizedFrbr,
    );
    const fallbackCandidate = toCandidate({
      frbr: normalizedFrbr,
      title: fallbackShortCode,
      type: frbrParts.type,
      number: frbrParts.number,
      year: frbrParts.year,
    });
    return {
      status: "unpaired",
      beforeFrbr: null,
      afterFrbr: null,
      candidates: [fallbackCandidate],
      chainFrbrs: [normalizedFrbr],
      chainStatus: "single",
      chainWarning: null,
      metadataStatus,
      pairingReason:
        metadataStatus === "busy"
          ? "Layanan metadata peraturan resmi sedang sibuk (rate limit). Silakan coba lagi sebentar."
          : "Metadata peraturan tidak tersedia saat ini. Pilih peraturan pembanding secara manual.",
      currentWork: null,
    };
  }

  const currentWork = toCurrentWorkSummary(normalizedFrbr, work);
  if (
    isJudicialDecisionWork({
      frbr: normalizedFrbr,
      title: work.title,
      type: work.type,
    })
  ) {
    return {
      status: "unpaired",
      beforeFrbr: null,
      afterFrbr: null,
      candidates: [],
      chainFrbrs: [],
      chainStatus: "single",
      chainWarning: null,
      metadataStatus: "ready",
      unsupportedReason: "unsupported_document_type",
      pairingReason:
        "Putusan pengadilan atau Mahkamah Konstitusi tidak didukung untuk perbandingan naskah peraturan.",
      currentWork,
    };
  }
  const currentCandidate = toCandidate({
    frbr: normalizedFrbr,
    title: work.title,
    type: work.type,
    number: work.number,
    year: work.year,
    status: work.status,
  });

  // Case A: Current regulation title declares "Perubahan ... atas <Jenis> Nomor <N> Tahun <Y>"
  const amendmentTarget = parseAmendmentTarget(work.title, normalizedFrbr);
  if (amendmentTarget) {
    const isParent = (frbr: string) =>
      normalizePerdaFrbr(frbr) === normalizePerdaFrbr(amendmentTarget.parentFrbr);
    const parentKindName = pairingKindName(amendmentTarget.parentType, normalizedFrbr);
    const parentQuery = `${parentKindName} Nomor ${amendmentTarget.parentNumber} Tahun ${amendmentTarget.parentYear}`;
    const subjectHint = stripSubjectForSearch(work.title);
    const amendmentQuery = subjectHint
      ? `Perubahan ${parentQuery} ${subjectHint}`.slice(0, 120)
      : `Perubahan atas ${parentQuery}`;

    const [parentRegResult, searchA, searchB] = await Promise.all([
      withBudget(getRegulation(amendmentTarget.parentFrbr), {
        state: "offline" as const,
        reason: "source-unreachable" as const,
      }),
      withBudget(searchRegulations(parentQuery, 10), { state: "offline", results: [] }),
      withBudget(searchRegulations(amendmentQuery, 10), { state: "offline", results: [] }),
    ]);

    const discovered: VersionCandidate[] = [currentCandidate];

    if (parentRegResult.state === "ready") {
      discovered.push(
        toCandidate({
          frbr: amendmentTarget.parentFrbr,
          title: parentRegResult.work.title,
          type: parentRegResult.work.type,
          number: parentRegResult.work.number,
          year: parentRegResult.work.year,
          status: parentRegResult.work.status,
        }),
      );
    }

    for (const hit of [...searchA.results, ...searchB.results]) {
      const validId = hit.id ? regulationPath(hit.id)?.toLowerCase() : null;
      if (!validId) continue;
      if (isJudicialReviewCandidate({ frbr: validId, title: hit.title, type: hit.kind })) {
        continue;
      }
      if (isParent(validId)) {
        if (discovered.some((candidate) => isParent(candidate.frbr) && candidate.frbr !== validId)) continue;
        discovered.push(
          toCandidate({
            frbr: validId,
            title: hit.title,
            type: hit.kind,
            year: hit.year,
            status: hit.status,
          }),
        );
        continue;
      }
      if (
        isCompatibleAmendmentCandidate(
          { frbr: validId, title: hit.title, type: hit.kind },
          amendmentTarget.parentType,
          normalizedFrbr,
        ) &&
        matchesParentReference(hit.title, amendmentTarget)
      ) {
        discovered.push(
          toCandidate({
            frbr: validId,
            title: hit.title,
            type: hit.kind,
            year: hit.year,
            status: hit.status,
          }),
        );
      }
    }

    if (!discovered.some(({ frbr }) => isParent(frbr))) {
      discovered.push(toCandidate({
        frbr: amendmentTarget.parentFrbr,
        title: parentQuery,
        type: amendmentTarget.parentType,
        number: amendmentTarget.parentNumber,
        year: amendmentTarget.parentYear,
      }));
    }

    const merged = mergeCandidates(discovered);
    const maxOrder = Math.max(
      amendmentTarget.amendmentOrder,
      ...merged.map((c) => c.amendmentOrder),
    );
    const { candidates, chainStatus, chainWarning } = await resolveMissingIntermediateCandidates({
      candidates: merged,
      maxOrder,
      parentType: amendmentTarget.parentType,
      parentNumber: amendmentTarget.parentNumber,
      parentYear: amendmentTarget.parentYear,
      referenceFrbr: normalizedFrbr,
    });

    const currentIdx = candidates.findIndex((c) => c.frbr === normalizedFrbr);
    const predecessor =
      currentIdx > 0
        ? candidates[currentIdx - 1]
        : candidates.find((c) => isParent(c.frbr)) ?? null;

    if (predecessor && predecessor.frbr !== normalizedFrbr) {
      return {
        status: "paired",
        beforeFrbr: predecessor.frbr,
        afterFrbr: normalizedFrbr,
        candidates,
        chainFrbrs: candidates.map((c) => c.frbr),
        chainStatus,
        chainWarning,
        metadataStatus: "ready",
        pairingReason:
          chainStatus === "incomplete" && chainWarning
            ? chainWarning
            : isParent(predecessor.frbr)
              ? `Dipasangkan otomatis dengan peraturan induk (${predecessor.shortCode}) berdasarkan judul perubahan.`
              : `Dipasangkan otomatis dengan versi perubahan sebelumnya (${predecessor.shortCode}).`,
        currentWork,
      };
    }

    return {
      status: "unpaired",
      beforeFrbr: null,
      afterFrbr: null,
      candidates,
      chainFrbrs: candidates.map((c) => c.frbr),
      chainStatus,
      chainWarning,
      metadataStatus: "ready",
      pairingReason: "Peraturan pembanding belum berhasil ditemukan.",
      currentWork,
    };
  }

  // Case B: Original/base regulation — discover regulations that amend (type, number, year)
  const baseType = (work.type || frbrParts.type).toLowerCase() as SupportedPairingKind;
  const baseNumber = (work.number ?? frbrParts.number)?.replace(/^0+(?=\d)/, "");
  const baseYear = work.year ?? frbrParts.year;
  let searchStatus: "ready" | "busy" | "offline" = "ready";

  if (VALID_KINDS.has(baseType) && baseNumber && baseYear) {
    const kindName = pairingKindName(baseType, normalizedFrbr);
    const baseCite = `${kindName} Nomor ${baseNumber} Tahun ${baseYear}`;
    const subjectHint = stripSubjectForSearch(work.title);
    const query1 = `Perubahan atas ${baseCite}`.slice(0, 120);
    const jurisdiction = perdaJurisdiction(normalizedFrbr);
    const region = jurisdiction?.split("-").slice(1).join(" ");
    const query2 = region && subjectHint
      ? `${subjectHint} ${region}`.slice(0, 120)
      : subjectHint ? `${baseCite} ${subjectHint}`.slice(0, 120) : baseCite;

    const [search1, search2] = await Promise.all([
      withBudget(searchRegulations(query1, 10), { state: "offline", results: [] }),
      withBudget(searchRegulations(query2, 10), { state: "offline", results: [] }),
    ]);

    if (search1.state === "busy" || search2.state === "busy") {
      searchStatus = "busy";
    } else if (search1.state === "offline" && search2.state === "offline") {
      searchStatus = "offline";
    }

    const amendments: VersionCandidate[] = [];
    for (const hit of [...search1.results, ...search2.results]) {
      const validId = hit.id ? regulationPath(hit.id)?.toLowerCase() : null;
      if (!validId || validId === normalizedFrbr) continue;
      if (
        isCompatibleAmendmentCandidate(
          { frbr: validId, title: hit.title, type: hit.kind },
          baseType,
          normalizedFrbr,
        ) &&
        matchesParentReference(hit.title, {
          parentType: baseType,
          parentNumber: baseNumber,
          parentYear: baseYear,
        })
      ) {
        amendments.push(
          toCandidate({
            frbr: validId,
            title: hit.title,
            type: hit.kind,
            year: hit.year,
            status: hit.status,
          }),
        );
      }
    }

    const merged = mergeCandidates([currentCandidate, ...amendments]);
    const maxOrder = Math.max(0, ...merged.map((c) => c.amendmentOrder));
    const { candidates, chainStatus, chainWarning } = await resolveMissingIntermediateCandidates({
      candidates: merged,
      maxOrder,
      parentType: baseType,
      parentNumber: baseNumber,
      parentYear: baseYear,
      referenceFrbr: normalizedFrbr,
    });
    const amendmentCandidates = candidates.filter((c) => c.frbr !== normalizedFrbr);
    const latestAmendment = amendmentCandidates.at(-1) ?? null;

    if (latestAmendment) {
      return {
        status: "paired",
        beforeFrbr: normalizedFrbr,
        afterFrbr: latestAmendment.frbr,
        candidates,
        chainFrbrs: candidates.map((c) => c.frbr),
        chainStatus,
        chainWarning,
        metadataStatus: "ready",
        pairingReason:
          chainStatus === "incomplete" && chainWarning
            ? chainWarning
            : `Ditemukan ${amendmentCandidates.length} peraturan perubahan atas ${currentWork.shortCode}; menampilkan perbandingan dengan ${latestAmendment.shortCode}.`,
        currentWork,
      };
    }
  }

  // Case C: Unpaired standalone regulation
  return {
    status: "unpaired",
    beforeFrbr: null,
    afterFrbr: null,
    candidates: [currentCandidate],
    chainFrbrs: [normalizedFrbr],
    chainStatus: "single",
    chainWarning: null,
    metadataStatus: "ready",
    searchStatus,
    pairingReason:
      searchStatus === "busy"
        ? "Pencarian peraturan pembanding sedang sibuk (rate limit). Silakan coba lagi sebentar atau pilih pembanding secara manual."
        : searchStatus === "offline"
          ? "Layanan pencarian peraturan pembanding sedang tidak tersedia. Kamu tetap dapat memilih peraturan pembanding secara manual."
          : "Belum ditemukan peraturan perubahan otomatis untuk naskah ini. Kamu dapat memilih peraturan pembanding secara manual.",
    currentWork,
  };
}
