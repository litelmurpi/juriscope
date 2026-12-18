import { after, NextResponse } from "next/server";
import { getOfficialDocument } from "@/lib/official-document";
import {
  readCachedDiff,
  rememberCachedDiff,
  writeCachedDiff,
} from "@/lib/official-document/cache";
import {
  fitDiffPayloadWithinBudget,
  loadStageDocumentsInBatches,
} from "@/lib/official-document/diff-route-helpers";
import type { OfficialDiffApiResponse, OfficialDiffWorkSummary } from "@/lib/official-document/diff-types";
import { parserVersion } from "../../../../lib/official-document/extract";
import { FAILED_REASON_COPY } from "@/lib/official-document/initial-document";
import { missingCatalogPdfs, type OfficialDocument, type OfficialDocumentResult } from "../../../../lib/official-document/types";
import { officialSourceUrl } from "@/lib/official-document/source";
import {
  diffOfficialDocumentChain,
  diffOfficialDocuments,
} from "@/lib/official-document/version-diff";
import {
  discoverVersionPair,
  formatVersionShortCode,
  isJudicialDecisionWork,
  isLegalAmendmentRelationship,
  parseAmendmentTarget,
  parseFrbrParts,
  type VersionCandidate,
} from "@/lib/official-document/version-pairing";
import { getRegulation, regulationPath } from "@/lib/pasal-id";

export const runtime = "nodejs";
export const maxDuration = 120;

const DIFF_READY_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
};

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
  for (const key of ["discover", "before", "after", "beforePdf", "afterPdf"] as const) {
    if (url.searchParams.getAll(key).length > 1) {
      return NextResponse.json(
        { error: `Parameter '${key}' tidak boleh diulang.` },
        { status: 400 },
      );
    }
  }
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
  let chainFrbrs: string[] = [];
  let chainStatus: "complete" | "incomplete" | "single" = "complete";
  let chainWarning: string | null = null;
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

    const metaStatus =
      discoverRegResult.state === "ready"
        ? "ready"
        : discoverRegResult.reason === "rate-limited"
          ? "busy"
          : "offline";

    const pairing = await discoverVersionPair(
      validDiscover,
      discoverRegResult.state === "ready" ? discoverRegResult.work : null,
      metaStatus,
    );
    candidates = pairing.candidates ?? [];
    chainFrbrs = pairing.chainFrbrs ?? [];
    chainStatus = pairing.chainStatus ?? "complete";
    chainWarning = pairing.chainWarning ?? null;
    pairingReason = pairing.pairingReason;

    if (pairing.status === "unpaired" || !pairing.beforeFrbr || !pairing.afterFrbr) {
      const unpairedReason =
        pairing.unsupportedReason === "unsupported_document_type"
          ? "unsupported_document_type"
          : !pairing.currentWork
            ? pairing.metadataStatus === "busy"
              ? "metadata_busy"
              : pairing.metadataStatus === "offline"
                ? "metadata_offline"
                : "metadata_unavailable"
            : pairing.searchStatus === "busy"
              ? "search_busy"
              : pairing.searchStatus === "offline"
                ? "search_offline"
                : "no_amendment_found";

      const payload: OfficialDiffApiResponse = {
        state: "unpaired",
        reason: unpairedReason,
        pairingReason: pairing.pairingReason,
        chainStatus: pairing.chainStatus,
        chainWarning: pairing.chainWarning,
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

  const [beforeReg, afterReg] = await Promise.all([
    safeRegFetch(beforeFrbr),
    safeRegFetch(afterFrbr),
  ]);

  if (beforeReg.state === "not-found" || afterReg.state === "not-found") {
    return NextResponse.json(
      { error: "Peraturan tidak ditemukan di katalog resmi." },
      { status: 404 },
    );
  }

  const beforeMetaForTypeCheck = {
    frbr: beforeFrbr,
    title: (beforeReg.state === "ready" ? beforeReg.work.title : null) ?? beforeFrbr,
    type: (beforeReg.state === "ready" ? beforeReg.work.type : null) ?? parseFrbrParts(beforeFrbr).type,
  };
  const afterMetaForTypeCheck = {
    frbr: afterFrbr,
    title: (afterReg.state === "ready" ? afterReg.work.title : null) ?? afterFrbr,
    type: (afterReg.state === "ready" ? afterReg.work.type : null) ?? parseFrbrParts(afterFrbr).type,
  };
  if (isJudicialDecisionWork(beforeMetaForTypeCheck) || isJudicialDecisionWork(afterMetaForTypeCheck)) {
    return NextResponse.json(
      {
        error:
          "Putusan pengadilan atau Mahkamah Konstitusi tidak didukung sebagai pasangan perbandingan peraturan perundang-undangan.",
      },
      { status: 400 },
    );
  }

  const isOverrideAllowedForReg = (overrideUrl: string, reg: RegulationLookupResult) => {
    if (reg.state !== "ready") return false;
    return reg.sourceCandidates.includes(overrideUrl) || reg.sourceUrl === overrideUrl;
  };

  if (beforePdf && !isOverrideAllowedForReg(beforePdf, beforeReg)) {
    return NextResponse.json(
      { error: "URL 'beforePdf' tidak cocok dengan sumber resmi peraturan 'before'." },
      { status: 400 },
    );
  }
  if (afterPdf && !isOverrideAllowedForReg(afterPdf, afterReg)) {
    return NextResponse.json(
      { error: "URL 'afterPdf' tidak cocok dengan sumber resmi peraturan 'after'." },
      { status: 400 },
    );
  }

  const beforeCandidate = candidates.find((c) => c.frbr === beforeFrbr) ?? null;
  const afterCandidate = candidates.find((c) => c.frbr === afterFrbr) ?? null;

  const beforeTitle =
    (beforeReg.state === "ready" ? beforeReg.work.title : null) ??
    beforeCandidate?.title ??
    beforeFrbr;
  const afterTitle =
    (afterReg.state === "ready" ? afterReg.work.title : null) ??
    afterCandidate?.title ??
    afterFrbr;

  const isLegalAmendmentPair =
    mode === "auto" ||
    isLegalAmendmentRelationship(beforeFrbr, beforeTitle, afterFrbr, afterTitle);
  // A manual pair with no amendment relation is still allowed, but it is labelled as such and never cached:
  // the shared cache only holds comparisons between versions of the same regulation.
  const freeComparison = !isLegalAmendmentPair;

  if (!beforePdf && !afterPdf && !freeComparison) {
    const cachedDiff = await readCachedDiff(beforeFrbr, afterFrbr);
    if (cachedDiff && cachedDiff.chainStatus !== "incomplete") {
      const mergedCached: OfficialDiffApiResponse = {
        ...cachedDiff,
        mode,
        pairingReason: mode === "auto" ? pairingReason : cachedDiff.pairingReason,
        ...(candidates.length > 0 ? { candidates } : {}),
        ...(chainFrbrs.length > 0 ? { chainFrbrs } : {}),
      };
      return NextResponse.json(mergedCached, { headers: DIFF_READY_CACHE_HEADERS });
    }
  }

  const beforeParts = parseFrbrParts(beforeFrbr);
  const afterParts = parseFrbrParts(afterFrbr);
  const beforeYear =
    (beforeReg.state === "ready" ? beforeReg.work.year : null) ??
    beforeCandidate?.year ??
    beforeParts.year ??
    0;
  const afterYear =
    (afterReg.state === "ready" ? afterReg.work.year : null) ??
    afterCandidate?.year ??
    afterParts.year ??
    0;
  const beforeOrder = parseAmendmentTarget(beforeTitle)?.amendmentOrder ?? 0;
  const afterOrder = parseAmendmentTarget(afterTitle)?.amendmentOrder ?? 0;

  const isReverseDirection =
    isLegalAmendmentPair &&
    ((beforeYear > 0 && afterYear > 0 && beforeYear > afterYear) ||
      (beforeYear === afterYear && beforeOrder > afterOrder));

  const canonicalBefore = isReverseDirection ? afterFrbr : beforeFrbr;
  const canonicalAfter = isReverseDirection ? beforeFrbr : afterFrbr;

  // In manual mode for multi-stage amendment pairs, discover intermediate stages if needed
  if (!rawDiscover && isLegalAmendmentPair && chainFrbrs.length === 0) {
    const canonicalAfterWork =
      canonicalAfter === afterFrbr
        ? afterReg.state === "ready"
          ? afterReg.work
          : null
        : beforeReg.state === "ready"
          ? beforeReg.work
          : null;
    const canonicalAfterOrder = isReverseDirection ? beforeOrder : afterOrder;
    if (canonicalAfterOrder >= 2) {
      const chainDiscovery = await discoverVersionPair(canonicalAfter, canonicalAfterWork);
      if (chainDiscovery.chainFrbrs.length > 0) {
        chainFrbrs = chainDiscovery.chainFrbrs;
        chainStatus = chainDiscovery.chainStatus;
        chainWarning = chainDiscovery.chainWarning;
      }
    }
  }

  let beforeChainFrbrs = [canonicalBefore];
  let afterChainFrbrs = [canonicalBefore, canonicalAfter];
  if (isLegalAmendmentPair && chainFrbrs.length >= 2) {
    const bIdx = chainFrbrs.indexOf(canonicalBefore);
    const aIdx = chainFrbrs.indexOf(canonicalAfter);
    if (bIdx !== -1 && aIdx !== -1 && bIdx < aIdx) {
      beforeChainFrbrs = chainFrbrs.slice(0, bIdx + 1);
      afterChainFrbrs = chainFrbrs.slice(0, aIdx + 1);
    }
  }

  const allStageFrbrs = Array.from(new Set([...beforeChainFrbrs, ...afterChainFrbrs]));
  const docResultByFrbr = await loadStageDocumentsInBatches(
    allStageFrbrs,
    {
      beforeFrbr,
      afterFrbr,
      beforePdf,
      afterPdf,
    },
    getOfficialDocument,
  );

  const beforeDocResult = docResultByFrbr.get(beforeFrbr)!;
  const afterDocResult = docResultByFrbr.get(afterFrbr)!;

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
    const beforeSourceUrl = (beforeDocResult.state === "failed" && beforeDocResult.reason === "scanned-needs-ocr"
      ? beforeDocResult.sourceUrl : null) ?? beforeWork.sourceUrl ?? null;
    const afterSourceUrl = (afterDocResult.state === "failed" && afterDocResult.reason === "scanned-needs-ocr"
      ? afterDocResult.sourceUrl : null) ?? afterWork.sourceUrl ?? null;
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

  const failedPrecursorStages = allStageFrbrs.filter((frbr) => {
    if (frbr === beforeFrbr || frbr === afterFrbr) return false;
    return docResultByFrbr.get(frbr)?.state === "failed";
  });

  if (isLegalAmendmentPair && afterChainFrbrs.length > 2 && failedPrecursorStages.length > 0) {
    const busyStage = failedPrecursorStages.find((frbr) => {
      const res = docResultByFrbr.get(frbr);
      return res?.state === "failed" && res.reason === "rate-limited";
    });
    if (busyStage) {
      const busyParts = parseFrbrParts(busyStage);
      const busyCode = formatVersionShortCode(busyParts.type, busyParts.number, busyParts.year, busyStage);
      const payload: OfficialDiffApiResponse = {
        state: "unavailable",
        failedSide: "both",
        reason: "rate-limited",
        pairingReason,
        beforeFrbr,
        afterFrbr,
        beforeWork,
        afterWork,
        candidates,
        sourceUrl: afterWork.sourceUrl ?? beforeWork.sourceUrl ?? null,
        beforeSourceUrl: beforeWork.sourceUrl ?? null,
        afterSourceUrl: afterWork.sourceUrl ?? null,
        message: `Ekstraksi naskah tahap pendahulu (${busyCode}) sedang antre karena batas paralel server. Silakan muat ulang sebentar lagi agar rantai konsolidasi lengkap.`,
      };
      return NextResponse.json(payload, { status: 503 });
    }

    const failedStageLabels = failedPrecursorStages.map((frbr) => {
      const parts = parseFrbrParts(frbr);
      return formatVersionShortCode(parts.type, parts.number, parts.year, frbr);
    });
    chainStatus = "incomplete";
    chainWarning = `Rantai perubahan belum lengkap karena naskah tahap pendahulu (${failedStageLabels.join(", ")}) gagal dimuat. Sebagian pasal induk mungkin belum terkonsolidasi.`;
  }

  const allChainDocsReady =
    isLegalAmendmentPair &&
    afterChainFrbrs.length > 2 &&
    allStageFrbrs.every((frbr) => docResultByFrbr.get(frbr)?.state === "ready");

  const diff = allChainDocsReady
    ? diffOfficialDocumentChain({
        beforeFrbr: canonicalBefore,
        afterFrbr: canonicalAfter,
        beforeChainDocs: beforeChainFrbrs.map(
          (frbr) => (docResultByFrbr.get(frbr) as Extract<OfficialDocumentResult, { state: "ready" }>).document,
        ),
        afterChainDocs: afterChainFrbrs.map(
          (frbr) => (docResultByFrbr.get(frbr) as Extract<OfficialDocumentResult, { state: "ready" }>).document,
        ),
        comparisonStrategy: "amendment",
        invertResult: isReverseDirection,
      })
    : diffOfficialDocuments(
        isReverseDirection ? afterDocResult.document : beforeDocResult.document,
        isReverseDirection ? beforeDocResult.document : afterDocResult.document,
        {
          comparisonStrategy: isLegalAmendmentPair ? "auto" : "consolidated",
          invertResult: isReverseDirection,
        },
      );

  if (diff.unparsedAmendmentFrbrs?.length) {
    const labels = diff.unparsedAmendmentFrbrs.map((frbr) => {
      const parts = parseFrbrParts(frbr);
      return formatVersionShortCode(parts.type, parts.number, parts.year, frbr);
    });
    chainStatus = "incomplete";
    chainWarning = `Rantai perubahan belum lengkap karena struktur perubahan ${labels.join(", ")} belum terbaca.`;
  }

  const payload = fitDiffPayloadWithinBudget(
    (unitSlice, { truncated, truncationNotice }) => ({
      state: "ready",
      mode,
      pairingReason,
      chainStatus,
      chainWarning,
      ...(chainFrbrs.length > 0 ? { chainFrbrs } : {}),
      candidates,
      beforeFrbr,
      afterFrbr,
      beforeWork,
      afterWork,
      comparisonMode: diff.comparisonMode,
      ...(freeComparison ? { freeComparison: true } : {}),
      summary: diff.summary,
      units: unitSlice,
      ...(truncated
        ? {
            truncated: true,
            totalUnitsCount: diff.units.length,
            truncationNotice,
          }
        : {}),
    }),
    diff.units,
    3_500_000,
  );

  const canCache = !freeComparison && !beforePdf && !afterPdf && payload.chainStatus !== "incomplete" &&
    Array.from(docResultByFrbr.values()).every(
      (result) => result.state === "ready" && result.document.extraction.parserVersion === parserVersion &&
        !missingCatalogPdfs(result.document).length,
    );
  if (canCache) {
    rememberCachedDiff(beforeFrbr, afterFrbr, payload);
    const persistDiff = () =>
      writeCachedDiff(beforeFrbr, afterFrbr, payload).catch(() => false);
    try {
      after(persistDiff);
    } catch {
      void persistDiff();
    }
  }

  return NextResponse.json(
    payload,
    canCache
      ? { headers: DIFF_READY_CACHE_HEADERS }
      : undefined,
  );
}
