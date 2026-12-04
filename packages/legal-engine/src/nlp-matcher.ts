/**
 * Computes cosine similarity between two Indonesian text strings using term frequency.
 */
export function cosineSimilarity(textA: string, textB: string): number {
  const tokenize = (t: string) => t.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const tokensA = tokenize(textA);
  const tokensB = tokenize(textB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const freqA = new Map<string, number>();
  const freqB = new Map<string, number>();
  for (const w of tokensA) freqA.set(w, (freqA.get(w) ?? 0) + 1);
  for (const w of tokensB) freqB.set(w, (freqB.get(w) ?? 0) + 1);

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [w, a] of freqA) {
    normA += a * a;
    dot += a * (freqB.get(w) ?? 0);
  }
  for (const [, b] of freqB) normB += b * b;

  return normA === 0 || normB === 0 ? 0 : dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
