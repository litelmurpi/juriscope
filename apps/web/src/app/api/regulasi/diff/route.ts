import { NextResponse } from "next/server";
import { getOfficialDocument } from "@/lib/official-document";
import type { OfficialDiffApiResponse, OfficialDiffWorkSummary } from "@/lib/official-document/diff-types";
import { FAILED_REASON_COPY } from "@/lib/official-document/initial-document";
import type { OfficialDocument, OfficialDocumentResult } from "@/lib/official-document/types";
import { officialSourceUrl } from "@/lib/official-document/source";
import { diffOfficialDocuments } from "@/lib/official-document/version-diff";
import {
  discoverVersionPair,
  formatVersionShortCode,
  parseFrbrParts,
  type VersionCandidate,
} from "@/lib/official-document/version-pairing";
import { getRegulation, regulationPath } from "@/lib/pasal-id";

export const runtime = "nodejs";
export const maxDuration = 120;

type RegulationLookupResult = Awaited<ReturnType<typeof getRegulation>>;

function deriveDocTitle(doc: OfficialDocument | null, fallback: string): string {
  if (!doc) return fallback;
  const titleNode = doc.nodes.find((n) => n.kind === "title");
  if (!titleNode) return fallback;
  const lines = titleNode.lines
    .filter((l) => !l.furniture && l.text.trim() !== "SALINAN")
    .map((l) => l.text.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines.slice(0, 6).join(" ") : fallback;
}

function buildWorkSummary(
  frbr: string,
  regResult: RegulationLookupResult | null,
  docResult?: OfficialDocumentResult | null,
  candidateHint?: VersionCandidate | null,
): OfficialDiffWorkSummary {
  const parts = parseFrbrParts(frbr);
  const work = regResult && regResult.state === "ready" ? regResult.work : null;
  const readyDoc = docResult && docResult.state === "ready" ? docResult.document : null;

  const type = (work?.type ?? candidateHint?.type ?? parts.type).toLowerCase();
  const number = work?.number ?? candidateHint?.number ?? parts.number;
  const year = work?.year ?? candidateHint?.year ?? parts.year;
  const shortCode = formatVersionShortCode(type, number, year, frbr);
  const title = work?.title ?? candidateHint?.title ?? deriveDocTitle(readyDoc, shortCode);
  const sourceUrl =
    (regResult && regResult.state === "ready" ? regResult.sourceUrl : null) ??
    readyDoc?.sources[0]?.url ??
    (docResult && docResult.state === "failed" ? docResult.sourceUrl : null) ??
    work?.source_url ??
    null;

  return {
    frbr,
    title,
    shortCode,
    type,
    type_name: work?.type_name ?? null,
    number,
    year,
    status: work?.status ?? candidateHint?.status ?? null,
    sourceUrl,
    pageCount: readyDoc?.pageCount,
    extractionMethod: readyDoc?.extraction.method,
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawDiscover = url.searchParams.get("discover")?.trim() ?? "";
  const rawBefore = url.searchParams.get("before")?.trim() ?? "";
  const rawAfter = url.searchParams.get("after")?.trim() ?? "";
  const rawBeforePdf = url.searchParams.get("beforePdf")?.trim() ?? "";
  const rawAfterPdf = url.searchParams.get("afterPdf")?.trim() ?? "";

  if (rawDiscover && (rawBefore || rawAfter)) {
    return NextResponse.json(
      { error: "Gunakan parameter 'discover' atau pasangan 'before' dan 'after', bukan keduanya." },
      { status: 400 },
    );
  }

  let beforePdf: string | undefined;
  let afterPdf: string | undefined;
  if (rawBeforePdf) {
    const validated = officialSourceUrl(rawBeforePdf);
    if (!validated) {
      return NextResponse.json(
        { error: "URL 'beforePdf' harus HTTPS dari sumber resmi yang diizinkan." },
        { status: 400 },
      );
    }
    beforePdf = validated;
  }
  if (rawAfterPdf) {
    const validated = officialSourceUrl(rawAfterPdf);
    if (!validated) {
      return NextResponse.json(
        { error: "URL 'afterPdf' harus HTTPS dari sumber resmi yang diizinkan." },
        { status: 400 },
      );
    }
    afterPdf = validated;
  }

  let mode: "auto" | "manual" = "manual";
  let beforeFrbr = "";
  let afterFrbr = "";
  let candidates: VersionCandidate[] = [];
  let pairingReason = "";
  let discoverRegResult: RegulationLookupResult | null = null;

  if (rawDiscover) {
    const validDiscover = regulationPath(rawDiscover)?.toLowerCase();
    if (!validDiscover) {
      return NextResponse.json(
        { error: "Parameter 'discover' tidak valid (harus FRBR path akn/id/...)." },
        { status: 400 },
      );
    }

    mode = "auto";
    discoverRegResult = await getRegulation(validDiscover).catch(
      () => ({ state: "offline" as const, reason: "source-unreachable" as const }),
    );
    if (discoverRegResult.state === "not-found") {
      return NextResponse.json(
        { error: "Peraturan tidak ditemukan di katalog resmi." },
        { status: 404 },
      );
    }

    const pairing = await discoverVersionPair(
      validDiscover,
      discoverRegResult.state === "ready" ? discoverRegResult.work : null,
    );
    candidates = pairing.candidates;
    pairingReason = pairing.pairingReason;

    if (pairing.status === "unpaired" || !pairing.beforeFrbr || !pairing.afterFrbr) {
      const payload: OfficialDiffApiResponse = {
        state: "unpaired",
        reason: pairing.currentWork ? "no_amendment_found" : "metadata_unavailable",
        pairingReason: pairing.pairingReason,
        currentFrbr: validDiscover,
        currentWork: pairing.currentWork
          ? {
              ...pairing.currentWork,
              sourceUrl:
                discoverRegResult.state === "ready"
                  ? discoverRegResult.sourceUrl
                  : pairing.currentWork.source_url ?? null,
            }
          : null,
        candidates,
      };
      return NextResponse.json(payload);
    }

    beforeFrbr = pairing.beforeFrbr;
    afterFrbr = pairing.afterFrbr;
  } else {
    const validBefore = regulationPath(rawBefore)?.toLowerCase();
    const validAfter = regulationPath(rawAfter)?.toLowerCase();
    if (!validBefore || !validAfter) {
      return NextResponse.json(
        { error: "Parameter 'before' dan 'after' wajib berupa FRBR path akn/id/... yang valid." },
        { status: 400 },
      );
    }
    if (validBefore === validAfter) {
      return NextResponse.json(
        { error: "Versi lama ('before') dan versi baru ('after') harus berbeda." },
        { status: 400 },
      );
    }
    beforeFrbr = validBefore;
    afterFrbr = validAfter;
    pairingReason = "Perbandingan langsung dua versi pilihan pengguna.";
  }

  const safeRegFetch = (frbr: string): Promise<RegulationLookupResult> => {
    if (rawDiscover && frbr === regulationPath(rawDiscover)?.toLowerCase() && discoverRegResult) {
      return Promise.resolve(discoverRegResult);
    }
    return getRegulation(frbr).catch(
      () => ({ state: "offline" as const, reason: "source-unreachable" as const }),
    );
  };

  const [beforeReg, afterReg, beforeDocResult, afterDocResult] = await Promise.all([
    safeRegFetch(beforeFrbr),
    safeRegFetch(afterFrbr),
    getOfficialDocument(beforeFrbr, beforePdf),
    getOfficialDocument(afterFrbr, afterPdf),
  ]);

  const beforeCandidate = candidates.find((c) => c.frbr === beforeFrbr) ?? null;
  const afterCandidate = candidates.find((c) => c.frbr === afterFrbr) ?? null;

  const beforeWork = buildWorkSummary(beforeFrbr, beforeReg, beforeDocResult, beforeCandidate);
  const afterWork = buildWorkSummary(afterFrbr, afterReg, afterDocResult, afterCandidate);

  if (beforeDocResult.state === "failed" || afterDocResult.state === "failed") {
    const failedSide: "before" | "after" | "both" =
      beforeDocResult.state === "failed" && afterDocResult.state === "failed"
        ? "both"
        : beforeDocResult.state === "failed"
          ? "before"
          : "after";
    const primaryFailure =
      beforeDocResult.state === "failed" ? beforeDocResult : afterDocResult;
    const reason = primaryFailure.state === "failed" ? primaryFailure.reason : "source-unreachable";
    const beforeSourceUrl = beforeWork.sourceUrl ?? null;
    const afterSourceUrl = afterWork.sourceUrl ?? null;
    const sourceUrl =
      failedSide === "before"
        ? beforeSourceUrl
        : failedSide === "after"
          ? afterSourceUrl
          : afterSourceUrl ?? beforeSourceUrl;

    const failedLabel =
      failedSide === "both"
        ? `kedua naskah (${beforeWork.shortCode} & ${afterWork.shortCode})`
        : failedSide === "before"
          ? `versi pembanding (${beforeWork.shortCode})`
          : `versi baru (${afterWork.shortCode})`;

    const payload: OfficialDiffApiResponse = {
      state: "unavailable",
      failedSide,
      reason,
      pairingReason,
      beforeFrbr,
      afterFrbr,
      beforeWork,
      afterWork,
      candidates,
      sourceUrl,
      beforeSourceUrl,
      afterSourceUrl,
      message: `${FAILED_REASON_COPY[reason].heading} pada ${failedLabel}. ${FAILED_REASON_COPY[reason].message}`,
    };
    return NextResponse.json(payload);
  }

  const diff = diffOfficialDocuments(beforeDocResult.document, afterDocResult.document);

  const payload: OfficialDiffApiResponse = {
    state: "ready",
    mode,
    pairingReason,
    candidates,
    beforeFrbr,
    afterFrbr,
    beforeWork,
    afterWork,
    comparisonMode: diff.comparisonMode,
    summary: diff.summary,
    units: diff.units,
  };
  return NextResponse.json(payload);
}
