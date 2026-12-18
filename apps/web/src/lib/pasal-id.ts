import * as React from "react";
import { z } from "zod";
import {
  readCachedMetadata,
  writeCachedMetadata,
} from "./official-document/cache";
import { officialSourceUrl } from "./official-document/source";
import {
  findCatalogDateByHref,
  formatIsoToFullIndonesianDate,
  type RegulationChangeStatus,
} from "./regulation-catalog";
import { findLocalResults, meaningfulSearchQuery, tidyRegulationTitle, type RegulationSearch } from "./regulation-search";

const requestCache =
  typeof React.cache === "function"
    ? React.cache
    : <T extends (...args: never[]) => unknown>(fn: T) => fn;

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
  date: z.string().nullish(),
  enacted_date: z.string().nullish(),
  enactment_date: z.string().nullish(),
  promulgation_date: z.string().nullish(),
  promulgated_date: z.string().nullish(),
  effective_date: z.string().nullish(),
  published_at: z.string().nullish(),
  updated_at: z.string().nullish(),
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

async function requestPasalId(
  path: string,
  options: { timeoutMs?: number; retryOn429?: boolean } = {},
) {
  const { timeoutMs = 8000, retryOn429 = true } = options;
  const token = process.env.PASAL_ID_TOKEN?.trim();
  if (!token) return { status: 503, body: null };

  try {
    const request = () => fetch(new URL(path, base), {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate: 300 },
    });
    let response = await request();
    if (retryOn429 && response.status === 429) {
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

export type RegulationDetailResult =
  | { state: "not-found" }
  | { state: "offline"; reason: "rate-limited" | "timeout" | "source-unreachable" }
  | {
      state: "ready";
      work: z.infer<typeof workSchema>;
      sourceUrl: string | null;
      sourceCandidates: string[];
    };

const SEARCH_CACHE_TTL_MS = 10 * 60_000;
const SEARCH_CACHE_MAX_ENTRIES = 200;
const GLOBAL_PASAL_ID_CACHE_KEY = "__juriscopePasalIdCache";

interface PasalIdGlobalStore {
  searchCache: Map<string, { value: RegulationSearch; expires: number }>;
  inFlightSearch: Map<string, Promise<RegulationSearch>>;
  inFlightRegulation: Map<string, Promise<RegulationDetailResult>>;
  enableCacheInTest: boolean;
}

function getPasalIdStore(): PasalIdGlobalStore {
  const g = globalThis as typeof globalThis & { [GLOBAL_PASAL_ID_CACHE_KEY]?: PasalIdGlobalStore };
  if (!g[GLOBAL_PASAL_ID_CACHE_KEY]) {
    g[GLOBAL_PASAL_ID_CACHE_KEY] = {
      searchCache: new Map(),
      inFlightSearch: new Map(),
      inFlightRegulation: new Map(),
      enableCacheInTest: false,
    };
  }
  return g[GLOBAL_PASAL_ID_CACHE_KEY];
}

function shouldUsePasalIdCache(): boolean {
  if (!process.env.VITEST) return true;
  return getPasalIdStore().enableCacheInTest;
}

export function resetPasalIdCacheForTest(enableInTest = false) {
  const store = getPasalIdStore();
  store.searchCache.clear();
  store.inFlightSearch.clear();
  store.inFlightRegulation.clear();
  store.enableCacheInTest = enableInTest;
}

async function searchRegulationsUncached(query: string, limit: number): Promise<RegulationSearch> {
  const params = new URLSearchParams({ q: query, limit: String(limit) });
  const { status, body } = await requestPasalId("search?" + params, {
    timeoutMs: 3500,
    retryOn429: false,
  });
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
            ? "Dicabut"
            : "Berlaku";

      const rawWorkDate =
        work.promulgation_date ??
        work.promulgated_date ??
        work.enactment_date ??
        work.enacted_date ??
        work.effective_date ??
        work.date ??
        work.updated_at ??
        work.published_at ??
        null;
      const formattedWorkDate = formatIsoToFullIndonesianDate(rawWorkDate);
      const catalogDate = !formattedWorkDate ? findCatalogDateByHref("/pasal/" + path) : null;
      const resolvedUpdatedAt = formattedWorkDate
        ? rawWorkDate?.slice(0, 10)
        : catalogDate?.updatedAt;
      const resolvedDateLabel =
        formattedWorkDate ??
        catalogDate?.dateLabel ??
        (work.year ? `Tahun ${work.year}` : "Arsip Resmi");

      return [{
        id: path,
        href: "/pasal/" + path + anchor,
        title: tidyRegulationTitle(work.title),
        kind: work.type,
        year: work.year ?? null,
        description: best_passage ? "Cocok dengan Pasal " + best_passage.pasal : work.type_name ?? "",
        kicker: kickerParts.join(" · "),
        status: mappedStatus,
        issuer: work.issuing_body?.name ?? "Pemerintah Republik Indonesia",
        dateLabel: resolvedDateLabel,
        updatedAt: resolvedUpdatedAt,
        hasComparison: true,
      }];
    }).slice(0, limit),
  };
}

export async function searchRegulations(rawQuery: string, limit = 5): Promise<RegulationSearch> {
  // Stop-words and gibberish must not produce matches; nothing meaningful left means the empty state.
  const query = meaningfulSearchQuery(rawQuery);
  if (query.length < 2) return { state: "ready", results: [] };
  if (!shouldUsePasalIdCache()) {
    return searchRegulationsUncached(query, limit);
  }

  const store = getPasalIdStore();
  const cacheKey = `${query.trim().toLowerCase()}|${limit}`;
  const now = Date.now();
  const cached = store.searchCache.get(cacheKey);
  if (cached) {
    store.searchCache.delete(cacheKey);
    if (cached.expires > now) {
      store.searchCache.set(cacheKey, cached);
      return cached.value;
    }
  }

  const inflight = store.inFlightSearch.get(cacheKey);
  if (inflight) return inflight;

  const promise = searchRegulationsUncached(query, limit)
    .then((result) => {
      if (result.state === "ready") {
        store.searchCache.delete(cacheKey);
        store.searchCache.set(cacheKey, {
          value: result,
          expires: Date.now() + SEARCH_CACHE_TTL_MS,
        });
        while (store.searchCache.size > SEARCH_CACHE_MAX_ENTRIES) {
          const oldest = store.searchCache.keys().next().value;
          if (!oldest) break;
          store.searchCache.delete(oldest);
        }
      }
      return result;
    })
    .finally(() => {
      store.inFlightSearch.delete(cacheKey);
    });

  store.inFlightSearch.set(cacheKey, promise);
  return promise;
}

async function fetchRegulationUncached(normalizedPath: string): Promise<RegulationDetailResult> {
  const { status, body } = await requestPasalId("laws/" + normalizedPath, {
    timeoutMs: 8000,
    retryOn429: true,
  });
  if (status === 404) return { state: "not-found" };

  const parsed = z.object({ work: workSchema, source_url: z.string().nullish() }).safeParse(body);
  if (!parsed.success) {
    return {
      state: "offline",
      reason:
        status === 429
          ? "rate-limited"
          : status === 504
            ? "timeout"
            : "source-unreachable",
    };
  }

  const work = parsed.data.work;
  const sourceCandidates = Array.from(
    new Set(
      [work.source_url, parsed.data.source_url]
        .map((candidate) => (candidate ? officialSourceUrl(candidate) : null))
        .filter((url): url is string => url !== null),
    ),
  );
  const primaryUrl =
    sourceCandidates[0] ?? httpsLink(work.source_url) ?? httpsLink(parsed.data.source_url);

  return {
    state: "ready",
    work,
    sourceUrl: primaryUrl,
    sourceCandidates,
  };
}

const getRegulationCached = requestCache(async (normalizedPath: string): Promise<RegulationDetailResult> => {
  if (!shouldUsePasalIdCache()) {
    return fetchRegulationUncached(normalizedPath);
  }

  const store = getPasalIdStore();
  const inflight = store.inFlightRegulation.get(normalizedPath);
  if (inflight) return inflight;

  const promise = (async (): Promise<RegulationDetailResult> => {
    const fresh = await readCachedMetadata(normalizedPath);
    if (fresh) {
      return {
        state: "ready",
        work: fresh.work,
        sourceUrl: fresh.sourceUrl,
        sourceCandidates: fresh.sourceCandidates,
      };
    }

    const result = await fetchRegulationUncached(normalizedPath);
    if (result.state === "ready") {
      void writeCachedMetadata(normalizedPath, {
        work: result.work,
        sourceUrl: result.sourceUrl,
        sourceCandidates: result.sourceCandidates,
      }).catch(() => undefined);
      return result;
    }

    if (result.state === "offline") {
      const stale = await readCachedMetadata(normalizedPath, { allowStale: true });
      if (stale) {
        return {
          state: "ready",
          work: stale.work,
          sourceUrl: stale.sourceUrl,
          sourceCandidates: stale.sourceCandidates,
        };
      }
    }

    return result;
  })().finally(() => {
    store.inFlightRegulation.delete(normalizedPath);
  });

  store.inFlightRegulation.set(normalizedPath, promise);
  return promise;
});

export function getRegulation(path: string) {
  return getRegulationCached(path.replace(/^\//, "").toLowerCase());
}
