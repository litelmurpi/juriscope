import { z } from "zod";
import { findLocalResults, splitRegulationTitle, type RegulationSearch } from "./regulation-search";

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

const passageSchema = z.object({
  pasal: z.string(),
  url: z.string().nullish(),
  text: z.string().nullish(),
  snippet: z.string().nullish(),
  excerpt: z.string().nullish(),
  content: z.string().nullish(),
  heading: z.string().nullish(),
  section: z.string().nullish(),
  bab: z.string().nullish(),
  bagian: z.string().nullish(),
});

const searchSchema = z.object({ results: z.array(z.unknown()) });
const resultSchema = z.object({
  work: workSchema,
  best_passage: passageSchema.nullish(),
  matching_pasals: z.array(passageSchema).nullish(),
  snippet: z.string().nullish(),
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
    const request = () => fetch(new URL(path, base), {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 300 },
    });
    let response = await request();
    if (response.status === 429) {
      const header = response.headers.get("retry-after");
      const seconds = header === null ? 0.75 : Number(header);
      const wait = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header ?? "") - Date.now();
      if (Number.isFinite(wait) && wait <= 2500) {
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, Math.max(wait, 500)));
        response = await request().catch(() => response);
      }
    }
    const body: unknown = response.ok ? await response.json() : null;
    return { status: response.status, body };
  } catch (error) {
    return { status: error instanceof Error && error.name === "TimeoutError" ? 504 : 503, body: null };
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
      const { work, best_passage, matching_pasals } = record.data;
      const path = regulationPath(work.frbr_uri);
      if (!path || seen.has(path)) return [];
      seen.add(path);

      const primaryPasal = best_passage?.pasal.trim() || matching_pasals?.[0]?.pasal.trim() || "";
      const article = primaryPasal.replace(/\s+/g, "").toLowerCase();
      const anchor = article && /^\d{1,4}[a-z]?$/.test(article) ? "#pasal-" + article : "";
      const citationFallback = work.number && work.year
        ? `${work.type_name ?? work.type} Nomor ${work.number} Tahun ${work.year}`
        : null;
      const { fullName, subject } = splitRegulationTitle(work.title, citationFallback);

      const pasalNumbers = Array.from(new Set(
        [best_passage?.pasal, ...(matching_pasals ?? []).map((item) => item.pasal)]
          .map((item) => item?.trim())
          .filter((item): item is string => Boolean(item)),
      ));
      const matchedPassage = pasalNumbers.length > 0
        ? "Cocok dengan Pasal " + pasalNumbers.slice(0, 3).join(", ") + (pasalNumbers.length > 3 ? ", …" : "")
        : null;

      const passageHeading = best_passage?.heading?.trim()
        || best_passage?.section?.trim()
        || best_passage?.bab?.trim()
        || best_passage?.bagian?.trim()
        || (primaryPasal ? `Pasal ${primaryPasal}` : null);

      const passageSnippet = best_passage?.snippet?.trim()
        || best_passage?.text?.trim()
        || best_passage?.excerpt?.trim()
        || best_passage?.content?.trim()
        || record.data.snippet?.trim()
        || null;

      const institution = work.issuing_body?.name.trim() || null;
      const documentUrl = httpsLink(work.source_url);
      return [{
        href: "/regulasi/" + path + anchor,
        title: work.title,
        fullName,
        subject,
        kind: work.type,
        number: work.number?.trim() || null,
        year: work.year ?? null,
        status: work.status?.trim() || null,
        statusUncertain: Boolean(work.status_uncertain),
        description: best_passage ? "Cocok dengan Pasal " + best_passage.pasal : work.type_name ?? "",
        matchedPassage,
        passageHeading,
        passageSnippet,
        institution,
        documentUrl,
      }];
    }).slice(0, limit),
  };
}

export async function getRegulation(path: string) {
  const { status, body } = await requestPasalId("laws/" + path);
  if (status === 404) return { state: "not-found" as const };

  const parsed = z.object({ work: workSchema, source_url: z.string().nullish() }).safeParse(body);
  if (!parsed.success) return { state: "offline" as const,
    reason: status === 429 ? "rate-limited" as const : status === 504 ? "timeout" as const : "source-unreachable" as const };

  const work = parsed.data.work;
  return {
    state: "ready" as const,
    work,
    sourceUrl: httpsLink(parsed.data.source_url ?? work.source_url),
  };
}
