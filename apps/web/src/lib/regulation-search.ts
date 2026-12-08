import { regulationExamples } from "./regulation-examples";

export type RegulationStatus = "berlaku" | "diubah" | "dicabut" | "dicabut_sebagian" | "tidak_berlaku" | "uncertain";

export type RegulationResult = {
  href: string;
  title: string;
  fullName?: string | null;
  subject?: string;
  kind: string;
  number?: string | null;
  year: number | null;
  status?: string | null;
  statusUncertain?: boolean;
  description: string;
  matchedPassage?: string | null;
  passageHeading?: string | null;
  passageSnippet?: string | null;
  institution?: string | null;
  documentUrl?: string | null;
};

export type RegulationSearch = {
  state: "ready" | "offline" | "busy";
  results: RegulationResult[];
};

export function splitRegulationTitle(title: string, fallbackCitation: string | null = null) {
  const match = /\s+tentang\s+/i.exec(title);
  if (match && match.index > 0) {
    const fullName = title.slice(0, match.index).trim();
    const subject = title.slice(match.index + match[0].length).trim();
    if (fullName && subject) {
      return { fullName, subject };
    }
  }
  const cleanFallback = fallbackCitation && fallbackCitation !== title ? fallbackCitation : null;
  return { fullName: cleanFallback, subject: title };
}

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
  return findRegulations(query).slice(0, limit).map(({ key, regulation, article }) => {
    const { fullName, subject } = splitRegulationTitle(regulation.title);
    const passage = "Pratinjau perbandingan Pasal " + article.number;
    const heading = `Pasal ${article.number}${article.title ? ` (${article.title})` : ""}`;
    return {
      href: "/pasal/" + key,
      title: regulation.title,
      fullName,
      subject,
      kind: regulation.kind.toUpperCase(),
      number: null,
      year: regulation.year,
      status: regulation.status.toLowerCase(),
      statusUncertain: false,
      description: passage,
      matchedPassage: passage,
      passageHeading: heading,
      passageSnippet: article.after,
      institution: null,
      documentUrl: null,
    };
  });
}
