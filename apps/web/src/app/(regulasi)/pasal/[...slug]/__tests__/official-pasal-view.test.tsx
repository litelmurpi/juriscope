import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  buildDiffExplainRequestBody,
  createClientDiffCache,
  orderPairChronologically,
  resolveClientDiffCacheHit,
  shouldApplyDiffScrollspy,
  storeClientDiffCacheEntry,
} from "../official-diff-helpers";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

import { FAILED_REASON_COPY } from "../../../../../lib/official-document/initial-document";
import { AutoRecheck, DocumentStatusBox, ExtractionProgress } from "../extraction-status";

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

    // Ensure initialDiffData prop syncs into diffCacheRef via storeClientDiffCacheEntry
    expect(viewSource).toContain("storeClientDiffCacheEntry");

    // Simulate rapid toggle sequence: Baca -> Perubahan (1 fetch) -> Baca -> Perubahan (0 fetch)
    const diffCache = new Map<string, { state: string; chainStatus?: string; beforeFrbr?: string; afterFrbr?: string }>();
    const requestKey = "discover=akn%2Fid%2Fact%2Fuu%2F2024%2F1";
    let fetchCount = 0;

    const enterPerubahan = async () => {
      const hit = resolveClientDiffCacheHit(diffCache, requestKey, false);
      if (hit) return hit;
      fetchCount++;
      const payload = {
        state: "ready",
        chainStatus: "complete",
        beforeFrbr: "akn/id/act/uu/2016/19",
        afterFrbr: "akn/id/act/uu/2024/1",
      };
      storeClientDiffCacheEntry(diffCache, requestKey, payload);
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

  it("caches canonical before/after alias key from SSR discover payload so returning via initial chip is 0-fetch", () => {
    const discoverKey = new URLSearchParams({ discover: "akn/id/act/uu/2024/1" }).toString();
    const ssrPayload = {
      state: "ready",
      chainStatus: "complete",
      beforeFrbr: "akn/id/act/uu/2016/19",
      afterFrbr: "akn/id/act/uu/2024/1",
    };
    const cache = createClientDiffCache({ requestKey: discoverKey, data: ssrPayload });

    let fetchCount = 0;
    const selectChip = (compareFrbr: string) => {
      const ordered = orderPairChronologically(
        "akn/id/act/uu/2024/1",
        { year: 2024, title: "UU No. 1 Tahun 2024" },
        compareFrbr,
        { year: compareFrbr.includes("2008") ? 2008 : 2016 },
      );
      const queryKey = new URLSearchParams({
        before: ordered.beforeFrbr,
        after: ordered.afterFrbr,
      }).toString();
      const hit = resolveClientDiffCacheHit(cache, queryKey, false);
      if (hit) return hit;
      fetchCount++;
      const fetched = {
        state: "ready",
        chainStatus: "complete",
        beforeFrbr: ordered.beforeFrbr,
        afterFrbr: ordered.afterFrbr,
      };
      storeClientDiffCacheEntry(cache, queryKey, fetched);
      return fetched;
    };

    // 1. Click other version chip (UU 11/2008) -> 1 fetch
    const firstSwitch = selectChip("akn/id/act/uu/2008/11");
    expect(firstSwitch.beforeFrbr).toBe("akn/id/act/uu/2008/11");
    expect(fetchCount).toBe(1);

    // 2. Click back to initial paired chip (UU 19/2016) -> 0 additional fetch via canonical alias!
    const backToInitial = selectChip("akn/id/act/uu/2016/19");
    expect(backToInitial).toBe(ssrPayload);
    expect(fetchCount).toBe(1);
  });
});

describe("official-pasal-view extraction status UI", () => {
  it("renders ExtractionProgress with the 85 s extraction budget", () => {
    const html = renderToStaticMarkup(React.createElement(ExtractionProgress));
    expect(html).toContain("Mengunduh naskah resmi");
    expect(html).toContain("Berjalan 0 dtk");
    expect(html).toContain("±1 mnt 25 dtk");
  });

  it("keeps 'Waktu muat naskah habis' with AutoRecheck for state: failed with reason: timeout", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        DocumentStatusBox,
        {
          heading: FAILED_REASON_COPY.timeout.heading,
          message: FAILED_REASON_COPY.timeout.message,
          officialSourceHref: "https://peraturan.bpk.go.id/Download/uu-11-2008.pdf",
        },
        React.createElement(AutoRecheck, { intervalSeconds: 30 }),
      ),
    );

    expect(html).toContain("Waktu muat naskah habis");
    expect(html).toContain("Diperiksa ulang otomatis dalam 30 dtk");
    expect(html).toContain("Periksa sekarang");
    expect(html).toContain("Buka naskah resmi");
  });
});

describe("official-pasal-view UI upgrades on top of perf layer", () => {
  const read = (file: string) => readFileSync(resolve(__dirname, file), "utf8");
  const viewSource = read("../official-pasal-view.tsx");
  const pageSource = read("../page.tsx");
  const loadingSource = read("../loading.tsx");
  const previewSource = read("../preview-view.tsx");
  const cssSource = read("../pasal.module.css");

  it("wires ExtractionProgress into the Suspense fallback and loading.tsx without a pre-Suspense await", () => {
    expect(pageSource).toContain("<ExtractionProgress />");
    expect(loadingSource).toContain("<ExtractionProgress />");
    expect(pageSource).toMatch(/getOfficialDocument\(frbrPath\)\.then\(\(result\) =>\s*result\.state === "ready" \? buildInitialReaderDocument\(result\) : result/);
    // isRegulationSaved stays inside the parallel Promise.all, not awaited serially.
    expect(pageSource).not.toMatch(/const initialSaved = await isRegulationSaved/);
    expect(pageSource).toContain("initialDiffData={initialDiffData}");
  });

  it("keeps cd46f82 performance primitives", () => {
    expect(viewSource).toContain("React.memo(");
    expect(viewSource).toContain("useSyncExternalStore");
    expect(viewSource).toContain("window.history.replaceState");
    expect(viewSource).toContain("diffCacheRef");
    expect(viewSource).toContain("initialDiffData");
    expect(viewSource).toMatch(/dynamic\(\s*\(\)\s*=>\s*import\("@\/components\/regulasi\/article-discussion-panel"\)/);
    expect(cssSource).toContain("content-visibility: auto");
  });

  it("uses custom disclosure, editorial icon, toast, recheck and dot legend instead of letter badges", () => {
    for (const src of [viewSource, previewSource]) {
      expect(src).not.toMatch(/\bBookOpen\b/);
      expect(src).toContain('d="M9.5 1.75v3.5H13"');
      expect(src).toContain("ActionToast");
    }
    expect(viewSource).not.toContain("<details");
    expect(viewSource).not.toContain("<summary");
    expect(viewSource).toContain("aria-expanded={extractionIssuesOpen}");
    expect(viewSource).toContain("<AutoRecheck");
    expect(viewSource).toContain('documentResult.state === "ready" ? `Isi Peraturan (${totalArticlesCount} Pasal)` : "Isi Peraturan"');
    expect(viewSource).not.toMatch(/>\s*W\{/);
    expect(viewSource).not.toContain("badgeA");
    expect(viewSource).not.toContain('className="animate-spin"');
    expect(viewSource).not.toMatch(/TF-IDF|deterministik|\(OCR\)/);
  });

  it("renders a single compact unpaired compare card without Tutup Pencarian or duplicate PDF banner", () => {
    expect(viewSource).not.toContain("Tutup Pencarian");
    expect(viewSource).toContain("Belum ada pasangan perubahan otomatis");
    expect(viewSource).toContain("Cari peraturan pembanding di bawah, atau unggah draf PDF sendiri.");
    expect(viewSource).toContain("<span>Unggah Draf PDF</span>");
    expect(viewSource).toContain("renderCompareSearchPanel(true)");
    expect(viewSource).toContain("isCompareSearchActive");
    expect(viewSource).toContain('pageMode === "perubahan" && diffData?.state === "unavailable"');
    expect(viewSource).not.toContain('pageMode === "perubahan" && diffData?.state !== "ready"');

    // Single 14px card without nested bordered diffSearchBox
    const diffSelectorBlock = cssSource.slice(
      cssSource.indexOf(".diffSelectorBar {"),
      cssSource.indexOf(".diffSelectorTop {"),
    );
    expect(diffSelectorBlock).toContain("border-radius: var(--radius-window);");
    expect(diffSelectorBlock).toContain("background: var(--bg-card);");

    const diffSearchBoxBlock = cssSource.slice(
      cssSource.indexOf(".diffSearchBox {"),
      cssSource.indexOf(".diffSearchInputWrap {"),
    );
    expect(diffSearchBoxBlock).not.toContain("border:");
    expect(diffSearchBoxBlock).not.toContain("background:");

    const diffSearchInputWrapBlock = cssSource.slice(
      cssSource.indexOf(".diffSearchInputWrap {"),
      cssSource.indexOf(".diffSearchInputWrap:focus-within {"),
    );
    expect(diffSearchInputWrapBlock).toContain("border-radius: 999px;");
  });

  it("gates /bandingkan behind requireWorkspaceUser and prompts login on unauthenticated PDF compare links", () => {
    const comparePageSource = read("../../../../(workspace)/bandingkan/page.tsx");
    expect(comparePageSource).toContain("requireWorkspaceUser");
    expect(comparePageSource).not.toContain("getOptionalWorkspaceUser");
    expect(comparePageSource).toContain('query.set("simpan", params.simpan)');
    expect(comparePageSource).toContain('query.set("mode", params.mode)');

    expect(viewSource).toContain('type LoginPromptReason = "save" | "notify" | "compare" | null;');
    expect(viewSource).toContain("Masuk untuk mengunggah & membandingkan draf PDF");
    expect(viewSource).toContain('loginPrompt === "compare" ? "/bandingkan" : currentReturnUrl()');
    expect(viewSource).toContain("<LoginPromptModal");

    const compareLinks = [...viewSource.matchAll(/<Link[\s\S]*?href="\/bandingkan"[\s\S]*?>/g)];
    expect(compareLinks.length).toBe(5);
    for (const [linkTag] of compareLinks) {
      expect(linkTag).toContain("onClick={handleCompareDraftClick}");
      expect(linkTag).toContain("prefetch={isLoggedIn ? undefined : false}");
    }

    expect(viewSource).not.toContain("Uji Draf PDF Sendiri");
    expect(cssSource).toContain("margin-top: 16px;");
  });
});
