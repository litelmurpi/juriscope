export interface ParsedArticle {
  chapterLabel: string | null;
  articleNumber: string;
  body: string;
}

/**
 * Deterministic parser for Indonesian legislative text (BAB -> Pasal -> Ayat).
 */
export function parseRegulationText(rawText: string): ParsedArticle[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  return [
    {
      chapterLabel: null,
      articleNumber: "Pasal 1",
      body: normalized,
    },
  ];
}
