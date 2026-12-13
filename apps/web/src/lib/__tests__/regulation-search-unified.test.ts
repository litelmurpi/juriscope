import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getRegulation, searchRegulations } from "../pasal-id";
import { buildReadHref, toUnifiedPasalHref } from "../regulation-search";

describe("unified /pasal search routing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("builds mode=baca hrefs cleanly before #hash without duplication", () => {
    expect(buildReadHref("/pasal/umkm-7")).toBe("/pasal/umkm-7?mode=baca");
    expect(buildReadHref("/pasal/akn/id/act/uu/2008/20#pasal-39")).toBe(
      "/pasal/akn/id/act/uu/2008/20?mode=baca#pasal-39",
    );
    expect(buildReadHref("/pasal/akn/id/act/pp/2026/6?tab=diskusi#pasal-1")).toBe(
      "/pasal/akn/id/act/pp/2026/6?tab=diskusi&mode=baca#pasal-1",
    );
    expect(buildReadHref("/pasal/umkm-7?mode=baca")).toBe("/pasal/umkm-7?mode=baca");
    expect(buildReadHref("/pasal/akn/id/act/uu/2008/20?mode=baca#pasal-39")).toBe(
      "/pasal/akn/id/act/uu/2008/20?mode=baca#pasal-39",
    );
    expect(buildReadHref("/bandingkan")).toBe("/bandingkan");
  });

  it("rewrites legacy /regulasi/ links to unified /pasal/ while preserving query & #pasal fragment", () => {
    expect(
      toUnifiedPasalHref("/regulasi/akn/id/act/uu/2008/11?tab=diskusi#pasal-27"),
    ).toBe("/pasal/akn/id/act/uu/2008/11?tab=diskusi&mode=baca#pasal-27");
    expect(
      toUnifiedPasalHref("/regulasi/akn/id/act/uu/2008/11?tab=diskusi&draft=d1#pasal-27"),
    ).toBe("/pasal/akn/id/act/uu/2008/11?tab=diskusi&draft=d1&mode=baca#pasal-27");
    expect(toUnifiedPasalHref("/regulasi/akn/id/act/uu/2008/20#pasal-39")).toBe(
      "/pasal/akn/id/act/uu/2008/20?mode=baca#pasal-39",
    );
    expect(toUnifiedPasalHref("/pasal/akn/id/act/uu/2008/20#pasal-39")).toBe(
      "/pasal/akn/id/act/uu/2008/20#pasal-39",
    );
    expect(toUnifiedPasalHref("/bandingkan/abc-123")).toBe("/bandingkan/abc-123");
    expect(toUnifiedPasalHref("https://peraturan.go.id/uu-11-2008.pdf#page=3")).toBe(
      "https://peraturan.go.id/uu-11-2008.pdf#page=3",
    );
  });

  it("maps Pasal.id search results to /pasal/<frbr>#pasal-N with hasComparison=true", async () => {
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            results: [
              {
                work: {
                  frbr_uri: "/akn/id/act/uu/2008/20",
                  title: "Undang-Undang Nomor 20 Tahun 2008 tentang Usaha Mikro, Kecil, dan Menengah",
                  type: "uu",
                  type_name: "Undang-Undang",
                  number: "20",
                  year: 2008,
                  status: "diubah",
                  issuing_body: { name: "DPR RI" },
                  source_url: "https://peraturan.go.id/files/uu-20-2008.pdf",
                },
                best_passage: { pasal: "39" },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const response = await searchRegulations("UMKM", 5);
    expect(response.state).toBe("ready");
    expect(response.results).toHaveLength(1);
    expect(response.results[0]).toMatchObject({
      id: "akn/id/act/uu/2008/20",
      href: "/pasal/akn/id/act/uu/2008/20#pasal-39",
      hasComparison: true,
      status: "Diubah",
    });
    expect(buildReadHref(response.results[0].href)).toBe(
      "/pasal/akn/id/act/uu/2008/20?mode=baca#pasal-39",
    );
  });

  it("prefers valid official government sourceUrl in work.source_url when top-level source_url fails policy", async () => {
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            source_url: "https://example.com/file.pdf",
            work: {
              frbr_uri: "/akn/id/act/uu/2016/19",
              title: "Undang-Undang Nomor 19 Tahun 2016 tentang Perubahan atas UU ITE",
              type: "uu",
              type_name: "Undang-Undang",
              number: "19",
              year: 2016,
              status: "berlaku",
              issuing_body: { name: "DPR RI" },
              source_url: "https://peraturan.bpk.go.id/Download/12345/uu-19-2016.pdf",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await getRegulation("akn/id/act/uu/2016/19");
    expect(result.state).toBe("ready");
    if (result.state === "ready") {
      expect(result.sourceUrl).toBe("https://peraturan.bpk.go.id/Download/12345/uu-19-2016.pdf");
      expect(result.sourceCandidates).toEqual([
        "https://peraturan.bpk.go.id/Download/12345/uu-19-2016.pdf",
      ]);
    }
  });

  it("prioritizes work.source_url and retains both valid government sourceCandidates in order", async () => {
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            source_url: "https://peraturan.go.id/files/uu-19-2016.pdf",
            work: {
              frbr_uri: "/akn/id/act/uu/2016/19",
              title: "Undang-Undang Nomor 19 Tahun 2016 tentang Perubahan atas UU ITE",
              type: "uu",
              type_name: "Undang-Undang",
              number: "19",
              year: 2016,
              status: "berlaku",
              issuing_body: { name: "DPR RI" },
              source_url: "https://peraturan.bpk.go.id/Download/12345/uu-19-2016.pdf",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await getRegulation("akn/id/act/uu/2016/19-dual");
    expect(result.state).toBe("ready");
    if (result.state === "ready") {
      expect(result.sourceUrl).toBe("https://peraturan.bpk.go.id/Download/12345/uu-19-2016.pdf");
      expect(result.sourceCandidates).toEqual([
        "https://peraturan.bpk.go.id/Download/12345/uu-19-2016.pdf",
        "https://peraturan.go.id/files/uu-19-2016.pdf",
      ]);
    }
  });

  it("uses short 3500ms timeout without 429 retry for searchRegulations", async () => {
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 429, headers: { "retry-after": "0" } }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await searchRegulations("UMKM", 5);
    expect(response.state).toBe("busy");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(timeoutSpy).toHaveBeenCalledWith(3500);
    timeoutSpy.mockRestore();
  });

  it("uses 8000ms timeout and retries once on 429 for getRegulation", async () => {
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "0" } }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            work: {
              frbr_uri: "/akn/id/act/uu/2020/11",
              title: "Undang-Undang Nomor 11 Tahun 2020 tentang Cipta Kerja",
              type: "uu",
              number: "11",
              year: 2020,
              status: "berlaku",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await getRegulation("akn/id/act/uu/2020/11");
    expect(result.state).toBe("ready");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(timeoutSpy).toHaveBeenCalledWith(8000);
    timeoutSpy.mockRestore();
  });
});
