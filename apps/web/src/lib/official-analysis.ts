import {
  cosineSimilarity,
  extractCitations,
  scanArticleRisks,
  type RiskFlag,
} from "@juriscope/legal-engine";

export type OfficialArticleItem = {
  number: string;
  text: string;
  page: number;
};

export type OfficialArticleRisk = RiskFlag;

export type OfficialArticleConnection = {
  key: string;
  targetNumber: string | null;
  targetLabel: string;
  relationType: "explicit" | "similarity";
  score?: number;
};

export function getOfficialArticleRisks(text: string): OfficialArticleRisk[] {
  return scanArticleRisks("", text).filter((flag) => flag.code === "AMBIGUOUS_PHRASE");
}

export function getOfficialArticleConnections(
  activeNumber: string,
  articles: OfficialArticleItem[],
): OfficialArticleConnection[] {
  const active = articles.find((item) => item.number === activeNumber);
  if (!active) return [];

  const byNumber = new Map(articles.map((item) => [item.number.toUpperCase(), item]));
  const explicitEdges = extractCitations(`Pasal ${active.number}`, active.text);
  const explicitNumbers = new Set<string>();
  const connections: OfficialArticleConnection[] = [];

  for (const edge of explicitEdges) {
    const num = edge.targetArticle.replace(/^Pasal\s+/i, "").trim().toUpperCase();
    explicitNumbers.add(num);
    const target = byNumber.get(num);
    connections.push({
      key: `explicit-${num}`,
      targetNumber: target ? target.number : null,
      targetLabel: target ? `Pasal ${target.number}` : edge.targetArticle,
      relationType: "explicit",
    });
  }

  const corpus = articles.map((item) => item.text);
  const similar = articles
    .filter((item) => item.number !== active.number && !explicitNumbers.has(item.number.toUpperCase()))
    .map((item) => ({
      article: item,
      score: cosineSimilarity(active.text, item.text, corpus),
    }))
    .filter((entry) => entry.score >= 0.12)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  for (const entry of similar) {
    connections.push({
      key: `similarity-${entry.article.number}`,
      targetNumber: entry.article.number,
      targetLabel: `Pasal ${entry.article.number}`,
      relationType: "similarity",
      score: entry.score,
    });
  }

  return connections;
}
