import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { resolveArticleDiffContextMock, generateGroundedMock } = vi.hoisted(() => ({
  resolveArticleDiffContextMock: vi.fn(),
  generateGroundedMock: vi.fn(),
}));

vi.mock("@/db", () => ({ getDb: () => null }));
vi.mock("@/db/schema", () => ({ aiAnalyses: {} }));
vi.mock("@/lib/regulation-examples", () => ({ regulationExamples: {} }));
vi.mock("@/lib/workspace/article-source", () => ({ resolveArticleDiffContext: resolveArticleDiffContextMock }));
vi.mock("@/lib/workspace/contract", async () => vi.importActual("../contract"));
vi.mock("@/lib/workspace/http", () => ({
  parseJson: async (request: Request) => request.json(),
  workspaceError: (code: string, status: number) => Response.json({ code }, { status }),
  workspaceJson: (body: unknown, status = 200) => Response.json(body, { status }),
}));
vi.mock("@/lib/ai", async () => {
  const actual = await vi.importActual<typeof import("../../ai")>("../../ai");
  return { ...actual, generateGrounded: generateGroundedMock };
});

import { POST } from "../../../app/api/ai/explain/route";

const before = { unitId: "akn/id/act/uu/2008/11#pasal-27", label: "Pasal 27", href: "/regulasi/akn/id/act/uu/2008/11#pasal-27", side: "before" as const,
  text: "(3) Setiap Orang ... memiliki muatan penghinaan dan/atau pencemaran nama baik." };
const after = { unitId: "akn/id/act/uu/2024/1#pasal-i-angka-8-pasal-27", label: "Pasal 27", href: "/regulasi/akn/id/act/uu/2024/1#pasal-i-angka-8-pasal-27", side: "after" as const,
  text: "(1) Setiap Orang ... melanggar kesusilaan." };
const moved = { unitId: "akn/id/act/uu/2024/1#pasal-i-angka-9-pasal-27a", label: "Pasal 27A", href: "/regulasi/akn/id/act/uu/2024/1#pasal-i-angka-9-pasal-27a", side: "after" as const,
  text: "Setiap Orang dengan sengaja menyerang kehormatan atau nama baik orang lain.", context: "Pasal sisipan." };

function explain() {
  return POST(new Request("http://localhost/api/ai/explain", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ articleRef: after.unitId, beforeArticleRef: before.unitId, diffStatus: "modified", persona: "warga" }),
  }));
}

describe("POST /api/ai/explain with relocated articles", () => {
  beforeEach(() => vi.clearAllMocks());

  it("grounds the explanation on inserted articles, tells the model the rule moved, and retries once", async () => {
    resolveArticleDiffContextMock.mockResolvedValue({ before, after, sources: [before, after], related: [moved], opponentMeta: null });
    generateGroundedMock.mockResolvedValue({
      summary: "Muatan pencemaran nama baik dipindahkan ke Pasal 27A.", impact: "Tetap dapat dipidana.", watchOut: [],
      evidence: [{ source: 2, quote: "menyerang kehormatan atau nama baik orang lain" }],
    });
    const body = await (await explain()).json();

    expect(resolveArticleDiffContextMock).toHaveBeenCalledWith(after.unitId, before.unitId, "modified", undefined, { withRelocated: true });
    const [, instruction, sources, , options] = generateGroundedMock.mock.calls[0];
    expect(instruction).toContain("dipindahkan atau dirumuskan ulang");
    expect(sources.map(({ unitId }: { unitId: string }) => unitId)).toEqual([before.unitId, after.unitId, moved.unitId]);
    expect(options).toMatchObject({ maxRetries: 1, timeoutMs: 18_000 });
    expect(body.mode).toBe("ai");
    expect(body.citations[0].unitId).toBe(moved.unitId);
  });

  it("adds no relocation guidance when nothing moved", async () => {
    resolveArticleDiffContextMock.mockResolvedValue({ before, after, sources: [before, after], related: [], opponentMeta: null });
    generateGroundedMock.mockResolvedValue(undefined);
    const body = await (await explain()).json();
    expect(generateGroundedMock.mock.calls[0][1]).not.toContain("dipindahkan");
    expect(body.mode).toBe("fallback");
  });
});
