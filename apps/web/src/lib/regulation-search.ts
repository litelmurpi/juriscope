import { regulationExamples } from "./regulation-examples";

export type RegulationResult = {
  href: string;
  title: string;
  kind: string;
  year: number | null;
  description: string;
};

export type RegulationSearch = {
  state: "ready" | "offline" | "busy";
  results: RegulationResult[];
};

export function normalizeRegulationQuery(value: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, 120);
}

export function findRegulations(query: string) {
  const terms = query.toLocaleLowerCase("id-ID").split(/[\s-]+/).filter(Boolean);
  const articleNumber = query.match(/\bpasal\s+(\d+)\b/i)?.[1];
  const types = { uu: "Undang Undang", perda: "Peraturan Daerah", permen: "Peraturan Menteri" };

  if (!terms.length) return [];

  return Object.entries(regulationExamples).flatMap(([key, regulation]) =>
    regulation.articles.filter((article) => {
      if (articleNumber && article.number !== Number(articleNumber)) return false;
      const type = types[regulation.kind as keyof typeof types];
      const index = [
        regulation.title, regulation.topics, regulation.kind, type, regulation.year,
        "Pasal " + article.number, article.title, article.note,
      ].join(" ").toLocaleLowerCase("id-ID");
      return terms.every((term) => index.includes(term));
    }).map((article) => ({ key: key + "-" + article.number, regulation, article })),
  );
}

export function findLocalResults(query: string, limit: number): RegulationResult[] {
  return findRegulations(query).slice(0, limit).map(({ key, regulation, article }) => ({
    href: "/pasal/" + key,
    title: regulation.title,
    kind: regulation.kind.toUpperCase(),
    year: regulation.year,
    description: "Pratinjau perbandingan Pasal " + article.number,
  }));
}
