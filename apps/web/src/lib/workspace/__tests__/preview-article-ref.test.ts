import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getRegulationMock } = vi.hoisted(() => ({ getRegulationMock: vi.fn() }));
vi.mock("@/lib/pasal-id", async () => {
  const actual = await vi.importActual<typeof import("../../pasal-id")>("../../pasal-id");
  return { ...actual, getRegulation: getRegulationMock };
});
// No path aliases in vitest: stub/forward the "@/" imports article-source pulls in.
vi.mock("../http", () => ({
  workspaceError: (code: string, status: number) => Response.json({ code }, { status }),
}));
vi.mock("@/lib/official-document", () => ({ flattenArticles: vi.fn(), getOfficialDocument: vi.fn() }));
vi.mock("@/lib/official-document/diff-route-helpers", () => ({}));
vi.mock("@/lib/official-document/version-diff", () => ({}));
vi.mock("@/lib/official-document/version-pairing", () => ({}));
vi.mock("@/lib/regulation-preview-data", () =>
  vi.importActual<typeof import("../../regulation-preview-data")>("../../regulation-preview-data"),
);

import { resolveOfficialArticle } from "../article-source";
import { aiPolishRequestSchema, articleRefSchema, commentCreateRequestSchema, commentQuerySchema } from "../contract";

describe("preview discussion refs", () => {
  it("accepts preview refs only on discussion schemas", () => {
    expect(commentQuerySchema.parse({ target: "preview/UMKM#Pasal-7" }).target).toBe("preview/umkm#pasal-7");
    expect(commentCreateRequestSchema.safeParse({ target: "preview/umkm#pasal-7a", stance: "support", body: "Masukan cukup panjang." }).success).toBe(true);
    expect(aiPolishRequestSchema.safeParse({ articleRef: "preview/umkm#pasal-4", draft: "Masukan cukup panjang." }).success).toBe(true);
    // Official-only consumers (chat, OG card, compare) keep rejecting preview refs.
    expect(articleRefSchema.safeParse("preview/umkm#pasal-7").success).toBe(false);
    // Official refs still pass.
    expect(commentQuerySchema.safeParse({ target: "akn/id/act/uu/2014/28#pasal-42" }).success).toBe(true);
  });

  it.each([
    "preview/umkm",
    "preview/umkm#bab-1",
    "preview/../x#pasal-1",
    "preview/umkm#pasal-7-ayat-1",
    "previews/umkm#pasal-7",
    "umkm-7#pasal-7",
  ])("rejects malformed ref %s", (target) => {
    expect(commentQuerySchema.safeParse({ target }).success).toBe(false);
  });

  it("resolves known preview articles without hitting pasal.id", async () => {
    const article = await resolveOfficialArticle("preview/umkm#pasal-7");
    expect(article).not.toBeInstanceOf(Response);
    if (article instanceof Response) return;
    expect(article.ref).toBe("preview/umkm#pasal-7");
    expect(article.label).toBe("Pasal 7");
    expect(article.href).toBe("/pasal/umkm-7?tab=diskusi#pasal-7");
    expect(article.text.length).toBeGreaterThan(0);
    expect(getRegulationMock).not.toHaveBeenCalled();
  });

  it.each(["preview/nope#pasal-7", "preview/umkm#pasal-999"])("returns 404 for unknown %s", async (ref) => {
    const article = await resolveOfficialArticle(ref);
    expect(article).toBeInstanceOf(Response);
    expect((article as Response).status).toBe(404);
    expect(getRegulationMock).not.toHaveBeenCalled();
  });
});
