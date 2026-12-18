import {
  createTfIdfIndex,
  extractCitations,
  queryTfIdfSimilarity,
  scanArticleRisks,
  type RiskFlag,
  type TfIdfIndex,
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

export interface OfficialConnectionsIndex {
  articles: OfficialArticleItem[];
  byNumber: Map<string, OfficialArticleItem>;
  indexByNumber: Map<string, number>;
  tfIdf: TfIdfIndex;
  cache: Map<string, OfficialArticleConnection[]>;
}

export function createOfficialConnectionsIndex(
  articles: OfficialArticleItem[],
): OfficialConnectionsIndex {
  const byNumber = new Map<string, OfficialArticleItem>();
  const indexByNumber = new Map<string, number>();
  const uniqueArticles: OfficialArticleItem[] = [];

  // Number-based reader links open the first displayed article with that number.
  for (const item of articles) {
    const upper = item.number.toUpperCase();
    if (byNumber.has(upper)) continue;
    byNumber.set(upper, item);
    indexByNumber.set(upper, uniqueArticles.length);
    uniqueArticles.push(item);
  }

  return {
    articles: uniqueArticles,
    byNumber,
    indexByNumber,
    tfIdf: createTfIdfIndex(uniqueArticles.map((article) => article.text)),
    cache: new Map(),
  };
}

export function getOfficialArticleRisks(text: string): OfficialArticleRisk[] {
  return scanArticleRisks("", text).filter((flag) => flag.code === "AMBIGUOUS_PHRASE");
}

export function getOfficialArticleConnections(
  activeNumber: string,
  articles: OfficialArticleItem[],
  prebuiltIndex?: OfficialConnectionsIndex,
): OfficialArticleConnection[] {
  const index = prebuiltIndex ?? createOfficialConnectionsIndex(articles);
  const activeKey = activeNumber.toUpperCase();
  const cached = index.cache.get(activeKey);
  if (cached) return cached;

  const active = index.byNumber.get(activeKey);
  if (!active) return [];

  const activeIdx = index.indexByNumber.get(activeKey);
  const explicitEdges = extractCitations(`Pasal ${active.number}`, active.text);
  const explicitIndices = new Set<number>();
  const explicitNumbers = new Set<string>();
  const connections: OfficialArticleConnection[] = [];

  for (const edge of explicitEdges) {
    const num = edge.targetArticle.replace(/^Pasal\s+/i, "").trim().toUpperCase();
    if (num === activeKey || explicitNumbers.has(num)) continue;
    explicitNumbers.add(num);
    const targetIdx = index.indexByNumber.get(num);
    if (targetIdx !== undefined) explicitIndices.add(targetIdx);
    const target = index.byNumber.get(num);
    connections.push({
      key: `explicit-${num}`,
      targetNumber: target ? target.number : null,
      targetLabel: target ? `Pasal ${target.number}` : edge.targetArticle,
      relationType: "explicit",
    });
  }

  if (activeIdx !== undefined) {
    const similar = queryTfIdfSimilarity(index.tfIdf, activeIdx, 0.12, 5, explicitIndices);
    for (const entry of similar) {
      const targetArticle = index.articles[entry.index];
      if (!targetArticle) continue;
      connections.push({
        key: `similarity-${targetArticle.number}`,
        targetNumber: targetArticle.number,
        targetLabel: `Pasal ${targetArticle.number}`,
        relationType: "similarity",
        score: entry.score,
      });
    }
  }

  index.cache.set(activeKey, connections);
  return connections;
}
