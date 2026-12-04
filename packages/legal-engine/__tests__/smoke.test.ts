import { describe, expect, it } from "vitest";
import { scanArticleRisks, extractCitations, cosineSimilarity } from "../src";

describe("@juriscope/legal-engine smoke tests", () => {
  it("detects modal shift from wajib to dapat", () => {
    const flags = scanArticleRisks(
      "Penyelenggara wajib memberikan ganti rugi.",
      "Penyelenggara dapat memberikan ganti rugi."
    );
    expect(flags).toHaveLength(1);
    expect(flags[0]?.code).toBe("MODAL_SHIFT");
  });

  it("extracts explicit article citations", () => {
    const edges = extractCitations("Pasal 27", "Sebagaimana dimaksud dalam Pasal 28 dan Pasal 27.");
    expect(edges).toEqual([
      { sourceArticle: "Pasal 27", targetArticle: "Pasal 28", relationType: "explicit" },
    ]);
  });

  it("computes positive cosine similarity for overlapping Indonesian text", () => {
    const score = cosineSimilarity("perlindungan data pribadi warga", "perlindungan data pribadi");
    expect(score).toBeGreaterThan(0.8);
  });
});
