import { afterEach, describe, expect, it, vi } from "vitest";
import { searchRegulations } from "../pasal-id";
import { buildReadHref } from "../regulation-search";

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
});
