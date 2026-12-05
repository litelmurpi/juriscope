const stopWords = new Set("ada akan atau bagi dalam dan dari dengan di ini itu ke oleh pada sebagai untuk yang".split(" "));

function termFrequency(text: string) {
  const counts = new Map<string, number>();
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (!stopWords.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return counts;
}

function documentFrequency(documents: Map<string, number>[]) {
  const counts = new Map<string, number>();
  for (const document of documents) {
    for (const word of document.keys()) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return counts;
}

function vector(terms: Map<string, number>, frequency: Map<string, number>, size: number) {
  return new Map([...terms].map(([word, count]) => [
    word, count * (1 + Math.log((1 + size) / (1 + (frequency.get(word) ?? 0)))),
  ]));
}

function cosine(a: Map<string, number>, b: Map<string, number>) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [word, weight] of a) {
    dot += weight * (b.get(word) ?? 0);
    normA += weight ** 2;
  }
  for (const weight of b.values()) normB += weight ** 2;
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}

/** A reference corpus supplies IDF weights. Without it, use term frequency. */
export function cosineSimilarity(textA: string, textB: string, corpus: string[] = []) {
  const frequency = documentFrequency(corpus.map(termFrequency));
  return cosine(vector(termFrequency(textA), frequency, corpus.length), vector(termFrequency(textB), frequency, corpus.length));
}

export function clusterByTopic(texts: string[]) {
  const terms = texts.map(termFrequency);
  const frequency = documentFrequency(terms);
  const vectors = terms.map((term) => vector(term, frequency, texts.length));
  const groups: { members: number[]; weights: Map<string, number> }[] = [];

  for (const [index, weights] of vectors.entries()) {
    let closest: typeof groups[number] | undefined;
    let best = 0.45;
    for (const group of groups) {
      const score = cosine(weights, group.weights);
      if (score > best) {
        best = score;
        closest = group;
      }
    }
    if (!closest) {
      groups.push({ members: [index], weights: new Map(weights) });
      continue;
    }
    closest.members.push(index);
    for (const [word, weight] of weights) closest.weights.set(word, (closest.weights.get(word) ?? 0) + weight);
  }

  return groups.map(({ members, weights }) => ({
    members,
    keywords: [...weights].sort(([a, scoreA], [b, scoreB]) => scoreB - scoreA || a.localeCompare(b, "id"))
      .slice(0, 3).map(([word]) => word),
  }));
}
