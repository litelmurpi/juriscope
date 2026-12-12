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
