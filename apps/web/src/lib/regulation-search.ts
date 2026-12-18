import {
  normalizeDisplayDateLabel,
  REGULATION_CHANGES,
  type RegulationChangeStatus,
} from "./regulation-catalog";
import { regulationExamples } from "./regulation-examples";

export type RegulationResult = {
  id?: string;
  href: string;
  title: string;
  kind: string;
  year: number | null;
  description: string;
  kicker?: string;
  status?: RegulationChangeStatus;
  issuer?: string;
  dateLabel?: string;
  updatedAt?: string;
  hasComparison?: boolean;
};

export type RegulationSearch = {
  state: "ready" | "offline" | "busy";
  results: RegulationResult[];
};

export function normalizeRegulationQuery(value: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, 120);
}

export function buildReadHref(href: string): string {
  if (!href.startsWith("/pasal/")) return href;

  const hashIndex = href.indexOf("#");
  const pathAndQuery = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";

  const queryIndex = pathAndQuery.indexOf("?");
  if (queryIndex === -1) {
    return `${pathAndQuery}?mode=baca${hash}`;
  }

  const basePath = pathAndQuery.slice(0, queryIndex);
  const rawQuery = pathAndQuery.slice(queryIndex + 1);
  const params = new URLSearchParams(rawQuery);
  if (params.get("mode") === "baca") {
    return href;
  }

  params.set("mode", "baca");
  return `${basePath}?${params.toString()}${hash}`;
}

export function toUnifiedPasalHref(href: string): string {
  if (!href.startsWith("/regulasi/")) {
    return href;
  }
  const rewritten = `/pasal/${href.slice("/regulasi/".length)}`;
  return buildReadHref(rewritten);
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
  const terms = query.toLocaleLowerCase("id-ID").split(/[\s-]+/).filter(Boolean);
  if (!terms.length) return [];

  const catalogMatches: RegulationResult[] = REGULATION_CHANGES.filter((item) => {
    const haystack = [
      item.kicker,
      item.title,
      item.summary,
      item.issuer,
      item.kindCode,
      ...item.topics,
    ]
      .join(" ")
      .toLocaleLowerCase("id-ID");
    return terms.every((term) => haystack.includes(term));
  }).map((item) => {
    const yearMatch = item.updatedAt.slice(0, 4);
    const parsedYear = Number(yearMatch);
    return {
      id: item.id,
      href: item.href,
      title: item.title,
      kind: item.kindCode.toUpperCase(),
      year: Number.isFinite(parsedYear) ? parsedYear : null,
      description: item.summary,
      kicker: item.kicker,
      status: item.status,
      issuer: item.issuer,
      dateLabel: normalizeDisplayDateLabel(item.dateLabel, item.updatedAt, parsedYear),
      updatedAt: item.updatedAt,
      hasComparison: item.hasComparison,
    };
  });

  const kindFullNames: Record<string, string> = {
    uu: "UNDANG-UNDANG",
    perda: "PERATURAN DAERAH",
    permen: "PERATURAN MENTERI",
    pp: "PERATURAN PEMERINTAH",
    perpres: "PERATURAN PRESIDEN",
  };

  const exampleDates: Record<string, { updatedAt: string; dateLabel: string }> = {
    umkm: { updatedAt: "2025-05-28", dateLabel: "28 Mei 2025" },
    ite: { updatedAt: "2024-01-02", dateLabel: "2 Januari 2024" },
    kerja: { updatedAt: "2025-03-29", dateLabel: "29 Maret 2025" },
  };

  const exampleMatches: RegulationResult[] = findRegulations(query).map(
    ({ key, regulation, article }) => {
      const status: RegulationChangeStatus =
        regulation.status === "Rancangan" ? "Rancangan" : "Diubah";
      const prefix = key.split("-")[0] ?? "";
      const knownDate = exampleDates[prefix];
      return {
        id: `example-${key}`,
        href: "/pasal/" + key,
        title: `${regulation.title} — Pasal ${article.number}`,
        kind: regulation.kind.toUpperCase(),
        year: regulation.year,
        description: article.note,
        kicker: `${kindFullNames[regulation.kind] ?? regulation.kind.toUpperCase()} · PASAL ${article.number} · ${regulation.year}`,
        status,
        issuer: regulation.category === "Daerah" ? "Pemerintah Daerah" : "Pemerintah Republik Indonesia",
        dateLabel: knownDate?.dateLabel ?? `Tahun ${regulation.year}`,
        updatedAt: knownDate?.updatedAt,
        hasComparison: true,
      };
    },
  );

  const seen = new Set<string>();
  const combined: RegulationResult[] = [];
  for (const item of [...catalogMatches, ...exampleMatches]) {
    if (seen.has(item.href)) continue;
    seen.add(item.href);
    combined.push(item);
    if (combined.length >= limit) break;
  }
  return combined;
}
