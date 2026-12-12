import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("../http", () => ({
  workspaceError: (code: string, status: number) => Response.json({ code }, { status }),
}));

const { getRegulationMock, getOfficialDocumentMock } = vi.hoisted(() => ({
  getRegulationMock: vi.fn(),
  getOfficialDocumentMock: vi.fn(),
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

import uu2008Raw from "../../official-document/__fixtures__/uu-2008-11.json";
import uu2016Raw from "../../official-document/__fixtures__/uu-2016-19.json";
import { articleRefPattern } from "../article-reference";
import { resolveArticlePair } from "../article-source";

describe("amendment-item articleRef compatibility", () => {
  beforeEach(() => {
    getRegulationMock.mockReset();
    getOfficialDocumentMock.mockReset();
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
});
