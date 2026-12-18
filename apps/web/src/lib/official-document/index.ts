import "server-only";

import { after } from "next/server";
import { getRegulation, regulationPath } from "../pasal-id";
import {
  readCachedDocument,
  rememberCachedDocument,
  selectNodes,
  writeCachedDocument,
} from "./cache";
import { extractOfficialDocument, parserVersion } from "./extract";
import { validateSource, SourceFailure } from "./source";
import { missingCatalogPdfs, type OfficialDocument, type OfficialDocumentResult, type OfficialNode } from "./types";

const MAX_CONCURRENT_EXTRACTIONS = 4;
const MAX_QUEUED_EXTRACTIONS = 12;
const EXTRACTION_TIMEOUT_MS = 85_000;
const FIRST_SOURCE_TIMEOUT_MS = 40_000;

const timedOut = { state: "failed", reason: "timeout", sourceUrl: null } as const;

const pending = new Map<string, Promise<OfficialDocumentResult>>();
const failures = new Map<string, { expires: number; result: Extract<OfficialDocumentResult, { state: "failed" }> }>();
const extractionWaiters: Array<{
  resolve: (acquired: boolean) => void;
  signal?: AbortSignal;
  onAbort?: () => void;
}> = [];
let extracting = 0;

function acquireExtractionSlot(signal?: AbortSignal): Promise<(() => void) | null> {
  if (signal?.aborted) return Promise.resolve(null);
  if (extracting < MAX_CONCURRENT_EXTRACTIONS) {
    extracting++;
    return Promise.resolve(() => releaseExtractionSlot());
  }
  if (extractionWaiters.length >= MAX_QUEUED_EXTRACTIONS) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const waiter: (typeof extractionWaiters)[number] = {
      signal,
      resolve: (acquired) => {
        if (waiter.onAbort && signal) {
          signal.removeEventListener("abort", waiter.onAbort);
        }
        resolve(acquired ? () => releaseExtractionSlot() : null);
      },
    };
    if (signal) {
      waiter.onAbort = () => {
        const idx = extractionWaiters.indexOf(waiter);
        if (idx !== -1) extractionWaiters.splice(idx, 1);
        waiter.resolve(false);
      };
      signal.addEventListener("abort", waiter.onAbort, { once: true });
    }
    extractionWaiters.push(waiter);
  });
}

function releaseExtractionSlot() {
  extracting = Math.max(0, extracting - 1);
  while (extracting < MAX_CONCURRENT_EXTRACTIONS && extractionWaiters.length > 0) {
    const next = extractionWaiters.shift()!;
    if (next.signal?.aborted) {
      next.resolve(false);
      continue;
    }
    extracting++;
    next.resolve(true);
    break;
  }
}

function scheduleWriteCachedDocument(result: Extract<OfficialDocumentResult, { state: "ready" }>) {
  if (typeof rememberCachedDocument === "function") {
    rememberCachedDocument(result);
  }
  if (missingCatalogPdfs(result.document).length) return;
  const persist = () =>
    writeCachedDocument(result).catch(() => false);
  try {
    after(persist);
  } catch {
    void persist();
  }
}

export function getOfficialDocument(frbrPath: string, officialPdf?: string): Promise<OfficialDocumentResult> {
  const frbr = regulationPath(frbrPath)?.toLowerCase();
  if (!frbr) return Promise.resolve({ state: "failed", reason: "no-source", sourceUrl: null });
  const key = officialPdf ? frbr + " " + officialPdf : frbr;
  const active = pending.get(key);
  if (active) return active;
  if (pending.size >= 64) return Promise.resolve({ state: "failed", reason: "rate-limited", sourceUrl: null });
  const signal = AbortSignal.timeout(EXTRACTION_TIMEOUT_MS);
  const result = untilExtractionDeadline(signal, loadOfficialDocument(frbr, officialPdf, signal))
    .finally(() => pending.delete(key));
  pending.set(key, result);
  return result;
}

async function untilExtractionDeadline(signal: AbortSignal, work: Promise<OfficialDocumentResult>): Promise<OfficialDocumentResult> {
  let abort: () => void = () => {};
  const deadline = new Promise<OfficialDocumentResult>((resolve) => {
    abort = () => resolve(timedOut);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

async function loadOfficialDocument(frbr: string, officialPdf: string | undefined, signal: AbortSignal): Promise<OfficialDocumentResult> {
  if (officialPdf) {
    try { validateSource(officialPdf); } catch {
      return { state: "failed", reason: "no-source", sourceUrl: null };
    }
  }
  const cached = await readCachedDocument(frbr);
  if (cached && (!officialPdf || cached.document.sources.some(({ url }) => url === officialPdf))) {
    console.info("Official document cache", { hit: true });
    return cached;
  }
  if (signal.aborted) return timedOut;
  if (!officialPdf) {
    const offlineFallback = await readCachedDocument(frbr, "legacy-offline");
    if (offlineFallback) return offlineFallback;
  }
  const legacyFallback = () => officialPdf ? undefined : readCachedDocument(frbr, "legacy");
  const key = officialPdf ? frbr + " " + officialPdf : frbr;
  const failure = failures.get(key);
  if (failure && failure.expires > Date.now()) return (await legacyFallback()) ?? failure.result;

  const release = await acquireExtractionSlot(signal);
  if (!release) {
    if (signal.aborted) return timedOut;
    return (await legacyFallback()) ?? {
      state: "failed",
      reason: "rate-limited",
      sourceUrl: null,
      detail: "Antrean ekstraksi naskah penuh. Silakan coba lagi sebentar.",
    };
  }

  const result = await untilExtractionDeadline(signal, fetchOfficialDocument(frbr, officialPdf, signal))
    .finally(release);
  if (signal.aborted) return timedOut;
  if (result.state === "failed") {
    failures.delete(key);
    failures.set(key, { expires: Date.now() + 5 * 60_000, result });
    if (failures.size > 128) failures.delete(failures.keys().next().value!);
    return (await legacyFallback()) ?? result;
  }
  const metadata = officialPdf ? await getRegulation(frbr).catch(() => undefined) : undefined;
  const confirmed = !officialPdf || metadata?.state === "ready" &&
    [metadata.sourceUrl, ...metadata.sourceCandidates].includes(officialPdf);
  if (confirmed && !signal.aborted) scheduleWriteCachedDocument(result);
  return result;
}

async function fetchOfficialDocument(
  frbr: string,
  officialPdf: string | undefined,
  signal: AbortSignal,
): Promise<OfficialDocumentResult> {
  let candidates: string[] = [];
  if (officialPdf) {
    candidates = [officialPdf];
  } else {
    const metadata = await getRegulation(frbr);
    if (signal.aborted) return timedOut;
    if (metadata.state !== "ready") {
      return { state: "failed", reason: metadata.state === "offline" ? metadata.reason : "no-source", sourceUrl: null };
    }
    if (metadata.sourceCandidates.length > 0) {
      candidates = metadata.sourceCandidates;
    } else if (metadata.sourceUrl) {
      candidates = [metadata.sourceUrl];
    } else {
      return { state: "failed", reason: "no-source", sourceUrl: null };
    }
  }

  type Failure = Extract<OfficialDocumentResult, { state: "failed" }>;
  let lastFailure: Failure | null = null;
  let ingestionFailure: Failure | null = null;
  for (const [index, source] of candidates.entries()) {
    try {
      validateSource(source);
    } catch (error) {
      if (error instanceof SourceFailure) {
        lastFailure = { state: "failed", reason: error.reason, sourceUrl: null, detail: error.message };
        continue;
      }
      throw error;
    }
    const sourceSignal = index < candidates.length - 1
      ? AbortSignal.any([signal, AbortSignal.timeout(FIRST_SOURCE_TIMEOUT_MS)])
      : signal;
    const result = await extractOfficialDocument(frbr, source, undefined, sourceSignal);
    if (signal.aborted) return timedOut;
    if (result.state === "ready") return result;
    lastFailure = result;
    if (result.reason === "scanned-needs-ocr" || result.reason === "needs-ingestion") {
      ingestionFailure ??= result;
    }
  }

  return ingestionFailure ?? lastFailure ?? { state: "failed", reason: "no-source", sourceUrl: null };
}

export async function lookupOfficialNodes(frbrPath: string, nodeIds: string[]) {
  const frbr = regulationPath(frbrPath)?.toLowerCase();
  if (!frbr) return { state: "failed", reason: "no-source", sourceUrl: null } as const;
  const result = await getOfficialDocument(frbr);
  return result.state === "ready"
    ? {
        state: "ready",
        nodes: selectNodes(result.document.nodes, nodeIds),
        cacheable: result.document.extraction.parserVersion === parserVersion && !missingCatalogPdfs(result.document).length,
      } as const
    : result;
}

export async function getOfficialNodes(frbrPath: string, nodeIds: string[]): Promise<OfficialNode[]> {
  const result = await lookupOfficialNodes(frbrPath, nodeIds);
  return result.state === "ready" ? result.nodes : [];
}

export function flattenArticles(doc: OfficialDocument) {
  const articles: { number: string; anchor: string; text: string; page: number; chapter: string | null; part: string | null }[] = [];
  function visit(nodes: OfficialNode[], chapter: string | null, part: string | null) {
    for (const node of nodes) {
      if (node.kind === "article" && node.label) {
        const number = node.label.replace(/^Pasal\s+/i, "").replace(/\s/g, "");
        const text = node.lines.slice(1).filter((line) => !line.furniture).map((line) => line.text.trim()).join("\n");
        articles.push({ number, anchor: node.id, text, page: node.pageStart, chapter, part });
      }
      visit(node.children, node.kind === "chapter" ? node.label : chapter, node.kind === "part" ? node.label : part);
    }
  }
  visit(doc.nodes, null, null);
  return articles;
}
