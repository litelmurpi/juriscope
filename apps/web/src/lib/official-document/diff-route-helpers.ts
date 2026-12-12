import type { OfficialDiffApiResponse, OfficialDiffUnitPayload } from "./diff-types";
import type { OfficialDocumentResult } from "./types";

const MAX_CONCURRENT_STAGE_BATCH = 2;
const BUSY_RETRY_DELAYS_MS = [350, 900];

export type StageDocumentLoader = (
  frbr: string,
  officialPdf?: string,
) => Promise<OfficialDocumentResult>;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Loads official documents for all chain stages in sequential batches of at most 2
 * to respect the extractor's MAX_CONCURRENT_EXTRACTIONS = 2 limit, prioritizing
 * the `before` and `after` endpoints and retrying briefly on transient `rate-limited`.
 */
export async function loadStageDocumentsInBatches(
  stageFrbrs: string[],
  options: {
    beforeFrbr: string;
    afterFrbr: string;
    beforePdf?: string;
    afterPdf?: string;
    retryDelaysMs?: number[];
  },
  loader: StageDocumentLoader,
): Promise<Map<string, OfficialDocumentResult>> {
  const uniqueStages = Array.from(new Set(stageFrbrs));
  const prioritized = [
    ...uniqueStages.filter((f) => f === options.beforeFrbr || f === options.afterFrbr),
    ...uniqueStages.filter((f) => f !== options.beforeFrbr && f !== options.afterFrbr),
  ];

  const results = new Map<string, OfficialDocumentResult>();
  const retryDelays = options.retryDelaysMs ?? BUSY_RETRY_DELAYS_MS;

  const getPdfOverride = (frbr: string) =>
    frbr === options.beforeFrbr
      ? options.beforePdf
      : frbr === options.afterFrbr
        ? options.afterPdf
        : undefined;

  for (let i = 0; i < prioritized.length; i += MAX_CONCURRENT_STAGE_BATCH) {
    const batch = prioritized.slice(i, i + MAX_CONCURRENT_STAGE_BATCH);
    const batchResults = await Promise.all(
      batch.map((frbr) => loader(frbr, getPdfOverride(frbr))),
    );
    batch.forEach((frbr, idx) => {
      results.set(frbr, batchResults[idx]!);
    });
  }

  for (const delayMs of retryDelays) {
    const busyStages = prioritized.filter((frbr) => {
      const res = results.get(frbr);
      return res?.state === "failed" && res.reason === "rate-limited";
    });
    if (busyStages.length === 0) break;
    if (delayMs > 0) await sleep(delayMs);

    for (let i = 0; i < busyStages.length; i += MAX_CONCURRENT_STAGE_BATCH) {
      const batch = busyStages.slice(i, i + MAX_CONCURRENT_STAGE_BATCH);
      const batchResults = await Promise.all(
        batch.map((frbr) => loader(frbr, getPdfOverride(frbr))),
      );
      batch.forEach((frbr, idx) => {
        results.set(frbr, batchResults[idx]!);
      });
    }
  }

  return results;
}

/**
 * Enforces a hard < maxBytes JSON payload cap on ready diff responses.
 * If even a single hunk exceeds the limit, its `lines` (and `oldText`/`newText` if needed)
 * are trimmed with `unitTruncated: true` so the response never exceeds maxBytes.
 */
export function fitDiffPayloadWithinBudget(
  buildPayload: (
    units: OfficialDiffUnitPayload[],
    meta: { truncated: boolean; truncationNotice: string | null },
  ) => Extract<OfficialDiffApiResponse, { state: "ready" }>,
  allUnits: OfficialDiffUnitPayload[],
  maxBytes = 3_500_000,
): Extract<OfficialDiffApiResponse, { state: "ready" }> {
  const initial = buildPayload(allUnits, { truncated: false, truncationNotice: null });
  if (Buffer.byteLength(JSON.stringify(initial), "utf8") <= maxBytes) {
    return initial;
  }

  const targetBudget = Math.min(maxBytes - 100_000, Math.floor(maxBytes * 0.97));
  if (allUnits.length > 1) {
    let low = 1;
    let high = allUnits.length;
    let best = 0;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const notice = `Menampilkan ${mid} dari ${allUnits.length} pasal perubahan agar respons tetap di bawah batas ukuran.`;
      const probe = buildPayload(allUnits.slice(0, mid), {
        truncated: true,
        truncationNotice: notice,
      });
      if (Buffer.byteLength(JSON.stringify(probe), "utf8") <= targetBudget) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    if (best >= 1) {
      const notice = `Menampilkan ${best} dari ${allUnits.length} pasal perubahan agar respons tetap di bawah batas ukuran.`;
      return buildPayload(allUnits.slice(0, best), {
        truncated: true,
        truncationNotice: notice,
      });
    }
  }

  // Single oversized hunk (or first hunk alone exceeds maxBytes): trim its lines
  const firstUnit = allUnits[0];
  if (!firstUnit) {
    return buildPayload([], {
      truncated: true,
      truncationNotice: "Sebagian isi pasal dipangkas agar respons tetap di bawah batas ukuran.",
    });
  }

  const notice =
    allUnits.length > 1
      ? `Menampilkan 1 dari ${allUnits.length} pasal perubahan (sebagian baris dipangkas agar respons tetap di bawah batas ukuran).`
      : "Sebagian baris pada pasal ini dipangkas agar respons tetap di bawah batas ukuran.";

  let lineLow = 0;
  let lineHigh = firstUnit.lines.length;
  let bestLines = 0;
  while (lineLow <= lineHigh) {
    const mid = Math.floor((lineLow + lineHigh) / 2);
    const trimmedUnit: OfficialDiffUnitPayload = {
      ...firstUnit,
      lines: firstUnit.lines.slice(0, mid),
      unitTruncated: true,
    };
    const probe = buildPayload([trimmedUnit], {
      truncated: true,
      truncationNotice: notice,
    });
    if (Buffer.byteLength(JSON.stringify(probe), "utf8") <= targetBudget) {
      bestLines = mid;
      lineLow = mid + 1;
    } else {
      lineHigh = mid - 1;
    }
  }

  let finalUnit: OfficialDiffUnitPayload = {
    ...firstUnit,
    lines: firstUnit.lines.slice(0, bestLines),
    unitTruncated: true,
  };
  let finalPayload = buildPayload([finalUnit], {
    truncated: true,
    truncationNotice: notice,
  });

  if (Buffer.byteLength(JSON.stringify(finalPayload), "utf8") > maxBytes) {
    finalUnit = {
      ...finalUnit,
      lines: [],
      oldText: finalUnit.oldText.slice(0, 40_000),
      newText: finalUnit.newText.slice(0, 40_000),
      unitTruncated: true,
    };
    finalPayload = buildPayload([finalUnit], {
      truncated: true,
      truncationNotice: notice,
    });
  }

  return finalPayload;
}
