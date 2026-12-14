import "server-only";

import { flattenArticles, getOfficialDocument } from "@/lib/official-document";
import { loadStageDocumentsInBatches } from "@/lib/official-document/diff-route-helpers";
import type { OfficialDocument } from "@/lib/official-document/types";
import { buildConsolidatedSnapshot } from "@/lib/official-document/version-diff";
import { discoverVersionPair } from "@/lib/official-document/version-pairing";
import { getRegulation, regulationPath } from "@/lib/pasal-id";
import { findPreviewArticle } from "@/lib/regulation-preview-data";
import type { GroundingSource } from "@/lib/ai";
import { workspaceError } from "./http";
import {
  articleRefPattern,
  extractPasalKeyFromAnchor,
  previewArticleRefPattern,
  findReferencedArticle,
} from "./article-reference";

export function articleRefParts(ref: string) {
  const [regulationRef = "", anchor = ""] = ref.split("#");
  return { regulationRef, href: "/regulasi/" + regulationRef + "#" + anchor.replace(/-(?:ayat|huruf)-.+$/, "") };
}

function resolvePreviewArticle(ref: string) {
  const unit = previewArticleRefPattern.exec(ref);
  const found = unit ? findPreviewArticle(unit[1].toLowerCase(), unit[2].toLowerCase()) : null;
  if (!unit || !found) return workspaceError("not_found", 404);
  const regulationRef = "preview/" + found.doc.docKey;
  return {
    ref: regulationRef + "#" + found.articleId,
    href: "/pasal/" + found.slug + "?tab=diskusi#" + found.articleId,
    text: found.text, label: found.label, regulationRef,
    title: found.doc.title, status: null, sourceUrl: null, page: 1,
  };
}

export async function resolveOfficialArticle(ref: string) {
  if (ref.startsWith("preview/")) return resolvePreviewArticle(ref);
  const { regulationRef } = articleRefParts(ref);
  const path = regulationPath(regulationRef);
  const unit = articleRefPattern.exec(ref);
  if (!path || !unit) return workspaceError("not_found", 404);
  const [, , rawAnchor, ayatRaw, letterRaw] = unit;
  const anchor = rawAnchor.toLowerCase();
  const ayat = ayatRaw?.toLowerCase();
  const letter = letterRaw?.toLowerCase();

  const result = await getRegulation(path);
  if (result.state === "not-found") return workspaceError("not_found", 404);
  if (result.state !== "ready") return workspaceError("source_unavailable", 503);
  const document = await getOfficialDocument(path);
  if (document.state !== "ready") return workspaceError("source_unavailable", 503);
  const articles = flattenArticles(document.document);
  const article = findReferencedArticle(articles, anchor);
  if (!article) return workspaceError("not_found", 404);

  let text = article.text;
  if (ayat) {
    const passages = text.split(/\n(?=\(\d{1,4}[a-z]?\)(?:\s|$))/i);
    text = passages.find((passage) => passage.toLowerCase().startsWith("(" + ayat + ")")) ?? "";
  }
  if (letter) {
    const passages = text.split(/\n(?=\(?[a-z][.)]\s)/i);
    text = passages.find((passage) => /^\(?([a-z])[.)]\s/i.exec(passage)?.[1].toLowerCase() === letter) ?? "";
  }
  if (!text) return workspaceError("not_found", 404);
  const label = "Pasal " + article.number + (ayat ? " ayat (" + ayat + ")" : "") + (letter ? " huruf " + letter : "");
  return {
    ref, href: "/regulasi/" + path + "#" + article.anchor, text, label, regulationRef,
    title: result.work.title, status: result.work.status_uncertain ? null : result.work.status ?? null,
    sourceUrl: document.document.sources.find((_, index, sources) =>
      sources.slice(0, index + 1).reduce((offset, source) => offset + source.pages, 0) >= article.page)?.url ?? null,
    page: article.page,
  };
}

export async function resolveArticlePair(ref: string, beforeRef?: string) {
  const [after, previous] = await Promise.all([
    resolveOfficialArticle(ref),
    beforeRef && beforeRef !== ref ? resolveOfficialArticle(beforeRef) : undefined,
  ]);
  if (after instanceof Response) return after;
  if (previous instanceof Response) return previous;
  const before = beforeRef === ref ? after : previous;
  const source = (article: typeof after, side: GroundingSource["side"]): GroundingSource => ({
    unitId: article.ref, label: article.label, href: article.href, side, text: article.text,
  });
  return { after, before, sources: [...(before ? [source(before, "before")] : []), source(after, "after")] };
}

export async function resolveArticleDiffContext(
  ref: string,
  beforeRef?: string,
  diffStatus?: "modified" | "added" | "deleted",
  opponentFrbr?: string,
) {
  let opponentMeta: { frbr: string; title: string } | null = null;
  if (diffStatus === "added" || diffStatus === "deleted") {
    if (!opponentFrbr) {
      return workspaceError("invalid_request", 400);
    }
    const primaryRef = diffStatus === "deleted" ? (beforeRef ?? ref) : ref;
    const primaryPath = regulationPath(articleRefParts(primaryRef).regulationRef);
    const oppPath = regulationPath(opponentFrbr);
    const anchor = articleRefParts(primaryRef).href.split("#")[1] ?? "";
    if (!oppPath || !primaryPath || oppPath.toLowerCase() === primaryPath.toLowerCase()) {
      return workspaceError("invalid_request", 400);
    }

    const oppReg = await getRegulation(oppPath);
    if (oppReg.state === "not-found") return workspaceError("not_found", 404);
    if (oppReg.state !== "ready") return workspaceError("source_unavailable", 503);

    const oppPairing = await discoverVersionPair(oppPath, oppReg.work);
    if (oppPairing.unsupportedReason === "unsupported_document_type") {
      return workspaceError("invalid_request", 400);
    }

    const normalizedOppPath = oppPath.toLowerCase();
    const oppIdx = oppPairing.chainFrbrs.findIndex((item) => item.toLowerCase() === normalizedOppPath);
    const oppChainFrbrs =
      oppIdx !== -1 ? oppPairing.chainFrbrs.slice(0, oppIdx + 1) : [normalizedOppPath];

    const docResults = await loadStageDocumentsInBatches(
      oppChainFrbrs,
      { beforeFrbr: normalizedOppPath, afterFrbr: normalizedOppPath },
      getOfficialDocument,
    );
    const oppChainDocs: OfficialDocument[] = [];
    for (const stageFrbr of oppChainFrbrs) {
      const stageResult = docResults.get(stageFrbr);
      if (!stageResult || stageResult.state !== "ready") {
        return workspaceError("source_unavailable", 503);
      }
      oppChainDocs.push(stageResult.document);
    }

    const oppSnapshot = buildConsolidatedSnapshot(oppChainDocs);
    const pasalKey = anchor ? extractPasalKeyFromAnchor(anchor) : null;
    const targetDoc = oppChainDocs[oppChainDocs.length - 1]!;
    const existsInOpponent =
      pasalKey && !anchor.toLowerCase().startsWith("lampiran-")
        ? oppSnapshot.has(pasalKey)
        : Boolean(findReferencedArticle(flattenArticles(targetDoc), anchor));

    if (existsInOpponent) {
      return workspaceError("invalid_request", 400);
    }

    opponentMeta = { frbr: oppPath, title: oppReg.work.title };
  }

  if (diffStatus === "deleted") {
    const deletedBefore = await resolveOfficialArticle(beforeRef ?? ref);
    if (deletedBefore instanceof Response) return deletedBefore;
    const source: GroundingSource = {
      unitId: deletedBefore.ref,
      label: deletedBefore.label,
      href: deletedBefore.href,
      side: "before",
      text: deletedBefore.text,
    };
    return { after: null, before: deletedBefore, sources: [source], opponentMeta };
  }
  const pair = await resolveArticlePair(ref, beforeRef);
  if (pair instanceof Response) return pair;
  return { ...pair, opponentMeta };
}
