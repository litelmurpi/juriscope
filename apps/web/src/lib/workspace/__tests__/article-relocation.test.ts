import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../http", () => ({ workspaceError: (code: string, status: number) => Response.json({ code }, { status }) }));
vi.mock("@/lib/pasal-id", () => vi.importActual("../../pasal-id"));
vi.mock("@/lib/official-document", () => vi.importActual("../../official-document"));
vi.mock("@/lib/official-document/version-pairing", () => vi.importActual("../../official-document/version-pairing"));
vi.mock("@/lib/official-document/diff-route-helpers", () => vi.importActual("../../official-document/diff-route-helpers"));
vi.mock("@/lib/regulation-preview-data", () => vi.importActual("../../regulation-preview-data"));
vi.mock("@/lib/official-document/version-diff", () => vi.importActual("../../official-document/version-diff"));

import { relocatedArticleSources } from "../article-source";

const path = "akn/id/act/uu/2024/1";
const articles = [
  { number: "27", anchor: "pasal-i-angka-8-pasal-27", text: "(1) Setiap Orang ... kesusilaan.\n(2) Setiap Orang ... perjudian." },
  { number: "27A", anchor: "pasal-i-angka-9-pasal-27a", text: "Setiap Orang dengan sengaja menyerang kehormatan atau nama baik orang lain." },
  { number: "27B", anchor: "pasal-i-angka-9-pasal-27b", text: "(1) Setiap Orang ... memaksa orang dengan ancaman kekerasan." },
  { number: "28", anchor: "pasal-i-angka-10-pasal-28", text: "(1) Setiap Orang ... berita bohong." },
  {
    number: "45", anchor: "pasal-i-angka-16-pasal-45",
    text: [
      "(1) muatan kesusilaan sebagaimana dimaksud dalam Pasal 27 ayat (1) dipidana paling lama 6 (enam) tahun.",
      "(4) menyerang kehormatan sebagaimana dimaksud dalam Pasal 27A dipidana paling lama 2 (dua) tahun.",
      "(5) Ketentuan sebagaimana dimaksud pada ayat (4) merupakan tindak pidana aduan.",
      "(7) Perbuatan sebagaimana dimaksud pada ayat (4) tidak dipidana dalam hal kepentingan umum.",
      "(8) memaksa sebagaimana dimaksud dalam Pasal 27B ayat (1) dipidana paling lama 6 (enam) tahun.",
      "(11) berita bohong sebagaimana dimaksud dalam Pasal 28 dipidana.",
    ].join("\n"),
  },
];

describe("relocatedArticleSources", () => {
  it("adds the inserted articles and only the penalty ayat that cite them", () => {
    const sources = relocatedArticleSources(articles, "27", path);
    expect(sources.map(({ unitId }) => unitId)).toEqual([
      path + "#pasal-i-angka-9-pasal-27a", path + "#pasal-i-angka-9-pasal-27b", path + "#pasal-i-angka-16-pasal-45",
    ]);
    const penalty = sources[2].text;
    expect(penalty).toContain("(4) menyerang kehormatan");
    expect(penalty).toContain("(5) Ketentuan");
    expect(penalty).toContain("(7) Perbuatan");
    expect(penalty).toContain("(8) memaksa");
    expect(penalty).not.toContain("(1) muatan kesusilaan");
    expect(penalty).not.toContain("(11) berita bohong");
    expect(sources.every(({ side, context }) => side === "after" && context)).toBe(true);
  });

  it("adds nothing when the amendment inserted no sibling article", () => {
    expect(relocatedArticleSources(articles, "28", path)).toEqual([]);
    expect(relocatedArticleSources(articles, "27A", path).map(({ label }) => label)).toEqual(["Pasal 27B", "Pasal 45"]);
  });
});
