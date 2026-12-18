import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getRegulationMock, searchRegulationsMock, readCachedDocumentMock } = vi.hoisted(() => ({
  getRegulationMock: vi.fn(),
  searchRegulationsMock: vi.fn(),
  readCachedDocumentMock: vi.fn(),
}));

vi.mock("../cache", async () => {
  const actual = await vi.importActual<typeof import("../cache")>("../cache");
  return { ...actual, readCachedDocument: readCachedDocumentMock };
});

vi.mock("../../pasal-id", async () => {
  const actual = await vi.importActual<typeof import("../../pasal-id")>("../../pasal-id");
  return {
    ...actual,
    getRegulation: getRegulationMock,
    searchRegulations: searchRegulationsMock,
  };
});

import {
  discoverVersionPair,
  formatVersionShortCode,
  isLegalAmendmentRelationship,
  parseAmendmentTarget,
  parseFrbrParts,
} from "../version-pairing";

describe("parseAmendmentTarget", () => {
  it("parses first amendment title to base UU", () => {
    expect(
      parseAmendmentTarget(
        "Undang-Undang Nomor 19 Tahun 2016 tentang Perubahan Atas Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
      ),
    ).toEqual({
      parentType: "uu",
      parentNumber: "11",
      parentYear: 2008,
      parentFrbr: "akn/id/act/uu/2008/11",
      amendmentOrder: 1,
    });
  });

  it("parses ordinal amendments (Kedua, Ketiga, ke-4) and Republik Indonesia qualifier", () => {
    expect(
      parseAmendmentTarget(
        "UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 1 TAHUN 2024 TENTANG PERUBAHAN KEDUA ATAS UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 11 TAHUN 2008 TENTANG INFORMASI DAN TRANSAKSI ELEKTRONIK",
      ),
    ).toEqual({
      parentType: "uu",
      parentNumber: "11",
      parentYear: 2008,
      parentFrbr: "akn/id/act/uu/2008/11",
      amendmentOrder: 2,
    });

    expect(
      parseAmendmentTarget(
        "Peraturan Pemerintah Nomor 9 Tahun 2023 tentang Perubahan Ketiga Atas Peraturan Pemerintah Nomor 24 Tahun 2018",
      ),
    ).toEqual({
      parentType: "pp",
      parentNumber: "24",
      parentYear: 2018,
      parentFrbr: "akn/id/act/pp/2018/24",
      amendmentOrder: 3,
    });

    expect(
      parseAmendmentTarget(
        "Peraturan Presiden Nomor 99 Tahun 2024 tentang Perubahan ke-4 atas Peraturan Presiden Nomor 16 Tahun 2018",
      ),
    ).toEqual({
      parentType: "perpres",
      parentNumber: "16",
      parentYear: 2018,
      parentFrbr: "akn/id/act/perpres/2018/16",
      amendmentOrder: 4,
    });
  });

  it("distinguishes Perppu from PP and supports Permen and Perda", () => {
    expect(
      parseAmendmentTarget(
        "Perppu Nomor 2 Tahun 2022 tentang Perubahan atas Peraturan Pemerintah Pengganti Undang-Undang Nomor 1 Tahun 2020",
      ),
    ).toEqual({
      parentType: "perppu",
      parentNumber: "1",
      parentYear: 2020,
      parentFrbr: "akn/id/act/perppu/2020/1",
      amendmentOrder: 1,
    });

    expect(
      parseAmendmentTarget(
        "Peraturan Menteri Keuangan Nomor 50 Tahun 2024 tentang Perubahan Atas Peraturan Menteri Keuangan Republik Indonesia Nomor 12 Tahun 2020",
      ),
    ).toEqual({
      parentType: "permen",
      parentNumber: "12",
      parentYear: 2020,
      parentFrbr: "akn/id/act/permen/2020/12",
      amendmentOrder: 1,
    });

    expect(
      parseAmendmentTarget(
        "Peraturan Daerah Kabupaten Sleman Nomor 4 Tahun 2024 tentang Perubahan Kedua Atas Peraturan Daerah Kabupaten Sleman Nomor 3 Tahun 2021",
      ),
    ).toEqual({
      parentType: "perda",
      parentNumber: "3",
      parentYear: 2021,
      parentFrbr: "akn/id/act/perda/2021/3",
      amendmentOrder: 2,
    });
  });

  it("returns null for standalone base regulation titles", () => {
    expect(
      parseAmendmentTarget(
        "Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi",
      ),
    ).toBeNull();
  });
});

describe("FRBR parsing and short code formatting", () => {
  it("parses and formats version codes consistently", () => {
    expect(parseFrbrParts("/akn/id/act/UU/2016/19")).toEqual({
      frbr: "akn/id/act/uu/2016/19",
      type: "uu",
      year: 2016,
      number: "19",
    });
    expect(formatVersionShortCode("perpres", "12", 2024)).toBe("PERPRES No. 12/2024");
  });
});

describe("discoverVersionPair", () => {
  beforeEach(() => {
    getRegulationMock.mockReset();
    searchRegulationsMock.mockReset();
  });

  it("Case A: pairs 1st amendment UU 19/2016 with base law UU 11/2008", async () => {
    getRegulationMock.mockResolvedValueOnce({
      state: "ready",
      work: {
        title: "Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
        type: "uu",
        number: "11",
        year: 2008,
        status: "amended",
      },
      sourceUrl: "https://peraturan.go.id/files/UU+11+Tahun+2008.pdf",
      sourceCandidates: [],
    });
    searchRegulationsMock.mockResolvedValue({ state: "ready", results: [] });

    const pairing = await discoverVersionPair("akn/id/act/uu/2016/19", {
      title:
        "Undang-Undang Nomor 19 Tahun 2016 tentang Perubahan Atas Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
      type: "uu",
      number: "19",
      year: 2016,
      status: "in-force",
    });

    expect(pairing.status).toBe("paired");
    expect(pairing.beforeFrbr).toBe("akn/id/act/uu/2008/11");
    expect(pairing.afterFrbr).toBe("akn/id/act/uu/2016/19");
    expect(pairing.candidates.map((c) => c.frbr)).toEqual([
      "akn/id/act/uu/2008/11",
      "akn/id/act/uu/2016/19",
    ]);
  });

  it("Case A (multi-version): pairs 2nd amendment UU 1/2024 with predecessor UU 19/2016", async () => {
    getRegulationMock.mockResolvedValueOnce({
      state: "ready",
      work: {
        title: "Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
        type: "uu",
        number: "11",
        year: 2008,
      },
      sourceUrl: null,
      sourceCandidates: [],
    });
    searchRegulationsMock.mockResolvedValue({
      state: "ready",
      results: [
        {
          id: "akn/id/act/uu/2016/19",
          title:
            "Undang-Undang Nomor 19 Tahun 2016 tentang Perubahan Atas Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
          kind: "uu",
          year: 2016,
          status: "amended",
        },
        {
          id: "akn/id/act/uu/2024/1",
          title:
            "Undang-Undang Nomor 1 Tahun 2024 tentang Perubahan Kedua Atas Undang-Undang Nomor 11 Tahun 2008",
          kind: "uu",
          year: 2024,
          status: "in-force",
        },
      ],
    });

    const pairing = await discoverVersionPair("akn/id/act/uu/2024/1", {
      title:
        "Undang-Undang Nomor 1 Tahun 2024 tentang Perubahan Kedua Atas Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
      type: "uu",
      number: "1",
      year: 2024,
    });

    expect(pairing.status).toBe("paired");
    expect(pairing.beforeFrbr).toBe("akn/id/act/uu/2016/19");
    expect(pairing.afterFrbr).toBe("akn/id/act/uu/2024/1");
    expect(pairing.candidates.map((c) => c.frbr)).toEqual([
      "akn/id/act/uu/2008/11",
      "akn/id/act/uu/2016/19",
      "akn/id/act/uu/2024/1",
    ]);
  });

  it("Case B: pairs base regulation UU 11/2008 with latest discovered amendment", async () => {
    searchRegulationsMock.mockResolvedValue({
      state: "ready",
      results: [
        {
          id: "akn/id/act/uu/2016/19",
          title:
            "Undang-Undang Nomor 19 Tahun 2016 tentang Perubahan Atas Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
          kind: "uu",
          year: 2016,
        },
        {
          id: "akn/id/act/uu/2024/1",
          title:
            "Undang-Undang Nomor 1 Tahun 2024 tentang Perubahan Kedua Atas Undang-Undang Nomor 11 Tahun 2008",
          kind: "uu",
          year: 2024,
        },
        {
          id: "akn/id/act/uu/2022/27",
          title: "Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi",
          kind: "uu",
          year: 2022,
        },
      ],
    });

    const pairing = await discoverVersionPair("akn/id/act/uu/2008/11", {
      title: "Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
      type: "uu",
      number: "11",
      year: 2008,
    });

    expect(pairing.status).toBe("paired");
    expect(pairing.beforeFrbr).toBe("akn/id/act/uu/2008/11");
    expect(pairing.afterFrbr).toBe("akn/id/act/uu/2024/1");
    expect(pairing.candidates.map((c) => c.frbr)).toEqual([
      "akn/id/act/uu/2008/11",
      "akn/id/act/uu/2016/19",
      "akn/id/act/uu/2024/1",
    ]);
  });

  it("Case C: falls back cleanly when regulation has no amendments or search is offline", async () => {
    searchRegulationsMock.mockRejectedValue(new Error("network down"));

    const pairing = await discoverVersionPair("akn/id/act/uu/2022/27", {
      title: "Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi",
      type: "uu",
      number: "27",
      year: 2022,
    });

    expect(pairing.status).toBe("unpaired");
    expect(pairing.beforeFrbr).toBeNull();
    expect(pairing.afterFrbr).toBeNull();
    expect(pairing.candidates).toHaveLength(1);
  });

  it("filters out Putusan MK / judicial review and marks incomplete multi-stage chains", async () => {
    getRegulationMock.mockResolvedValueOnce({
      state: "ready",
      work: {
        title: "Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
        type: "uu",
        number: "11",
        year: 2008,
      },
      sourceUrl: null,
      sourceCandidates: [],
    });
    searchRegulationsMock.mockResolvedValue({
      state: "ready",
      results: [
        {
          id: "akn/id/act/putusan/2023/puuxxi",
          title: "Putusan Mahkamah Konstitusi Nomor 78/PUU-XXI/2023 tentang Perubahan atas Undang-Undang Nomor 11 Tahun 2008",
          kind: "putusan",
          year: 2023,
        },
      ],
    });

    const pairing = await discoverVersionPair("akn/id/act/uu/2024/1", {
      title: "Undang-Undang Nomor 1 Tahun 2024 tentang Perubahan Kedua Atas Undang-Undang Nomor 11 Tahun 2008",
      type: "uu",
      number: "1",
      year: 2024,
    });

    expect(pairing.candidates.some((c) => c.frbr.includes("putusan"))).toBe(false);
    expect(pairing.chainStatus).toBe("incomplete");
    expect(pairing.chainWarning).toContain("Perubahan ke-1");
  });

  it("preserves busy vs offline metadata status when getRegulation fails", async () => {
    getRegulationMock.mockResolvedValueOnce({
      state: "offline",
      reason: "rate-limited",
    });

    const pairing = await discoverVersionPair("akn/id/act/uu/2024/1");
    expect(pairing.status).toBe("unpaired");
    expect(pairing.metadataStatus).toBe("busy");
  });

  it("rejects Putusan MK as the primary document in discoverVersionPair", async () => {
    const pairing = await discoverVersionPair("akn/id/act/putusan/2026/puu-xxiv-311", {
      title: "Putusan Mahkamah Konstitusi Nomor 311/PUU-XXIV/2026",
      type: "putusan",
      number: "311",
      year: 2026,
    });

    expect(pairing.status).toBe("unpaired");
    expect(pairing.unsupportedReason).toBe("unsupported_document_type");
    expect(pairing.chainFrbrs).toEqual([]);
  });

  it("propagates searchStatus busy when metadata succeeds (200) but searchRegulations is rate-limited", async () => {
    searchRegulationsMock.mockResolvedValue({
      state: "busy",
      results: [],
    });

    const pairing = await discoverVersionPair("akn/id/act/uu/2008/11", {
      title: "Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
      type: "uu",
      number: "11",
      year: 2008,
    });

    expect(pairing.status).toBe("unpaired");
    expect(pairing.searchStatus).toBe("busy");
    expect(pairing.pairingReason).toContain("rate limit");
  });
});
  it("keeps Nunukan's amendment chain within its jurisdiction", async () => {
    const base = "akn/id/act/perda-kab-nunukan/2024/1";
    const nunukan = "akn/id/act/perda/kab-nunukan/2025/1";
    const barito = "akn/id/act/perda-kab-barito-kuala/2026/3";
    const title = "Peraturan Daerah Nomor 1 Tahun 2024 tentang Pajak Daerah dan Retribusi Daerah";
    const amendment = "Perubahan atas " + title;
    const otherAmendment = "Perubahan Kedua atas " + title;
    searchRegulationsMock.mockResolvedValue({
      state: "ready",
      results: [
        { id: barito, title: otherAmendment, kind: "PERDA", year: 2026 },
        { id: nunukan, title: amendment, kind: "PERDA", year: 2025 },
      ],
    });
    const pairing = await discoverVersionPair(base, { title, type: "perda", year: 2024, number: "1" });
    expect(pairing.chainFrbrs).toEqual([base, nunukan]);
    expect(pairing.afterFrbr).toBe(nunukan);
    expect(isLegalAmendmentRelationship(base, title, nunukan, amendment)).toBe(true);
    expect(isLegalAmendmentRelationship(base, title, barito, otherAmendment)).toBe(false);
  });

describe("intermediate amendment recovery", () => {
  it("recovers an intermediate amendment the search missed from the newest amendment's preamble (UU 15/2019)", async () => {
    readCachedDocumentMock.mockImplementation(async (frbr: string) => frbr === "akn/id/act/uu/2022/13" ? {
      state: "ready",
      document: { nodes: [{ kind: "approval", label: null, lines: [
        { text: "Beberapa ketentuan dalam Undang-Undang Nomor 12 Tahun 2011 sebagaimana telah diubah dengan Undang-" },
        { text: "Undang Nomor 15 Tahun 2019 tentang Perubahan atas Undang-Undang Nomor 12 Tahun 2011, diubah sebagai berikut:" },
      ], children: [] }] },
    } : undefined);
    getRegulationMock.mockImplementation(async (frbr: string) => ({
      state: "ready",
      work: frbr === "akn/id/act/uu/2019/15"
        ? { title: "Undang-Undang Nomor 15 Tahun 2019 tentang Perubahan atas Undang-Undang Nomor 12 Tahun 2011", type: "uu", number: "15", year: 2019 }
        : { title: "Undang-Undang Nomor 12 Tahun 2011 tentang Pembentukan Peraturan Perundang-undangan", type: "uu", number: "12", year: 2011 },
      sourceUrl: null,
      sourceCandidates: [],
    }));
    searchRegulationsMock.mockResolvedValue({
      state: "ready",
      results: [{
        id: "akn/id/act/uu/2022/13",
        title: "Undang-Undang Nomor 13 Tahun 2022 tentang Perubahan Kedua atas Undang-Undang Nomor 12 Tahun 2011",
        kind: "uu",
        year: 2022,
      }],
    });

    const pairing = await discoverVersionPair("akn/id/act/uu/2011/12", {
      title: "Undang-Undang Nomor 12 Tahun 2011 tentang Pembentukan Peraturan Perundang-undangan",
      type: "uu",
      number: "12",
      year: 2011,
    });

    expect(pairing.chainStatus).toBe("complete");
    expect(pairing.chainFrbrs).toEqual(["akn/id/act/uu/2011/12", "akn/id/act/uu/2019/15", "akn/id/act/uu/2022/13"]);
    readCachedDocumentMock.mockReset();
    getRegulationMock.mockReset();
  });
});
