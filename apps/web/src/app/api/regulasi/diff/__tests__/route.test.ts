import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getRegulationMock, getOfficialDocumentMock, discoverVersionPairMock, readCachedDiffMock, writeCachedDiffMock } = vi.hoisted(() => ({
  getRegulationMock: vi.fn(),
  getOfficialDocumentMock: vi.fn(),
  discoverVersionPairMock: vi.fn(),
  readCachedDiffMock: vi.fn<typeof import("../../../../../lib/official-document/cache").readCachedDiff>(),
  writeCachedDiffMock: vi.fn(async () => false),
}));

vi.mock("@/lib/pasal-id", async () => {
  const actual = await vi.importActual<typeof import("../../../../../lib/pasal-id")>(
    "../../../../../lib/pasal-id",
  );
  return {
    ...actual,
    getRegulation: getRegulationMock,
  };
});

vi.mock("@/lib/official-document", async () => {
  const actual = await vi.importActual<typeof import("../../../../../lib/official-document")>(
    "../../../../../lib/official-document",
  );
  return {
    ...actual,
    getOfficialDocument: getOfficialDocumentMock,
  };
});

vi.mock("@/lib/official-document/cache", async () => {
  const actual = await vi.importActual<typeof import("../../../../../lib/official-document/cache")>(
    "../../../../../lib/official-document/cache",
  );
  return { ...actual, readCachedDiff: readCachedDiffMock.mockImplementation(actual.readCachedDiff), writeCachedDiff: writeCachedDiffMock };
});

vi.mock("@/lib/official-document/initial-document", async () => {
  return vi.importActual<typeof import("../../../../../lib/official-document/initial-document")>(
    "../../../../../lib/official-document/initial-document",
  );
});

vi.mock("@/lib/official-document/diff-route-helpers", async () => {
  return vi.importActual<typeof import("../../../../../lib/official-document/diff-route-helpers")>(
    "../../../../../lib/official-document/diff-route-helpers",
  );
});

vi.mock("@/lib/official-document/source", async () => {
  return vi.importActual<typeof import("../../../../../lib/official-document/source")>(
    "../../../../../lib/official-document/source",
  );
});

vi.mock("@/lib/official-document/version-diff", async () => {
  return vi.importActual<typeof import("../../../../../lib/official-document/version-diff")>(
    "../../../../../lib/official-document/version-diff",
  );
});

vi.mock("@/lib/official-document/version-pairing", async () => {
  const actual = await vi.importActual<
    typeof import("../../../../../lib/official-document/version-pairing")
  >("../../../../../lib/official-document/version-pairing");
  return {
    ...actual,
    discoverVersionPair: discoverVersionPairMock,
  };
});

import uu2008Raw from "../../../../../lib/official-document/__fixtures__/uu-2008-11.json";
import uu2016Raw from "../../../../../lib/official-document/__fixtures__/uu-2016-19.json";
import { resetOfficialCachesForTest } from "../../../../../lib/official-document/cache";
import { parserVersion } from "../../../../../lib/official-document/extract";
import { GET } from "../route";

describe("GET /api/regulasi/diff", () => {
  beforeEach(() => {
    getRegulationMock.mockReset();
    getOfficialDocumentMock.mockReset();
    discoverVersionPairMock.mockReset();
    readCachedDiffMock.mockClear();
    writeCachedDiffMock.mockClear();
    resetOfficialCachesForTest();
  });

  const manualPair = async (beforeTitle: string, afterTitle: string) => {
    const work = (title: string, number: string, year: number) => ({
      title, type: "uu", number, year, status: "in-force",
    });
    getRegulationMock
      .mockResolvedValueOnce({ state: "ready", work: work(beforeTitle, "11", 2008), sourceUrl: "https://peraturan.go.id/files/a.pdf", sourceCandidates: [] })
      .mockResolvedValueOnce({ state: "ready", work: work(afterTitle, "19", 2016), sourceUrl: "https://peraturan.go.id/files/b.pdf", sourceCandidates: [] });
    const current = (raw: typeof uu2008Raw) => ({
      ...raw, extraction: { ...raw.extraction, parserVersion },
    });
    getOfficialDocumentMock
      .mockResolvedValueOnce({ state: "ready", document: current(uu2008Raw), outline: [] })
      .mockResolvedValueOnce({ state: "ready", document: current(uu2016Raw as typeof uu2008Raw), outline: [] });
    const res = await GET(new Request(
      "http://localhost/api/regulasi/diff?before=akn/id/act/uu/2008/11&after=akn/id/act/uu/2016/19",
    ));
    expect(res.status).toBe(200);
    return (await res.json()) as { state: string; freeComparison?: boolean };
  };

  it("labels a free comparison and skips the shared diff cache", async () => {
    const body = await manualPair("Undang-Undang tentang Informasi dan Transaksi Elektronik", "Undang-Undang tentang Keimigrasian");
    expect(body.state).toBe("ready");
    expect(body.freeComparison).toBe(true);
    expect(readCachedDiffMock).not.toHaveBeenCalled();
    expect(writeCachedDiffMock).not.toHaveBeenCalled();
  });

  it("keeps persisting a manual pair that is an amendment of the other regulation", async () => {
    const body = await manualPair(
      "Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
      "Undang-Undang Nomor 19 Tahun 2016 tentang Perubahan atas Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik",
    );
    expect(body.state).toBe("ready");
    expect(body.freeComparison).toBeUndefined();
    expect(readCachedDiffMock).toHaveBeenCalledTimes(1);
    expect(writeCachedDiffMock).toHaveBeenCalledTimes(1);
  });

  it("returns 400 when parameters are missing, mixed, identical, or non-allowlisted PDF", async () => {
    const missing = await GET(new Request("http://localhost/api/regulasi/diff"));
    expect(missing.status).toBe(400);

    const mixed = await GET(
      new Request(
        "http://localhost/api/regulasi/diff?discover=akn/id/act/uu/2016/19&before=akn/id/act/uu/2008/11&after=akn/id/act/uu/2016/19",
      ),
    );
    expect(mixed.status).toBe(400);

    const identical = await GET(
      new Request(
        "http://localhost/api/regulasi/diff?before=akn/id/act/uu/2008/11&after=akn/id/act/uu/2008/11",
      ),
    );
    expect(identical.status).toBe(400);

    const badPdf = await GET(
      new Request(
        "http://localhost/api/regulasi/diff?before=akn/id/act/uu/2008/11&after=akn/id/act/uu/2016/19&afterPdf=https://evil.example/doc.pdf",
      ),
    );
    expect(badPdf.status).toBe(400);
  });

  it("returns 404 when discover target does not exist in Pasal.id", async () => {
    getRegulationMock.mockResolvedValueOnce({ state: "not-found" });
    const res = await GET(
      new Request("http://localhost/api/regulasi/diff?discover=akn/id/act/uu/2099/999"),
    );
    expect(res.status).toBe(404);
  });

  it("returns state=unpaired when auto-discovery finds no amendment pair", async () => {
    getRegulationMock.mockResolvedValueOnce({
      state: "ready",
      work: {
        title: "Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi",
        type: "uu",
        number: "27",
        year: 2022,
        status: "in-force",
      },
      sourceUrl: "https://peraturan.go.id/files/uu-27-2022.pdf",
      sourceCandidates: [],
    });
    discoverVersionPairMock.mockResolvedValueOnce({
      status: "unpaired",
      beforeFrbr: null,
      afterFrbr: null,
      candidates: [],
      pairingReason: "Belum ditemukan pasangan otomatis.",
      currentWork: {
        frbr: "akn/id/act/uu/2022/27",
        title: "Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi",
        shortCode: "UU No. 27/2022",
        type: "uu",
        number: "27",
        year: 2022,
        status: "in-force",
      },
    });

    const res = await GET(
      new Request("http://localhost/api/regulasi/diff?discover=akn/id/act/uu/2022/27"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { state: string; reason: string };
    expect(body.state).toBe("unpaired");
    expect(body.reason).toBe("no_amendment_found");
  });

  it("returns state=unavailable with failedSide metadata when one PDF cannot be extracted", async () => {
    getRegulationMock
      .mockResolvedValueOnce({
        state: "ready",
        work: { title: "UU 11/2008", type: "uu", number: "11", year: 2008 },
        sourceUrl: "https://peraturan.go.id/files/uu-11-2008.pdf",
        sourceCandidates: [],
      })
      .mockResolvedValueOnce({
        state: "ready",
        work: { title: "UU 19/2016", type: "uu", number: "19", year: 2016 },
        sourceUrl: "https://peraturan.go.id/id/uu-no-19-tahun-2016",
        sourceCandidates: [],
      });

    getOfficialDocumentMock
      .mockResolvedValueOnce({ state: "ready", document: uu2008Raw, outline: [] })
      .mockResolvedValueOnce({
        state: "failed",
        reason: "scanned-needs-ocr",
        sourceUrl: "https://peraturan.go.id/files/uu-19-2016.pdf",
      });

    const res = await GET(
      new Request(
        "http://localhost/api/regulasi/diff?before=akn/id/act/uu/2008/11&after=akn/id/act/uu/2016/19",
      ),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      state: string;
      failedSide: string;
      reason: string;
      afterSourceUrl: string;
      message: string;
    };
    expect(body.state).toBe("unavailable");
    expect(body.failedSide).toBe("after");
    expect(body.reason).toBe("scanned-needs-ocr");
    expect(body.afterSourceUrl).toBe("https://peraturan.go.id/files/uu-19-2016.pdf");
    expect(body.message).toContain("Teks pindaian belum tersedia");
  });

  it("returns state=ready full official diff on auto-discovery success", async () => {
    getRegulationMock
      .mockResolvedValueOnce({
        state: "ready",
        work: {
          title: "UU 19/2016 tentang Perubahan Atas UU 11/2008",
          type: "uu",
          number: "19",
          year: 2016,
          status: "in-force",
        },
        sourceUrl: "https://peraturan.go.id/files/UU+19+Tahun+2016.pdf",
        sourceCandidates: [],
      })
      .mockResolvedValueOnce({
        state: "ready",
        work: {
          title: "UU 11/2008 tentang ITE",
          type: "uu",
          number: "11",
          year: 2008,
          status: "amended",
        },
        sourceUrl: "https://peraturan.go.id/files/UU+11+Tahun+2008.pdf",
        sourceCandidates: [],
      });

    discoverVersionPairMock.mockResolvedValueOnce({
      status: "paired",
      beforeFrbr: "akn/id/act/uu/2008/11",
      afterFrbr: "akn/id/act/uu/2016/19",
      candidates: [
        {
          frbr: "akn/id/act/uu/2008/11",
          title: "UU 11/2008 tentang ITE",
          type: "uu",
          number: "11",
          year: 2008,
          amendmentOrder: 0,
          shortCode: "UU No. 11/2008",
        },
        {
          frbr: "akn/id/act/uu/2016/19",
          title: "UU 19/2016 tentang Perubahan Atas UU 11/2008",
          type: "uu",
          number: "19",
          year: 2016,
          amendmentOrder: 1,
          shortCode: "UU No. 19/2016",
        },
      ],
      pairingReason: "Dipasangkan otomatis dengan peraturan induk (UU No. 11/2008).",
      currentWork: null,
    });

    getOfficialDocumentMock
      .mockResolvedValueOnce({ state: "ready", document: uu2008Raw, outline: [] })
      .mockResolvedValueOnce({ state: "ready", document: uu2016Raw, outline: [] });

    const res = await GET(
      new Request("http://localhost/api/regulasi/diff?discover=akn/id/act/uu/2016/19"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      state: string;
      mode: string;
      comparisonMode: string;
      summary: { modifiedCount: number; addedCount: number; deletedCount: number };
      units: Array<{ articleNumber: string }>;
    };
    expect(body.state).toBe("ready");
    expect(body.mode).toBe("auto");
    expect(body.comparisonMode).toBe("amendment");
    expect(body.summary).toMatchObject({ modifiedCount: 6, addedCount: 2, deletedCount: 0 });
    expect(body.units.some((u) => u.articleNumber === "26")).toBe(true);
  });

  it("returns 404 on manual before/after when a regulation is not-found without calling getOfficialDocument", async () => {
    getRegulationMock
      .mockResolvedValueOnce({ state: "not-found" })
      .mockResolvedValueOnce({ state: "ready", work: { title: "UU 19/2016", type: "uu" }, sourceUrl: null, sourceCandidates: [] });

    const res = await GET(
      new Request("http://localhost/api/regulasi/diff?before=akn/id/act/uu/2099/1&after=akn/id/act/uu/2016/19"),
    );
    expect(res.status).toBe(404);
    expect(getOfficialDocumentMock).not.toHaveBeenCalled();
  });

  it("rejects beforePdf/afterPdf override that does not belong to target FRBR candidates", async () => {
    getRegulationMock
      .mockResolvedValueOnce({
        state: "ready",
        work: { title: "UU 11/2008", type: "uu", number: "11", year: 2008 },
        sourceUrl: "https://peraturan.go.id/files/uu-11-2008.pdf",
        sourceCandidates: ["https://peraturan.go.id/files/uu-11-2008.pdf"],
      })
      .mockResolvedValueOnce({
        state: "ready",
        work: { title: "UU 19/2016", type: "uu", number: "19", year: 2016 },
        sourceUrl: "https://peraturan.go.id/files/uu-19-2016.pdf",
        sourceCandidates: ["https://peraturan.go.id/files/uu-19-2016.pdf"],
      });

    const res = await GET(
      new Request(
        "http://localhost/api/regulasi/diff?before=akn/id/act/uu/2008/11&after=akn/id/act/uu/2016/19&afterPdf=https://peraturan.go.id/files/unrelated.pdf",
      ),
    );
    expect(res.status).toBe(400);
    expect(getOfficialDocumentMock).not.toHaveBeenCalled();
  });

  it("propagates metadata_busy when Pasal.id metadata lookup is rate-limited", async () => {
    getRegulationMock.mockResolvedValueOnce({
      state: "offline",
      reason: "rate-limited",
    });
    discoverVersionPairMock.mockResolvedValueOnce({
      status: "unpaired",
      beforeFrbr: null,
      afterFrbr: null,
      candidates: [],
      chainFrbrs: ["akn/id/act/uu/2016/19"],
      chainStatus: "single",
      chainWarning: null,
      metadataStatus: "busy",
      pairingReason: "Layanan metadata peraturan resmi sedang sibuk (rate limit).",
      currentWork: null,
    });

    const res = await GET(
      new Request("http://localhost/api/regulasi/diff?discover=akn/id/act/uu/2016/19"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { state: string; reason: string };
    expect(body.state).toBe("unpaired");
    expect(body.reason).toBe("metadata_busy");
  });

  it.each([true, false])("only caches a repeat diff when it uses current extractions (%s)", async (current) => {
    getRegulationMock.mockImplementation(async (frbr: string) => ({
      state: "ready",
      work: frbr.endsWith("2016/19")
        ? { title: "Undang-Undang Nomor 19 Tahun 2016 tentang Perubahan atas Undang-Undang Nomor 11 Tahun 2008", type: "uu", number: "19", year: 2016 }
        : { title: "UU 11/2008", type: "uu", number: "11", year: 2008 },
      sourceUrl: "https://peraturan.go.id/files/uu-11-2008.pdf",
      sourceCandidates: [],
    }));

    const prepare = (document: typeof uu2008Raw | typeof uu2016Raw) => ({
      state: "ready",
      document: {
        ...document,
        extraction: { ...document.extraction, parserVersion: current ? parserVersion : "official-layout-4" },
      },
      outline: [],
    });
    getOfficialDocumentMock
      .mockResolvedValueOnce(prepare(uu2008Raw))
      .mockResolvedValueOnce(prepare(uu2016Raw))
      .mockResolvedValueOnce(prepare(uu2008Raw))
      .mockResolvedValueOnce(prepare(uu2016Raw));

    const req1 = new Request(
      "http://localhost/api/regulasi/diff?before=akn/id/act/uu/2008/11&after=akn/id/act/uu/2016/19",
    );
    const res1 = await GET(req1);
    expect(res1.status).toBe(200);
    expect(res1.headers.get("Cache-Control")?.includes("s-maxage=3600") ?? false).toBe(current);
    expect(getOfficialDocumentMock).toHaveBeenCalledTimes(2);

    getOfficialDocumentMock.mockClear();

    const req2 = new Request(
      "http://localhost/api/regulasi/diff?before=akn/id/act/uu/2008/11&after=akn/id/act/uu/2016/19",
    );
    const res2 = await GET(req2);
    expect(res2.status).toBe(200);
    expect(res2.headers.get("Cache-Control")?.includes("s-maxage=3600") ?? false).toBe(current);
    expect(getOfficialDocumentMock).toHaveBeenCalledTimes(current ? 0 : 2);
  });
});
