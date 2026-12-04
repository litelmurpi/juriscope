export interface CitationEdge {
  sourceArticle: string;
  targetArticle: string;
  relationType: "explicit" | "similarity";
}

/**
 * Extracts explicit internal article references (e.g., "Pasal 27").
 */
export function extractCitations(sourceArticle: string, text: string): CitationEdge[] {
  const matches = text.match(/\bPasal\s+\d+[A-Za-z]?\b/g) ?? [];
  return [...new Set(matches)]
    .filter((target) => target !== sourceArticle)
    .map((targetArticle) => ({
      sourceArticle,
      targetArticle,
      relationType: "explicit" as const,
    }));
}
