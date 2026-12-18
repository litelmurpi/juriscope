import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  getRegulationMock,
  readCachedDocumentMock,
  writeCachedDocumentMock,
  extractOfficialDocumentMock,
} = vi.hoisted(() => ({
  getRegulationMock: vi.fn(),
  readCachedDocumentMock: vi.fn(),
  writeCachedDocumentMock: vi.fn(),
  extractOfficialDocumentMock: vi.fn(),
}));

vi.mock("../../pasal-id", async () => {
  const actual = await vi.importActual<typeof import("../../pasal-id")>("../../pasal-id");
  return {
    ...actual,
    getRegulation: getRegulationMock,
  };
});

vi.mock("../cache", () => ({
  readCachedDocument: readCachedDocumentMock,
  rememberCachedDocument: vi.fn(),
  selectNodes: vi.fn(() => []),
  writeCachedDocument: writeCachedDocumentMock,
}));

vi.mock("../extract", () => ({
  extractOfficialDocument: extractOfficialDocumentMock,
}));

import { getOfficialDocument } from "../index";

describe("getOfficialDocument candidate fallback", () => {
  beforeEach(() => {
    getRegulationMock.mockReset();
    readCachedDocumentMock.mockReset();
    writeCachedDocumentMock.mockReset();
    extractOfficialDocumentMock.mockReset();
    readCachedDocumentMock.mockResolvedValue(null);
    writeCachedDocumentMock.mockResolvedValue(true);
  });

  function cachedDocument(frbr: string, url: string) {
    return {
      state: "ready" as const,
      document: { frbr, sources: [{ url, role: "body" as const, pages: 1 }], pageCount: 1,
        extraction: { method: "text-layer" as const, parserVersion: "test", extractedAt: "2026-12-17T00:00:00Z", coverage: 1, issues: [] }, nodes: [] },
      outline: [],
    };
  }

  it("uses a matching explicit PDF cache without downloading or fetching metadata", async () => {
    const url = "https://peraturan.go.id/files/cache-match.pdf";
    const cached = cachedDocument("akn/id/act/uu/2019/15", url);
    readCachedDocumentMock.mockResolvedValue(cached);
    expect(await getOfficialDocument(cached.document.frbr, url)).toEqual(cached);
    expect(extractOfficialDocumentMock).not.toHaveBeenCalled();
    expect(getRegulationMock).not.toHaveBeenCalled();
  });

  it.each([true, false])("does not reuse a different PDF and persists only metadata-confirmed sources (%s)", async (confirmed) => {
    const frbr = confirmed ? "akn/id/act/uu/2019/16" : "akn/id/act/uu/2019/17";
    const url = "https://peraturan.go.id/files/correct-source.pdf";
    readCachedDocumentMock.mockResolvedValue(cachedDocument(frbr, "https://peraturan.go.id/files/other.pdf"));
    const fresh = cachedDocument(frbr, url);
    extractOfficialDocumentMock.mockResolvedValue(fresh);
    getRegulationMock.mockResolvedValue({ state: "ready", sourceUrl: confirmed ? url : null, sourceCandidates: confirmed ? [url] : [] });
    expect(await getOfficialDocument(frbr, url)).toEqual(fresh);
    expect(extractOfficialDocumentMock).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(writeCachedDocumentMock).toHaveBeenCalledTimes(confirmed ? 1 : 0);
  });

  it("rejects an untrusted explicit URL even if a document is cached", async () => {
    readCachedDocumentMock.mockResolvedValue(cachedDocument("akn/id/act/uu/2019/18", "https://example.com/doc.pdf"));
    const result = await getOfficialDocument("akn/id/act/uu/2019/18", "https://example.com/doc.pdf");
    expect(result.state).toBe("failed");
    expect(readCachedDocumentMock).not.toHaveBeenCalled();
    expect(extractOfficialDocumentMock).not.toHaveBeenCalled();
  });

  it("falls back to the next official candidate when the first candidate fails extraction", async () => {
    const primaryUrl = "https://peraturan.bpk.go.id/Download/1/uu-1-2026.pdf";
    const secondaryUrl = "https://peraturan.go.id/files/uu-1-2026.pdf";

    getRegulationMock.mockResolvedValueOnce({
      state: "ready",
      work: { title: "UU 1/2026", type: "uu" },
      sourceUrl: primaryUrl,
      sourceCandidates: [primaryUrl, secondaryUrl],
    });

    extractOfficialDocumentMock
      .mockResolvedValueOnce({
        state: "failed",
        reason: "source-unreachable",
        sourceUrl: primaryUrl,
      })
      .mockResolvedValueOnce({
        state: "ready",
        document: {
          frbr: "akn/id/act/uu/2026/1",
          sources: [{ url: secondaryUrl, role: "combined", pages: 1 }],
          pageCount: 1,
          extraction: {
            method: "text-layer",
            parserVersion: "official-layout-4",
            extractedAt: "2026-01-01T00:00:00.000Z",
            coverage: 1,
            issues: [],
          },
          nodes: [],
        },
        outline: [],
      });

    const result = await getOfficialDocument("akn/id/act/uu/2026/1");
    expect(result.state).toBe("ready");
    expect(extractOfficialDocumentMock).toHaveBeenCalledTimes(2);
    expect(extractOfficialDocumentMock).toHaveBeenNthCalledWith(
      1,
      "akn/id/act/uu/2026/1",
      primaryUrl,
      undefined,
      expect.any(AbortSignal),
    );
    expect(extractOfficialDocumentMock).toHaveBeenNthCalledWith(
      2,
      "akn/id/act/uu/2026/1",
      secondaryUrl,
      undefined,
      expect.any(AbortSignal),
    );
  });

  it("retains the OCR failure when neither official candidate has readable text", async () => {
    const primaryUrl = "https://peraturan.bpk.go.id/Download/2/uu-2-2026.pdf";
    const secondaryUrl = "https://peraturan.go.id/files/uu-2-2026.pdf";

    getRegulationMock.mockResolvedValueOnce({
      state: "ready",
      work: { title: "UU 2/2026", type: "uu" },
      sourceUrl: primaryUrl,
      sourceCandidates: [primaryUrl, secondaryUrl],
    });

    extractOfficialDocumentMock.mockResolvedValueOnce({
      state: "failed",
      reason: "scanned-needs-ocr",
      sourceUrl: primaryUrl,
    }).mockResolvedValueOnce({ state: "failed", reason: "source-unreachable", sourceUrl: secondaryUrl });

    const result = await getOfficialDocument("akn/id/act/uu/2026/2");
    expect(result).toEqual({
      state: "failed",
      reason: "scanned-needs-ocr",
      sourceUrl: primaryUrl,
    });
    expect(extractOfficialDocumentMock).toHaveBeenCalledTimes(2);
  });

  it("releases extraction slots when a metadata lookup outlives the request", async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const deadline = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => timeout(ms === 85_000 ? 30 : ms));
    getRegulationMock.mockImplementation(() => new Promise(() => {}));
    const requests = [2010, 2011, 2012, 2013].map((year) => getOfficialDocument(`akn/id/act/uu/${year}/987`));
    try {
      await expect(Promise.all(requests)).resolves.toEqual(requests.map(() =>
        ({ state: "failed", reason: "timeout", sourceUrl: null }),
      ));
      expect(getRegulationMock).toHaveBeenCalledTimes(4);
    } finally {
      deadline.mockRestore();
    }

    const source = "https://peraturan.go.id/files/available.pdf";
    const frbr = "akn/id/act/uu/2014/987";
    const ready = cachedDocument(frbr, source);
    getRegulationMock.mockResolvedValue({ state: "ready", sourceUrl: source, sourceCandidates: [source] });
    extractOfficialDocumentMock.mockResolvedValue(ready);
    await expect(getOfficialDocument(frbr)).resolves.toEqual(ready);
  });

  it("serves an offline-only legacy document without attempting request-time extraction", async () => {
    const legacy = { state: "ready", document: { extraction: { parserVersion: "official-layout-4" } } };
    readCachedDocumentMock.mockResolvedValueOnce(undefined).mockResolvedValueOnce(legacy);

    expect(await getOfficialDocument("akn/id/act/pp/2025/28")).toBe(legacy);
    expect(readCachedDocumentMock).toHaveBeenLastCalledWith("akn/id/act/pp/2025/28", "legacy-offline");
    expect(extractOfficialDocumentMock).not.toHaveBeenCalled();
    expect(writeCachedDocumentMock).not.toHaveBeenCalled();
  });

  it("serves the legacy document after extraction fails only for requests without an explicit PDF", async () => {
    const frbr = "akn/id/act/uu/2026/3";
    const url = "https://peraturan.go.id/files/uu-3-2026.pdf";
    const legacy = cachedDocument(frbr, url);
    const failure = { state: "failed", reason: "source-unreachable", sourceUrl: url };
    readCachedDocumentMock.mockImplementation(async (_frbr, strategy) =>
      strategy === "legacy" ? legacy : undefined,
    );
    getRegulationMock.mockResolvedValue({ state: "ready", sourceUrl: url, sourceCandidates: [url] });
    extractOfficialDocumentMock.mockResolvedValue(failure);

    expect(await getOfficialDocument(frbr)).toBe(legacy);
    expect(readCachedDocumentMock.mock.calls).toEqual([[frbr], [frbr, "legacy-offline"], [frbr, "legacy"]]);
    readCachedDocumentMock.mockClear();

    expect(await getOfficialDocument(frbr, url)).toBe(failure);
    expect(readCachedDocumentMock.mock.calls).toEqual([[frbr]]);
    expect(writeCachedDocumentMock).not.toHaveBeenCalled();
  });
});
