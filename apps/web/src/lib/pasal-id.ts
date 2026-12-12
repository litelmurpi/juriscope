import * as React from "react";
import { z } from "zod";
import { officialSourceUrl } from "./official-document/source";
import type { RegulationChangeStatus } from "./regulation-catalog";
import { findLocalResults, type RegulationSearch } from "./regulation-search";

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

export async function searchRegulations(query: string, limit = 5): Promise<RegulationSearch> {
  if (query.length < 2) return { state: "ready", results: [] };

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
            ? "Rancangan"
            : "Berlaku";

      return [{
        id: path,
        href: "/pasal/" + path + anchor,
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

const getRegulationCached = requestCache(async (normalizedPath: string) => {
  const { status, body } = await requestPasalId("laws/" + normalizedPath, {
    timeoutMs: 8000,
    retryOn429: true,
  });
  if (status === 404) return { state: "not-found" as const };

  const parsed = z.object({ work: workSchema, source_url: z.string().nullish() }).safeParse(body);
  if (!parsed.success) {
    return {
      state: "offline" as const,
      reason:
        status === 429
          ? ("rate-limited" as const)
          : status === 504
            ? ("timeout" as const)
            : ("source-unreachable" as const),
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
    state: "ready" as const,
    work,
    sourceUrl: primaryUrl,
    sourceCandidates,
  };
});

export function getRegulation(path: string) {
  return getRegulationCached(path.replace(/^\//, "").toLowerCase());
}
