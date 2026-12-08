import { z } from "zod";
import type { RegulationChangeStatus } from "./regulation-catalog";
import { findLocalResults, type RegulationSearch } from "./regulation-search";

const base = "https://pasal.id/api/v1/";
const frbrPath = /^akn\/id\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+$/i;

const workSchema = z.object({
  frbr_uri: z.string(),
  title: z.string().min(1),
  type: z.string().min(1),
  type_name: z.string().nullish(),
  number: z.coerce.string().nullish(),
  year: z.number().int().nullish(),
  status: z.string().nullish(),
  status_uncertain: z.boolean().optional(),
  issuing_body: z.object({ name: z.string() }).nullish(),
  source_url: z.string().nullish(),
});

const searchSchema = z.object({ results: z.array(z.unknown()) });
const resultSchema = z.object({
  work: workSchema,
  best_passage: z.object({ pasal: z.string() }).nullish(),
});

export function regulationPath(value: string) {
  const path = value.replace(/^\//, "");
  return path.length <= 180 && frbrPath.test(path) ? path : null;
}

function httpsLink(value: string | null | undefined) {
  if (!value) return null;
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password) return null;
  return url.href;
}

async function requestPasalId(path: string) {
  const token = process.env.PASAL_ID_TOKEN?.trim();
  if (!token) return { status: 503, body: null };

  try {
    const response = await fetch(new URL(path, base), {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(3500),
      next: { revalidate: 300 },
    });
    const body: unknown = response.ok ? await response.json() : null;
    return { status: response.status, body };
  } catch {
    return { status: 503, body: null };
  }
}

export async function searchRegulations(query: string, limit = 5): Promise<RegulationSearch> {
  if (query.length < 2) return { state: "ready", results: [] };

  const params = new URLSearchParams({ q: query, limit: String(limit) });
  const { status, body } = await requestPasalId("search?" + params);
  const parsed = searchSchema.safeParse(body);

  if (!parsed.success) {
    return {
      state: status === 429 ? "busy" : "offline",
      results: findLocalResults(query, limit),
    };
  }

  const seen = new Set<string>();
  return {
    state: "ready",
    results: parsed.data.results.flatMap((value) => {
      const record = resultSchema.safeParse(value);
      if (!record.success) return [];
      const { work, best_passage } = record.data;
      const path = regulationPath(work.frbr_uri);
      if (!path || seen.has(path)) return [];
      seen.add(path);
      const article = best_passage?.pasal.trim().replace(/\s+/g, "").toLowerCase();
      const anchor = article && /^\d{1,4}[a-z]?$/.test(article) ? "#pasal-" + article : "";
      const kindLabel = (work.type_name ?? work.type).toUpperCase();
      const kickerParts = [
        kindLabel,
        work.number ? `NO. ${work.number}` : null,
        work.year ? String(work.year) : null,
      ].filter(Boolean);
      const mappedStatus: RegulationChangeStatus =
        work.status === "diubah"
          ? "Diubah"
          : work.status === "dicabut"
            ? "Rancangan"
            : "Berlaku";

      return [{
        id: path,
        href: "/regulasi/" + path + anchor,
        title: work.title,
        kind: work.type,
        year: work.year ?? null,
        description: best_passage ? "Cocok dengan Pasal " + best_passage.pasal : work.type_name ?? "",
        kicker: kickerParts.join(" · "),
        status: mappedStatus,
        issuer: work.issuing_body?.name ?? "Pemerintah Republik Indonesia",
        dateLabel: work.year ? `Tahun ${work.year}` : "Arsip Resmi",
        hasComparison: true,
      }];
    }).slice(0, limit),
  };
}

export async function getRegulation(path: string) {
  const { status, body } = await requestPasalId("laws/" + path);
  if (status === 404) return { state: "not-found" as const };

  const parsed = z.object({ work: workSchema }).safeParse(body);
  if (!parsed.success) return { state: "offline" as const };

  const work = parsed.data.work;
  return {
    state: "ready" as const,
    work,
    sourceUrl: httpsLink(work.source_url),
  };
}
