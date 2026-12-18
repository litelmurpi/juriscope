import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { searchRegulations } from "../pasal-id";
import { findLocalResults, meaningfulSearchQuery, meaningfulSearchTerms, tidyRegulationTitle } from "../regulation-search";

describe("search relevance", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("drops stop-words and vowel-less gibberish but keeps numbers and legal acronyms", () => {
    expect(meaningfulSearchTerms("xyzqwe tidak ada")).toEqual(["xyzqwe"]);
    expect(meaningfulSearchTerms("qzxwv")).toEqual([]);
    expect(meaningfulSearchTerms("tidak ada yang")).toEqual([]);
    expect(meaningfulSearchQuery("UU 1 2024")).toBe("uu 1 2024");
    expect(meaningfulSearchQuery("berapa lama PKWT?")).toBe("lama pkwt");
    expect(meaningfulSearchQuery("Pajak  daerah  dan retribusi")).toBe("pajak daerah retribusi");
    expect(meaningfulSearchTerms("BPJS PPN KUHP")).toEqual(["bpjs", "ppn", "kuhp"]);
  });

  it("keeps vowel-less legal acronyms of any length", () => {
    const acronyms = ["PKWT", "PKWTT", "PPNBM", "PPN", "PPH", "BPHTB", "PBB", "KUHP", "KUHAP", "KUHPER", "APBN", "APBD", "RPJMN", "RTRW", "SKCK", "NPWP"];
    expect(meaningfulSearchTerms(acronyms.join(" "))).toEqual(acronyms.map((acronym) => acronym.toLowerCase()));
    expect(meaningfulSearchQuery("tarif PPNBM")).toBe("tarif ppnbm");
    // unknown vowel-less 5-letter tokens without q/x/z are kept rather than risk hiding a real acronym
    expect(meaningfulSearchTerms("PPHPD")).toEqual(["pphpd"]);
    expect(meaningfulSearchTerms("bcdfgh qzxwv")).toEqual([]);
  });

  it("returns the empty state without calling the catalog when nothing meaningful remains", async () => {
    const fetchMock = vi.fn();
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");
    vi.stubGlobal("fetch", fetchMock);
    for (const query of ["qzxwv", "tidak ada", "yang dan atau"]) {
      expect(await searchRegulations(query, 5)).toEqual({ state: "ready", results: [] });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends only meaningful terms to the catalog", async () => {
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ results: [] }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await searchRegulations("xyzqwe tidak ada", 5);
    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(new URL(url).searchParams.get("q")).toBe("xyzqwe");
  });

  it("still queries the catalog for legal acronyms", async () => {
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ results: [] }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await searchRegulations("PKWTT", 5);
    expect(new URL(String(fetchMock.mock.calls[0]?.[0])).searchParams.get("q")).toBe("pkwtt");
  });

  it("labels revoked catalog regulations as Dicabut", async () => {
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");
    const work = (status: string, number: string) => ({
      frbr_uri: `/akn/id/act/uu/2003/${number}`, title: `UU ${number}`, type: "uu", type_name: "Undang-Undang",
      number, year: 2003, status,
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ work: work("dicabut", "13") }, { work: work("diubah", "14") }, { work: work("berlaku", "15") }],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    const response = await searchRegulations("ketenagakerjaan dicabut", 5);
    expect(response.results.map(({ status }) => status)).toEqual(["Dicabut", "Diubah", "Berlaku"]);
  });

  it("does not match local preview examples on stop-words alone", () => {
    expect(findLocalResults("tidak ada", 5)).toEqual([]);
    expect(findLocalResults("qzxwv", 5)).toEqual([]);
  });

  it("tidies glued catalog titles for display", () => {
    expect(
      tidyRegulationTitle(
        "Undang-Undang Nomor 4 Tahun 2026 tentang UNDANG-UNDANG REPUBLIK INDONESIANOMOR 4 TAHUN 2026TENTANGPERUBAHAN ATAS UNDANG-UNDANG NOMOR 4 TAHUN 2019",
      ),
    ).toBe("Undang-Undang Nomor 4 Tahun 2026 tentang PERUBAHAN ATAS UNDANG-UNDANG NOMOR 4 TAHUN 2019");
    expect(tidyRegulationTitle("Undang-Undang Nomor 13 Tahun 2003 tentang KETENAGAKERJAAN")).toBe(
      "Undang-Undang Nomor 13 Tahun 2003 tentang KETENAGAKERJAAN",
    );
  });
});

describe("discussion cluster labels", () => {
  it("drops stop-words from cluster keywords but never returns an empty label", async () => {
    const { readableKeywords } = await import("../regulation-search");
    expect(readableKeywords(["agar", "definisi", "frasa"])).toEqual(["definisi", "frasa"]);
    expect(readableKeywords(["tidak", "agar"])).toEqual(["tidak", "agar"]);
  });
});
