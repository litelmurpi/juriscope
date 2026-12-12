export const articleRefPattern = /^(\/?akn\/id\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+)#((?:lampiran-[a-z0-9]+(?:-\d+)?-)?pasal-(?:\d{1,4}[a-z]?|[ivxlcdm]{1,12})(?:-\d+)?(?:(?:-angka-\d+)?-pasal-(?:\d{1,4}[a-z]?|[ivxlcdm]{1,12})(?:-\d+)?)?)(?:-ayat-(\d{1,4}[a-z]?))?(?:-huruf-([a-z]))?$/i;

export function findReferencedArticle<T extends { number: string; anchor: string }>(articles: T[], anchor: string) {
  const normalizedAnchor = anchor.toLowerCase();
  const exact = articles.find((article) => article.anchor.toLowerCase() === normalizedAnchor);
  if (exact || !/^pasal-[a-z0-9]+$/.test(normalizedAnchor)) return exact;
  const matches = articles.filter((article) => "pasal-" + article.number.toLowerCase() === normalizedAnchor);
  return matches.find((article) => !article.anchor.startsWith("lampiran-")) ?? matches[0];
}
