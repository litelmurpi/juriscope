import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDiffExplainRequestBody,
  resolveClientDiffCacheHit,
  shouldApplyDiffScrollspy,
} from "../official-diff-helpers";

describe("official-pasal-view diff explain & scroll pin regressions", () => {
  it("includes opponentFrbr, beforeVersion, and afterVersion in explain payload when diffData is ready", () => {
    const readyDiff = {
      state: "ready" as const,
      beforeFrbr: "akn/id/act/uu/2016/19",
      afterFrbr: "akn/id/act/uu/2024/1",
      beforeWork: { shortCode: "UU 19/2016" },
      afterWork: { shortCode: "UU 1/2024" },
    };

    const addedPayload = buildDiffExplainRequestBody({
      articleRef: "akn/id/act/uu/2024/1#pasal-i-angka-5-pasal-16b",
      diffStatus: "added",
      persona: "warga",
      diffData: readyDiff,
    });
    expect(addedPayload).toEqual({
      articleRef: "akn/id/act/uu/2024/1#pasal-i-angka-5-pasal-16b",
      diffStatus: "added",
      opponentFrbr: "akn/id/act/uu/2016/19",
      beforeVersion: "UU 19/2016",
      afterVersion: "UU 1/2024",
      persona: "warga",
    });

    const deletedPayload = buildDiffExplainRequestBody({
      articleRef: "akn/id/act/pp/2013/99#pasal-27",
      diffStatus: "deleted",
      persona: "umkm",
      diffData: {
        state: "ready",
        beforeFrbr: "akn/id/act/pp/2013/99",
        afterFrbr: "akn/id/act/pp/2026/27",
        beforeWork: { shortCode: "PP 99/2013" },
        afterWork: { shortCode: "PP 27/2026" },
      },
    });
    expect(deletedPayload).toEqual({
      articleRef: "akn/id/act/pp/2013/99#pasal-27",
      diffStatus: "deleted",
      opponentFrbr: "akn/id/act/pp/2026/27",
      beforeVersion: "PP 99/2013",
      afterVersion: "PP 27/2026",
      persona: "umkm",
    });

    const modifiedPayload = buildDiffExplainRequestBody({
      articleRef: "akn/id/act/uu/2024/1#pasal-i-angka-1-pasal-5",
      beforeRef: "akn/id/act/uu/2016/19#pasal-5",
      diffStatus: "modified",
      persona: "pekerja",
      diffData: readyDiff,
    });
    expect(modifiedPayload).toEqual({
      articleRef: "akn/id/act/uu/2024/1#pasal-i-angka-1-pasal-5",
      beforeArticleRef: "akn/id/act/uu/2016/19#pasal-5",
      diffStatus: "modified",
      beforeVersion: "UU 19/2016",
      afterVersion: "UU 1/2024",
      persona: "pekerja",
    });
  });

  it("includes diffData in fetchExplain useCallback dependency array", () => {
    const source = readFileSync(
      resolve(__dirname, "../official-pasal-view.tsx"),
      "utf8",
    );
    expect(source).toContain("[diffData, normalizedFrbr, risksByNodeId]");
  });

  it("keeps explicitly selected Pasal 5 pinned during window scroll toward sideRail export controls", () => {
    // User clicked Pasal 5 -> pinnedDiffUnitIdRef = "unit-pasal-5"
    expect(
      shouldApplyDiffScrollspy({
        now: 5000,
        suppressUntil: 1000,
        pinnedDiffUnitId: "unit-pasal-5",
        isPointerInRightRail: false,
        sideRailInteractedUntil: 0,
      }),
    ).toBe(false);

    // Even if pin was cleared, interacting with rightRail blocks scrollspy override
    expect(
      shouldApplyDiffScrollspy({
        now: 5000,
        suppressUntil: 1000,
        pinnedDiffUnitId: null,
        isPointerInRightRail: true,
        sideRailInteractedUntil: 6000,
      }),
    ).toBe(false);

    // Once user scrolls inside diffStreamRef (clearing pin) outside rightRail, scrollspy resumes
    expect(
      shouldApplyDiffScrollspy({
        now: 7000,
        suppressUntil: 1000,
        pinnedDiffUnitId: null,
        isPointerInRightRail: false,
        sideRailInteractedUntil: 6000,
      }),
    ).toBe(true);
  });

  it("supports SSR initialDiffData hydration, client diffCacheRef, memoized nodes, and CSS content-visibility", () => {
    const viewSource = readFileSync(
      resolve(__dirname, "../official-pasal-view.tsx"),
      "utf8",
    );
    const cssSource = readFileSync(
      resolve(__dirname, "../pasal.module.css"),
      "utf8",
    );
    const jelajahSource = readFileSync(
      resolve(__dirname, "../../../jelajah/jelajah-view.tsx"),
      "utf8",
    );

    expect(viewSource).toContain("initialDiffData");
    expect(viewSource).toContain("resolveClientDiffCacheHit");
    expect(viewSource).toContain("createOfficialConnectionsIndex");
    expect(viewSource).toContain("React.memo(function OfficialPaperNode");
    expect(viewSource).toContain('import("@/components/regulasi/article-discussion-panel")');
    expect(cssSource).toContain("content-visibility: auto;");
    expect(jelajahSource).toContain('prefetch={result.href.startsWith("/pasal/akn/") ? false : undefined}');
  });

  it("uses history.replaceState for mode & compare switching and keeps 0-fetch diff cache across rapid Baca <-> Perubahan toggles", async () => {
    const viewSource = readFileSync(
      resolve(__dirname, "../official-pasal-view.tsx"),
      "utf8",
    );

    // Ensure mode switching and compare selection/reset do not trigger Next.js RSC router.replace
    const switchFn = viewSource.slice(
      viewSource.indexOf("const switchPageMode"),
      viewSource.indexOf("// Auto-force Unified View"),
    );
    expect(switchFn).toContain("window.history.replaceState(null, \"\", nextUrl)");
    expect(switchFn).not.toContain("router.replace");

    const compareFns = viewSource.slice(
      viewSource.indexOf("const selectCompareCandidate"),
      viewSource.indexOf("const swapCompareDirection"),
    );
    expect(compareFns).toContain("window.history.replaceState");
    expect(compareFns).not.toContain("router.replace");

    // Ensure initialDiffData prop syncs into diffCacheRef
    expect(viewSource).toContain("diffCacheRef.current.set(initialDiffData.requestKey, initialDiffData.data)");

    // Simulate rapid toggle sequence: Baca -> Perubahan (1 fetch) -> Baca -> Perubahan (0 fetch)
    const diffCache = new Map<string, { state: string }>();
    const requestKey = "discover=akn%2Fid%2Fact%2Fuu%2F2024%2F1";
    let fetchCount = 0;

    const enterPerubahan = async () => {
      const hit = resolveClientDiffCacheHit(diffCache, requestKey, false);
      if (hit) return hit;
      fetchCount++;
      const payload = { state: "ready" };
      diffCache.set(requestKey, payload);
      return payload;
    };

    // Start in Baca -> switch to Perubahan (cold client -> 1 fetch)
    await enterPerubahan();
    expect(fetchCount).toBe(1);

    // Rapid toggle: Perubahan -> Baca -> Perubahan -> Baca -> Perubahan (all 0 additional fetches)
    await enterPerubahan();
    await enterPerubahan();
    expect(fetchCount).toBe(1);
  });
});
