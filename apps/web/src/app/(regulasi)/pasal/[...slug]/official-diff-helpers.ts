export interface DiffExplainContextInput {
  articleRef: string;
  beforeRef?: string;
  diffStatus?: "modified" | "added" | "deleted";
  persona: "warga" | "mahasiswa" | "pekerja" | "umkm";
  diffData:
    | {
        state: "ready";
        beforeFrbr: string;
        afterFrbr: string;
        beforeWork: { shortCode: string };
        afterWork: { shortCode: string };
      }
    | { state: string }
    | null;
}

export function buildDiffExplainRequestBody(input: DiffExplainContextInput) {
  const { articleRef, beforeRef, diffStatus, persona, diffData } = input;
  const readyDiff =
    diffData && diffData.state === "ready" && "beforeFrbr" in diffData ? diffData : null;
  const opponentFrbr = readyDiff
    ? diffStatus === "added"
      ? readyDiff.beforeFrbr
      : diffStatus === "deleted"
        ? readyDiff.afterFrbr
        : undefined
    : undefined;
  const beforeVersion = readyDiff ? readyDiff.beforeWork.shortCode : undefined;
  const afterVersion = readyDiff ? readyDiff.afterWork.shortCode : undefined;

  return {
    articleRef,
    ...(beforeRef ? { beforeArticleRef: beforeRef } : {}),
    ...(diffStatus ? { diffStatus } : {}),
    ...(opponentFrbr ? { opponentFrbr } : {}),
    ...(beforeVersion ? { beforeVersion } : {}),
    ...(afterVersion ? { afterVersion } : {}),
    persona,
  };
}

export function shouldApplyDiffScrollspy(params: {
  now: number;
  suppressUntil: number;
  pinnedDiffUnitId: string | null;
  isPointerInRightRail: boolean;
  sideRailInteractedUntil: number;
}): boolean {
  if (params.now < params.suppressUntil) return false;
  if (params.pinnedDiffUnitId) return false;
  if (params.isPointerInRightRail || params.now < params.sideRailInteractedUntil) return false;
  return true;
}

const ORDINAL_ORDER_HINTS: Record<string, number> = {
  pertama: 1,
  kesatu: 1,
  kedua: 2,
  ketiga: 3,
  keempat: 4,
  kelima: 5,
  keenam: 6,
};

function extractYearFromFrbr(frbr: string): number | null {
  const m = /^akn\/id\/act\/[a-z0-9_-]+\/(\d{4})\//i.exec(frbr.replace(/^\//, ""));
  return m ? Number(m[1]) : null;
}

function extractAmendmentOrderHint(title: string): number {
  const match = /\bperubahan(?:\s+(pertama|kesatu|kedua|ketiga|keempat|kelima|keenam))?\s+atas\b/i.exec(
    title,
  );
  if (!match) return 0;
  if (!match[1]) return 1;
  return ORDINAL_ORDER_HINTS[match[1].toLowerCase()] ?? 1;
}

export function orderPairChronologically(
  currentFrbr: string,
  currentMeta: { title?: string | null; year?: number | null; number?: string | null },
  compareFrbr: string,
  compareMeta?: { title?: string | null; year?: number | null; amendmentOrder?: number } | null,
): { beforeFrbr: string; afterFrbr: string } {
  const yearA = currentMeta.year ?? extractYearFromFrbr(currentFrbr) ?? 0;
  const yearB = compareMeta?.year ?? extractYearFromFrbr(compareFrbr) ?? 0;

  if (yearB !== yearA && yearA > 0 && yearB > 0) {
    return yearB < yearA
      ? { beforeFrbr: compareFrbr, afterFrbr: currentFrbr }
      : { beforeFrbr: currentFrbr, afterFrbr: compareFrbr };
  }

  const orderA = currentMeta.title ? extractAmendmentOrderHint(currentMeta.title) : 0;
  const orderB =
    compareMeta?.amendmentOrder ??
    (compareMeta?.title ? extractAmendmentOrderHint(compareMeta.title) : 0);

  if (orderB !== orderA) {
    return orderB < orderA
      ? { beforeFrbr: compareFrbr, afterFrbr: currentFrbr }
      : { beforeFrbr: currentFrbr, afterFrbr: compareFrbr };
  }

  return compareFrbr < currentFrbr
    ? { beforeFrbr: compareFrbr, afterFrbr: currentFrbr }
    : { beforeFrbr: currentFrbr, afterFrbr: compareFrbr };
}

export function resolveClientDiffCacheHit<T>(
  cache: Map<string, T>,
  requestKey: string,
  isExplicitReload: boolean,
): T | undefined {
  if (isExplicitReload) return undefined;
  return cache.get(requestKey);
}

export interface CacheableDiffResponse {
  state: string;
  chainStatus?: string;
  beforeFrbr?: string;
  afterFrbr?: string;
}

export function storeClientDiffCacheEntry<T extends CacheableDiffResponse>(
  cache: Map<string, T>,
  requestKey: string,
  payload: T,
): void {
  if (payload.state === "ready" && payload.chainStatus !== "incomplete") {
    cache.set(requestKey, payload);
    if (payload.beforeFrbr && payload.afterFrbr) {
      const pairAliasKey = new URLSearchParams({
        before: payload.beforeFrbr,
        after: payload.afterFrbr,
      }).toString();
      cache.set(pairAliasKey, payload);
    }
    return;
  }
  if (payload.state === "unpaired") {
    cache.set(requestKey, payload);
  }
}

export function createClientDiffCache<T extends CacheableDiffResponse>(
  initial?: { requestKey: string; data: T } | null,
): Map<string, T> {
  const cache = new Map<string, T>();
  if (initial) {
    storeClientDiffCacheEntry(cache, initial.requestKey, initial.data);
  }
  return cache;
}
