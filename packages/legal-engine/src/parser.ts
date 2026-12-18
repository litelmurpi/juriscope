export interface ParsedArticle {
  chapterLabel: string | null;
  partLabel: string | null;
  articleNumber: string;
  body: string;
  clauses: { ayat: string; letters: string[] }[];
}

export function parseRegulationText(rawText: string): ParsedArticle[] {
  const normalized = rawText.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  const units: ParsedArticle[] = [];
  let chapterLabel: string | null = null;
  let partLabel: string | null = null;
  let articleNumber: string | undefined;
  let body: string[] = [];
  let paragraphNumber = 0;

  function flush() {
    const text = body.join("\n").trim();
    if (articleNumber) {
      const clauses: ParsedArticle["clauses"] = [];
      for (const line of body) {
        const ayat = /^\s*\((\d+[a-z]?)\)(?:\s|$)/i.exec(line);
        if (ayat) clauses.push({ ayat: ayat[1]!, letters: [] });
        const letter = /^\s*\(?([a-z])[.)]\s/i.exec(line);
        if (letter && !ayat) {
          if (!clauses.length) clauses.push({ ayat: "", letters: [] });
          clauses.at(-1)!.letters.push(letter[1]!.toLowerCase());
        }
      }
      units.push({ chapterLabel, partLabel, articleNumber, body: text, clauses });
    } else if (text) {
      for (const paragraph of text.split(/\n[^\S\n]*\n(?:[^\S\n]*\n)*/)) {
        units.push({
          chapterLabel, partLabel, articleNumber: "Paragraf " + ++paragraphNumber,
          body: paragraph.trim(), clauses: [],
        });
      }
    }
    body = [];
    articleNumber = undefined;
  }

  for (const line of normalized.split("\n")) {
    const chapter = /^\s*(BAB\s+(?:[IVXLCDM]+|\d+)[A-Z]?)(?=\s|$)/i.exec(line);
    const part = /^\s*(Bagian\s+[\p{L}\p{N}-]+)(?=\s|$)/iu.exec(line);
    const article = /^\s*Pasal\s+(\d+[a-z]?)(?=\s|[.:]|$)[.:]?[\t ]*(.*)$/i.exec(line);
    if (chapter || part) {
      flush();
      if (chapter) {
        chapterLabel = line.trim();
        partLabel = null;
      } else {
        partLabel = line.trim();
      }
      units.push({
        chapterLabel, partLabel,
        articleNumber: (chapter ?? part)![1]!.replace(/\s+/g, " "),
        body: line.trim(), clauses: [],
      });
    } else if (article) {
      flush();
      articleNumber = "Pasal " + article[1]!.toUpperCase();
      if (article[2]) body.push(article[2]);
    } else {
      body.push(line);
    }
  }
  flush();
  return units;
}
