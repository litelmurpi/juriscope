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
  const texts: string[] = [];

  for (let idx = 0; idx < articles.length; idx++) {
    const item = articles[idx]!;
    const upper = item.number.toUpperCase();
    if (!byNumber.has(upper)) {
      byNumber.set(upper, item);
      indexByNumber.set(upper, idx);
    }
    texts.push(item.text);
  }

  return {
    articles,
    byNumber,
    indexByNumber,
    tfIdf: createTfIdfIndex(texts),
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

  const active = index.byNumber.get(activeKey) ?? index.articles.find((item) => item.number === activeNumber);
  if (!active) return [];

  const activeIdx = index.indexByNumber.get(active.number.toUpperCase()) ?? index.articles.indexOf(active);
  const explicitEdges = extractCitations(`Pasal ${active.number}`, active.text);
  const explicitIndices = new Set<number>();
  const connections: OfficialArticleConnection[] = [];

  for (const edge of explicitEdges) {
    const num = edge.targetArticle.replace(/^Pasal\s+/i, "").trim().toUpperCase();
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

  if (activeIdx >= 0) {
    const similar = queryTfIdfSimilarity(index.tfIdf, activeIdx, 0.12, 5, explicitIndices);
    for (const entry of similar) {
      const targetArticle = index.articles[entry.index];
      if (!targetArticle || targetArticle.number === active.number) continue;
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
