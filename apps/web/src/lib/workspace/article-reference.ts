export const articleRefPattern = /^(\/?akn\/id\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+)#((?:lampiran-[a-z0-9]+(?:-\d+)?-)?pasal-(?:\d{1,4}[a-z]?|[ivxlcdm]{1,12})(?:-\d+)?(?:(?:-angka-\d+)?-pasal-(?:\d{1,4}[a-z]?|[ivxlcdm]{1,12})(?:-\d+)?)?)(?:-ayat-(\d{1,4}[a-z]?))?(?:-huruf-([a-z]))?$/i;

// Local preview catalog article (demo regulations, /pasal/<slug>), e.g. preview/umkm#pasal-7.
// Accepted only by discussion endpoints; resolved strictly against REGULATION_PREVIEW_DOCS.
export const previewArticleRefPattern = /^preview\/([a-z0-9-]{1,40})#(pasal-\d{1,4}[a-z]?)$/i;

export function extractPasalKeyFromAnchor(anchor: string): string | null {
  const clean = anchor
    .trim()
    .toLowerCase()
    .replace(/(?:-(?:ayat|huruf)-.+)$/, "");
  const nested = /(?:^|-)pasal-i-angka-\d+-pasal-([a-z0-9]+)(?:-\d+)?$/i.exec(clean);
  if (nested) return nested[1].toUpperCase();
  const direct = /(?:^|-)pasal-([a-z0-9]+)(?:-\d+)?$/i.exec(clean);
  if (direct) return direct[1].toUpperCase();
  return null;
}

export function findReferencedArticle<T extends { number: string; anchor: string }>(articles: T[], anchor: string) {
  const normalizedAnchor = anchor.toLowerCase();
  const exact = articles.find((article) => article.anchor.toLowerCase() === normalizedAnchor);
  const isGenericOrNested =
    /^pasal-[a-z0-9]+$/.test(normalizedAnchor) ||
    /^pasal-i-angka-\d+-pasal-[a-z0-9]+$/.test(normalizedAnchor);
  if (exact || !isGenericOrNested) return exact;
  const targetKey = extractPasalKeyFromAnchor(normalizedAnchor);
  if (!targetKey) return undefined;
  const matches = articles.filter(
    (article) =>
      article.number.toUpperCase() === targetKey ||
      extractPasalKeyFromAnchor(article.anchor) === targetKey,
  );
  return matches.find((article) => !article.anchor.startsWith("lampiran-")) ?? matches[0];
}
