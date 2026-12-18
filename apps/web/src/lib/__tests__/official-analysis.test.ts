import { describe, expect, it } from "vitest";
import { createOfficialConnectionsIndex, getOfficialArticleConnections } from "../official-analysis";

describe("official article connections", () => {
  const sharedText = "pajak retribusi daerah pelayanan usaha";
  const firstTarget = { number: "2", text: sharedText, page: 2 };
  const duplicateTarget = { ...firstTarget, page: 12 };

  it("returns one similarity result for the first navigable article with a repeated number", () => {
    const articles = [{ number: "1", text: sharedText, page: 1 }, firstTarget, duplicateTarget];
    const index = createOfficialConnectionsIndex(articles);

    expect(index.byNumber.get("2")).toBe(firstTarget);
    expect(getOfficialArticleConnections("1", articles, index)).toMatchObject([
      { key: "similarity-2", targetNumber: "2", relationType: "similarity" },
    ]);
  });

  it("deduplicates normalized citations and excludes explicit targets from similarity", () => {
    const articles = [
      { number: "1", text: `${sharedText} Pasal 2, Pasal  2, Pasal 9, Pasal  9.`, page: 1 },
      firstTarget,
      duplicateTarget,
      { number: "3", text: sharedText, page: 3 },
    ];

    expect(getOfficialArticleConnections("1", articles)).toMatchObject([
      { key: "explicit-2", targetNumber: "2", relationType: "explicit" },
      { key: "explicit-9", targetNumber: null, relationType: "explicit" },
      { key: "similarity-3", targetNumber: "3", relationType: "similarity" },
    ]);
  });
});
