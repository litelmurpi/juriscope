import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("../http", () => ({
  workspaceError: (code: string, status: number) => Response.json({ code }, { status }),
}));

const { getRegulationMock, getOfficialDocumentMock, discoverVersionPairMock } = vi.hoisted(() => ({
  getRegulationMock: vi.fn(),
  getOfficialDocumentMock: vi.fn(),
  discoverVersionPairMock: vi.fn(),
}));

vi.mock("@/lib/pasal-id", async () => {
  const actual = await vi.importActual<typeof import("../../pasal-id")>("../../pasal-id");
  return {
    ...actual,
    getRegulation: getRegulationMock,
  };
});

vi.mock("@/lib/official-document", async () => {
  const actual =
    await vi.importActual<typeof import("../../official-document")>("../../official-document");
  return {
    ...actual,
    getOfficialDocument: getOfficialDocumentMock,
  };
});

vi.mock("@/lib/official-document/version-pairing", async () => {
  const actual = await vi.importActual<typeof import("../../official-document/version-pairing")>(
    "../../official-document/version-pairing",
  );
  return {
    ...actual,
    discoverVersionPair: discoverVersionPairMock,
  };
});

vi.mock("@/lib/official-document/diff-route-helpers", async () => {
  return vi.importActual<typeof import("../../official-document/diff-route-helpers")>(
    "../../official-document/diff-route-helpers",
  );
});

vi.mock("@/lib/regulation-preview-data", () =>
  vi.importActual<typeof import("../../regulation-preview-data")>("../../regulation-preview-data"),
);

vi.mock("@/lib/official-document/version-diff", async () => {
  return vi.importActual<typeof import("../../official-document/version-diff")>(
    "../../official-document/version-diff",
  );
});

import uu2008Raw from "../../official-document/__fixtures__/uu-2008-11.json";
import uu2016Raw from "../../official-document/__fixtures__/uu-2016-19.json";
import type { OfficialDocument } from "../../official-document/types";
import {
  articleRefPattern,
  extractPasalKeyFromAnchor,
  findReferencedArticle,
} from "../article-reference";
import { resolveArticleDiffContext, resolveArticlePair } from "../article-source";

describe("amendment-item articleRef compatibility", () => {
  beforeEach(() => {
    getRegulationMock.mockReset();
    getOfficialDocumentMock.mockReset();
    discoverVersionPairMock.mockReset();
  });

  it("matches nested amendment anchors in articleRefPattern", () => {
    expect(
      articleRefPattern.test("akn/id/act/uu/2016/19#pasal-i-angka-3-pasal-26"),
    ).toBe(true);
    expect(
      articleRefPattern.test("akn/id/act/uu/2016/19#pasal-i-angka-8-pasal-45a"),
    ).toBe(true);
    expect(
      articleRefPattern.test("akn/id/act/uu/2016/19#pasal-i-angka-8-pasal-45a-ayat-1"),
    ).toBe(true);
  });

  it("resolves two-version cross-FRBR article pair across UU 11/2008 and UU 19/2016", async () => {
    getRegulationMock
      .mockResolvedValueOnce({
        state: "ready",
        work: { title: "UU 19/2016", type: "uu", status: "in-force" },
        sourceUrl: null,
        sourceCandidates: [],
      })
      .mockResolvedValueOnce({
        state: "ready",
        work: { title: "UU 11/2008", type: "uu", status: "amended" },
        sourceUrl: null,
        sourceCandidates: [],
      });

    getOfficialDocumentMock
      .mockResolvedValueOnce({ state: "ready", document: uu2016Raw, outline: [] })
      .mockResolvedValueOnce({ state: "ready", document: uu2008Raw, outline: [] });

    const pair = await resolveArticlePair(
      "akn/id/act/uu/2016/19#pasal-i-angka-3-pasal-26",
      "akn/id/act/uu/2008/11#pasal-26",
    );

    expect(pair).not.toBeInstanceOf(Response);
    if (pair instanceof Response) return;

    expect(pair.sources).toHaveLength(2);
    expect(pair.sources[0]?.side).toBe("before");
    expect(pair.sources[0]?.unitId).toBe("akn/id/act/uu/2008/11#pasal-26");
    expect(pair.sources[1]?.side).toBe("after");
    expect(pair.sources[1]?.unitId).toBe("akn/id/act/uu/2016/19#pasal-i-angka-3-pasal-26");
    expect(pair.after.text).toContain("menghapus Informasi Elektronik");
  });

  it("extracts pasal keys from nested amendment anchors and matches base articles", () => {
    expect(extractPasalKeyFromAnchor("pasal-i-angka-1-pasal-5")).toBe("5");
    expect(extractPasalKeyFromAnchor("pasal-i-angka-5-pasal-16b")).toBe("16B");
    expect(extractPasalKeyFromAnchor("pasal-26")).toBe("26");

    const matched = findReferencedArticle(
      [{ number: "26", anchor: "pasal-26" }],
      "pasal-i-angka-3-pasal-26",
    );
    expect(matched?.anchor).toBe("pasal-26");
  });

  it("rejects added/deleted without opponentFrbr or with identical opponentFrbr", async () => {
    const missingAdded = await resolveArticleDiffContext(
      "akn/id/act/uu/2016/19#pasal-i-angka-3-pasal-26",
      undefined,
      "added",
    );
    expect(missingAdded).toBeInstanceOf(Response);
    expect((missingAdded as Response).status).toBe(400);

    const missingDeleted = await resolveArticleDiffContext(
      "akn/id/act/uu/2008/11#pasal-26",
      undefined,
      "deleted",
    );
    expect(missingDeleted).toBeInstanceOf(Response);
    expect((missingDeleted as Response).status).toBe(400);

    const sameDocDeleted = await resolveArticleDiffContext(
      "akn/id/act/uu/2008/11#pasal-26",
      undefined,
      "deleted",
      "akn/id/act/uu/2008/11",
    );
    expect(sameDocDeleted).toBeInstanceOf(Response);
    expect((sameDocDeleted as Response).status).toBe(400);
  });

  it("rejects added when article exists in opponent effective snapshot (direct or inherited)", async () => {
    const uu2024Doc: OfficialDocument = {
      frbr: "akn/id/act/uu/2024/1",
      sources: [{ url: "https://peraturan.go.id/uu-1-2024.pdf", role: "body", pages: 39 }],
      pageCount: 39,
      extraction: {
        method: "ocr",
        parserVersion: "official-layout-4",
        extractedAt: "2026-01-01T00:00:00Z",
        coverage: 1,
        issues: [],
      },
      nodes: [
        {
          id: "pasal-i",
          kind: "article",
          label: "Pasal I",
          heading: null,
          lines: [{ text: "Pasal I", indent: 0, align: "center", page: 1 }],
          pageStart: 1,
          pageEnd: 10,
          children: [
            {
              id: "pasal-i-angka-1",
              kind: "amendment-item",
              label: "Angka 1",
              heading: null,
              lines: [
                {
                  text: "1. Ketentuan Pasal 26 diubah sehingga berbunyi sebagai berikut:",
                  indent: 0,
                  align: "left",
                  page: 3,
                },
              ],
              pageStart: 3,
              pageEnd: 3,
              children: [
                {
                  id: "pasal-i-angka-1-pasal-26",
                  kind: "article",
                  label: "Pasal 26",
                  heading: null,
                  lines: [
                    { text: "Pasal 26", indent: 0, align: "center", page: 3 },
                    { text: "(1) Setiap orang berhak...", indent: 0, align: "left", page: 3 },
                  ],
                  pageStart: 3,
                  pageEnd: 3,
                  children: [],
                },
              ],
            },
          ],
        },
      ],
    };

    // Case A: UU 1/2024 Pasal 26 claimed added vs UU 11/2008 (where Pasal 26 exists directly)
    getRegulationMock.mockResolvedValueOnce({
      state: "ready",
      work: { title: "UU 11/2008", type: "uu", status: "amended" },
      sourceUrl: null,
    });
    discoverVersionPairMock.mockResolvedValueOnce({
      status: "paired",
      beforeFrbr: "akn/id/act/uu/2008/11",
      afterFrbr: "akn/id/act/uu/2024/1",
      candidates: [],
      chainFrbrs: ["akn/id/act/uu/2008/11", "akn/id/act/uu/2016/19", "akn/id/act/uu/2024/1"],
      chainStatus: "complete",
      chainWarning: null,
      metadataStatus: "ready",
      pairingReason: "test",
      currentWork: null,
    });
    getOfficialDocumentMock.mockResolvedValueOnce({
      state: "ready",
      document: uu2008Raw,
      outline: [],
    });

    const vs2008 = await resolveArticleDiffContext(
      "akn/id/act/uu/2024/1#pasal-i-angka-1-pasal-26",
      undefined,
      "added",
      "akn/id/act/uu/2008/11",
    );
    expect(vs2008).toBeInstanceOf(Response);
    expect((vs2008 as Response).status).toBe(400);

    // Case B: UU 1/2024 Pasal 26 claimed added vs UU 19/2016 (inherited in consolidated snapshot)
    getRegulationMock.mockResolvedValueOnce({
      state: "ready",
      work: { title: "UU 19/2016", type: "uu", status: "amended" },
      sourceUrl: null,
    });
    discoverVersionPairMock.mockResolvedValueOnce({
      status: "paired",
      beforeFrbr: "akn/id/act/uu/2008/11",
      afterFrbr: "akn/id/act/uu/2024/1",
      candidates: [],
      chainFrbrs: ["akn/id/act/uu/2008/11", "akn/id/act/uu/2016/19", "akn/id/act/uu/2024/1"],
      chainStatus: "complete",
      chainWarning: null,
      metadataStatus: "ready",
      pairingReason: "test",
      currentWork: null,
    });
    getOfficialDocumentMock.mockImplementation(async (frbr: string) => {
      if (frbr === "akn/id/act/uu/2008/11") {
        return { state: "ready", document: uu2008Raw, outline: [] };
      }
      if (frbr === "akn/id/act/uu/2016/19") {
        return { state: "ready", document: uu2016Raw, outline: [] };
      }
      return { state: "ready", document: uu2024Doc, outline: [] };
    });

    const vs2016 = await resolveArticleDiffContext(
      "akn/id/act/uu/2024/1#pasal-i-angka-1-pasal-26",
      undefined,
      "added",
      "akn/id/act/uu/2016/19",
    );
    expect(vs2016).toBeInstanceOf(Response);
    expect((vs2016 as Response).status).toBe(400);
  });

  it("rejects deleted when article is still active in opponent effective snapshot, and allows real deletion", async () => {
    const uu2024KeepDoc: OfficialDocument = {
      frbr: "akn/id/act/uu/2024/1",
      sources: [{ url: "https://peraturan.go.id/uu-1-2024.pdf", role: "body", pages: 39 }],
      pageCount: 39,
      extraction: {
        method: "ocr",
        parserVersion: "official-layout-4",
        extractedAt: "2026-01-01T00:00:00Z",
        coverage: 1,
        issues: [],
      },
      nodes: [
        {
          id: "pasal-i",
          kind: "article",
          label: "Pasal I",
          heading: null,
          lines: [{ text: "Pasal I", indent: 0, align: "center", page: 1 }],
          pageStart: 1,
          pageEnd: 10,
          children: [
            {
              id: "pasal-i-angka-1",
              kind: "amendment-item",
              label: "Angka 1",
              heading: null,
              lines: [
                {
                  text: "1. Ketentuan Pasal 26 diubah sehingga berbunyi sebagai berikut:",
                  indent: 0,
                  align: "left",
                  page: 3,
                },
              ],
              pageStart: 3,
              pageEnd: 3,
              children: [
                {
                  id: "pasal-i-angka-1-pasal-26",
                  kind: "article",
                  label: "Pasal 26",
                  heading: null,
                  lines: [
                    { text: "Pasal 26", indent: 0, align: "center", page: 3 },
                    { text: "(1) Perubahan Pasal 26...", indent: 0, align: "left", page: 3 },
                  ],
                  pageStart: 3,
                  pageEnd: 3,
                  children: [],
                },
              ],
            },
          ],
        },
      ],
    };

    getRegulationMock.mockResolvedValueOnce({
      state: "ready",
      work: { title: "UU 1/2024", type: "uu", status: "in-force" },
      sourceUrl: null,
    });
    discoverVersionPairMock.mockResolvedValueOnce({
      status: "paired",
      beforeFrbr: "akn/id/act/uu/2008/11",
      afterFrbr: "akn/id/act/uu/2024/1",
      candidates: [],
      chainFrbrs: ["akn/id/act/uu/2008/11", "akn/id/act/uu/2016/19", "akn/id/act/uu/2024/1"],
      chainStatus: "complete",
      chainWarning: null,
      metadataStatus: "ready",
      pairingReason: "test",
      currentWork: null,
    });
    getOfficialDocumentMock.mockImplementation(async (frbr: string) => {
      if (frbr === "akn/id/act/uu/2008/11") {
        return { state: "ready", document: uu2008Raw, outline: [] };
      }
      if (frbr === "akn/id/act/uu/2016/19") {
        return { state: "ready", document: uu2016Raw, outline: [] };
      }
      return { state: "ready", document: uu2024KeepDoc, outline: [] };
    });

    const invalidDeleted = await resolveArticleDiffContext(
      "akn/id/act/uu/2008/11#pasal-26",
      undefined,
      "deleted",
      "akn/id/act/uu/2024/1",
    );
    expect(invalidDeleted).toBeInstanceOf(Response);
    expect((invalidDeleted as Response).status).toBe(400);

    // Valid deletion: opponent explicitly deletes Pasal 26
    const uu2024DeleteDoc: OfficialDocument = {
      ...uu2024KeepDoc,
      nodes: [
        {
          ...uu2024KeepDoc.nodes[0]!,
          children: [
            {
              id: "pasal-i-angka-8",
              kind: "amendment-item",
              label: "Angka 8",
              heading: null,
              lines: [{ text: "8. Pasal 26 dihapus.", indent: 0, align: "left", page: 11 }],
              pageStart: 11,
              pageEnd: 11,
              children: [],
            },
          ],
        },
      ],
    };

    getRegulationMock
      .mockResolvedValueOnce({
        state: "ready",
        work: { title: "UU 1/2024", type: "uu", status: "in-force" },
        sourceUrl: null,
      })
      .mockResolvedValueOnce({
        state: "ready",
        work: { title: "UU 11/2008", type: "uu", status: "amended" },
        sourceUrl: null,
      });
    discoverVersionPairMock.mockResolvedValueOnce({
      status: "paired",
      beforeFrbr: "akn/id/act/uu/2008/11",
      afterFrbr: "akn/id/act/uu/2024/1",
      candidates: [],
      chainFrbrs: ["akn/id/act/uu/2008/11", "akn/id/act/uu/2016/19", "akn/id/act/uu/2024/1"],
      chainStatus: "complete",
      chainWarning: null,
      metadataStatus: "ready",
      pairingReason: "test",
      currentWork: null,
    });
    getOfficialDocumentMock.mockImplementation(async (frbr: string) => {
      if (frbr === "akn/id/act/uu/2008/11") {
        return { state: "ready", document: uu2008Raw, outline: [] };
      }
      if (frbr === "akn/id/act/uu/2016/19") {
        return { state: "ready", document: uu2016Raw, outline: [] };
      }
      return { state: "ready", document: uu2024DeleteDoc, outline: [] };
    });

    const validDeleted = await resolveArticleDiffContext(
      "akn/id/act/uu/2008/11#pasal-26",
      undefined,
      "deleted",
      "akn/id/act/uu/2024/1",
    );
    expect(validDeleted).not.toBeInstanceOf(Response);
    if (validDeleted instanceof Response) return;
    expect(validDeleted.after).toBeNull();
    expect(validDeleted.before?.regulationRef).toBe("akn/id/act/uu/2008/11");
  });
});
