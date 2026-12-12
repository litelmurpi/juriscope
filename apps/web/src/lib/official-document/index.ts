import "server-only";

import { getRegulation, regulationPath } from "../pasal-id";
import { readCachedDocument, selectNodes, writeCachedDocument } from "./cache";
import { extractOfficialDocument } from "./extract";
import { validateSource, SourceFailure } from "./source";
import type { OfficialDocument, OfficialDocumentResult, OfficialNode } from "./types";

const pending = new Map<string, Promise<OfficialDocumentResult>>();
const failures = new Map<string, { expires: number; result: Extract<OfficialDocumentResult, { state: "failed" }> }>();
let extracting = 0;

export function getOfficialDocument(frbrPath: string, officialPdf?: string): Promise<OfficialDocumentResult> {
  const frbr = regulationPath(frbrPath)?.toLowerCase();
  if (!frbr) return Promise.resolve({ state: "failed", reason: "no-source", sourceUrl: null });
  const key = officialPdf ? frbr + " " + officialPdf : frbr;
  const active = pending.get(key);
  if (active) return active;
  if (pending.size >= 64) return Promise.resolve({ state: "failed", reason: "rate-limited", sourceUrl: null });
  const result = loadOfficialDocument(frbr, officialPdf).finally(() => pending.delete(key));
  pending.set(key, result);
  return result;
}

async function loadOfficialDocument(frbr: string, officialPdf?: string): Promise<OfficialDocumentResult> {
  const cached = await readCachedDocument(frbr);
  if (cached) return cached;
  const key = officialPdf ? frbr + " " + officialPdf : frbr;
  const failure = failures.get(key);
  if (failure && failure.expires > Date.now()) return failure.result;
  if (extracting >= 2) return { state: "failed", reason: "rate-limited", sourceUrl: null, detail: "Dua ekstraksi sedang berjalan." };
  extracting++;
  try {
    const result = await fetchOfficialDocument(frbr, officialPdf);
    if (result.state === "failed") {
      failures.delete(key);
      failures.set(key, { expires: Date.now() + 5 * 60_000, result });
      if (failures.size > 128) failures.delete(failures.keys().next().value!);
    } else if (!officialPdf) {
      await writeCachedDocument(result).catch(() => false);
    }
    return result;
  } finally { extracting--; }
}

async function fetchOfficialDocument(frbr: string, officialPdf?: string): Promise<OfficialDocumentResult> {
  const signal = AbortSignal.timeout(85_000);
  let candidates: string[] = [];
  if (officialPdf) {
    candidates = [officialPdf];
  } else {
    const metadata = await getRegulation(frbr);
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

  let lastFailure: Extract<OfficialDocumentResult, { state: "failed" }> | null = null;
  for (const source of candidates) {
    try {
      validateSource(source);
    } catch (error) {
      if (error instanceof SourceFailure) {
        lastFailure = { state: "failed", reason: error.reason, sourceUrl: null, detail: error.message };
        continue;
      }
      throw error;
    }
    const result = await extractOfficialDocument(frbr, source, undefined, signal);
    if (result.state === "ready") return result;
    lastFailure = result;
    if (
      result.reason === "scanned-needs-ocr" ||
      result.reason === "needs-ingestion" ||
      signal.aborted
    ) {
      return result;
    }
  }

  return lastFailure ?? { state: "failed", reason: "no-source", sourceUrl: null };
}

export async function lookupOfficialNodes(frbrPath: string, nodeIds: string[]) {
  const frbr = regulationPath(frbrPath)?.toLowerCase();
  if (!frbr) return { state: "failed", reason: "no-source", sourceUrl: null } as const;
  const result = await getOfficialDocument(frbr);
  return result.state === "ready"
    ? { state: "ready", nodes: selectNodes(result.document.nodes, nodeIds) } as const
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
