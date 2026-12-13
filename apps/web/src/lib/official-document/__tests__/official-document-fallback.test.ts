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

  it("stops without trying fallback when the first candidate returns scanned-needs-ocr", async () => {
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
    });

    const result = await getOfficialDocument("akn/id/act/uu/2026/2");
    expect(result).toEqual({
      state: "failed",
      reason: "scanned-needs-ocr",
      sourceUrl: primaryUrl,
    });
    expect(extractOfficialDocumentMock).toHaveBeenCalledTimes(1);
  });
});
