import "server-only";

import { z } from "zod";
import {
  filterLatestClosingSources, generateWithGeminiDetailed, isOfficeholderQuestion, parseIndonesianEnactmentDate,
  type GroundingSource,
} from "../ai";
import { flattenArticles, getOfficialDocument } from "../official-document";
import { selectChatDocumentSources } from "./chat-source-selection";
import { readCachedDocument } from "../official-document/cache";
import type { OfficialDocument, OfficialNode } from "../official-document/types";
import { regulationPath } from "../pasal-id";

const endpoint = "https://mcp.pasal.id/mcp";
const officialPdfMirrors: Record<string, string> = {
  "akn/id/act/uu/2026/27": "https://jdih.kemnaker.go.id/asset/data_puu/2026uu027.pdf",
};
const enactmentQuestionPattern = /\b(?:disahkan|mengesahkan|pengesahan|menandatangani|ditandatangani|penandatanganan|diundangkan|mengundangkan|pengundangan|ditetapkan|menetapkan|penandatangan|ttd)\b/i;
const queryPlan = z.object({
  scope: z.enum(["legal", "off-topic"]),
  queries: z.array(z.string().max(100)).max(2),
});
const selectionPlan = z.object({
  readings: z.array(z.object({
    lawId: z.number().int().positive(),
    articles: z.array(z.string().regex(/^\d{1,4}[A-Z]?$/i)).max(6),
    includeClosing: z.boolean().optional(),
  }).refine((item) => item.articles.length > 0 || item.includeClosing)).max(2),
});
const searchResults = z.object({ results: z.array(z.object({
  law_id: z.number().int().positive(),
  citation: z.string(),
  law_title: z.string(),
  status: z.string().optional(),
  pasal: z.string().nullish(),
  snippet: z.string().nullish(),
})) });
const lawContext = z.object({
  law: z.object({
    law_id: z.number().int().positive().optional(),
    citation: z.string(),
    frbr_uri: z.string().nullish(),
    law_url: z.string().nullish(),
    regulation_type: z.string().nullish(),
    law_number: z.string().nullish(),
    year: z.number().int().nullish(),
    status: z.string().nullish(),
    promulgation: z.object({ tanggal_berlaku: z.string().nullish() }).nullish(),
    source: z.object({
      pdf_url: z.string().nullish(),
      official_url: z.string().nullish(),
    }).nullish(),
  }),
  outline_top: z.array(z.string()).optional(),
});
const readResult = z.object({
  law: lawContext.shape.law,
  sections: z.array(z.object({
    pasal_number: z.string().nullish(),
    label: z.string().nullish(),
    kind: z.string().optional(),
    content_text: z.string().nullish(),
  }).transform((section) => ({
    ...section,
    // Current MCP responses identify sections by label; keep legacy responses compatible.
    pasal_number: section.kind && section.kind !== "pasal" ? undefined
      : section.pasal_number ?? section.label?.trim().match(/^Pasal\s+(\d{1,4}[A-Z]?|[IVXLCDM]+)$/i)?.[1],
  }))),
});

type McpFailureKind = "limited" | "unavailable" | "not-found";

class McpFailure extends Error {
  constructor(
    readonly status?: number,
    readonly kind: McpFailureKind = status === 429 ? "limited" : "unavailable",
  ) {
    super("Layanan indeks peraturan tidak tersedia");
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function extractErrorText(payload: unknown): string {
  const record = asRecord(payload);
  if (!record) return "";
  const data = asRecord(record.data);
  const structured = asRecord(record.structuredContent);
  const contentText = Array.isArray(record.content)
    ? record.content
        .map((block) => (block && typeof block === "object" && "text" in block && typeof block.text === "string" ? block.text : ""))
        .join(" ")
    : "";
  return [
    typeof record.message === "string" ? record.message : "",
    typeof data?.reason === "string" ? data.reason : "",
    typeof data?.error_description === "string" ? data.error_description : "",
    typeof structured?.reason === "string" ? structured.reason : "",
    contentText,
  ].filter(Boolean).join(" ");
}

function extractStructuredRotation(payload: unknown, combinedText: string): {
  rotated: boolean;
  code?: number;
  reason?: string;
  action?: string;
} {
  const record = asRecord(payload);
  if (!record) return { rotated: false };
  const data = asRecord(record.data);
  const structured = asRecord(record.structuredContent);
  const recovery = asRecord(data?.recovery) ?? asRecord(structured?.recovery);
  const code = typeof record.code === "number" ? record.code : undefined;
  const reason = typeof data?.reason === "string"
    ? data.reason
    : typeof structured?.reason === "string"
      ? structured.reason
      : undefined;
  const action = typeof recovery?.action === "string" ? recovery.action : undefined;
  const rotated = reason === "auth_retry_gate_open" ||
    action === "replace_old_personal_access_token" ||
    /replace_old_personal_access_token|auth_retry_gate_open|precautionary security rotation/i.test(combinedText);
  return { rotated, code, reason, action };
}

function classifyMcpErrorPayload(
  payload: unknown,
  httpStatus?: number,
  options?: { method?: string; hasSessionId?: boolean },
): { status?: number; kind: McpFailureKind } {
  const combinedText = extractErrorText(payload);
  const rotation = extractStructuredRotation(payload, combinedText);
  if (rotation.rotated) {
    console.warn("Pasal.id MCP token requires rotation", {
      status: httpStatus,
      code: rotation.code,
      reason: rotation.reason,
      action: rotation.action,
    });
    return { status: 401, kind: "unavailable" };
  }

  if (httpStatus === 429) return { status: 429, kind: "limited" };
  if (httpStatus === 401 || httpStatus === 403) return { status: httpStatus, kind: "unavailable" };
  if (httpStatus === 404 || httpStatus === 400 || httpStatus === 422) {
    const isToolsCall = options?.method === "tools/call";
    const isExpiredSession = httpStatus === 404 && Boolean(options?.hasSessionId);
    return {
      status: httpStatus,
      kind: isToolsCall && !isExpiredSession ? "not-found" : "unavailable",
    };
  }
  if (httpStatus !== undefined && httpStatus >= 500) return { status: httpStatus, kind: "unavailable" };

  const record = asRecord(payload);
  if (!record) {
    return { status: httpStatus, kind: "unavailable" };
  }

  const data = asRecord(record.data);
  const structured = asRecord(record.structuredContent);
  const code = typeof record.code === "number" ? record.code : undefined;
  const structuredStatus = [
    record.status, record.statusCode,
    data?.status, data?.statusCode,
    structured?.status, structured?.statusCode,
  ].find((value): value is number => typeof value === "number" && value >= 400);

  const structuredReason = [data?.reason, structured?.reason, data?.error, structured?.error]
    .find((value): value is string => typeof value === "string")
    ?.toLowerCase();
  const textWithoutPasalNumbers = combinedText.replace(/\bpasal\s+\d+[a-z]?\b/gi, "pasal");

  if (structuredStatus === 401 || structuredStatus === 403 || code === -32001) {
    return { status: structuredStatus ?? 401, kind: "unavailable" };
  }
  if (structuredReason && ["unauthorized", "forbidden", "invalid_token", "token_expired"].includes(structuredReason)) {
    return { status: structuredStatus ?? 401, kind: "unavailable" };
  }
  if (/\b(?:401|403)\b/.test(textWithoutPasalNumbers) ||
    /\b(?:unauthorized|forbidden|invalid[\s_-]?token|token[\s_-]?expired)\b/i.test(combinedText)) {
    const inferredStatus = /\b403\b|forbidden/i.test(textWithoutPasalNumbers) ? 403 : 401;
    return { status: structuredStatus ?? inferredStatus, kind: "unavailable" };
  }

  if (structuredStatus === 429 ||
    code === -32029 ||
    typeof data?.retry_after_seconds === "number" ||
    typeof structured?.retry_after_seconds === "number" ||
    (structuredReason && ["rate_limited", "rate_limit_exceeded", "quota_exceeded", "too_many_requests"].includes(structuredReason)) ||
    /\b429\b/.test(textWithoutPasalNumbers) ||
    /\b(?:rate[\s_-]?limit(?:ed|ing)?|too many requests|quota[\s_-]?exceeded|retry[\s_-]?after)\b/i.test(combinedText)) {
    return { status: 429, kind: "limited" };
  }

  if (structuredStatus === 404 || structuredStatus === 400 || structuredStatus === 422 ||
    code === -32602 ||
    (structuredReason && ["not_found", "article_not_found", "pasal_not_found"].includes(structuredReason)) ||
    /\b(?:tidak ditemukan|not found)\b/i.test(combinedText)) {
    return { status: structuredStatus ?? 404, kind: "not-found" };
  }

  return { status: structuredStatus ?? httpStatus, kind: "unavailable" };
}

function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    promise.catch(() => {});
    return Promise.reject(new McpFailure(undefined, "unavailable"));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new McpFailure(undefined, "unavailable"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

async function connect(token: string, signal: AbortSignal) {
  let sequence = 0;
  let sessionId: string | null = null;
  let protocolVersion = "";
  async function rpc(method: string, params: unknown, notification = false) {
    const id = ++sequence;
    const response = await fetch(endpoint, {
      method: "POST", redirect: "error", cache: "no-store", signal,
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}),
        ...(protocolVersion ? { "MCP-Protocol-Version": protocolVersion } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", ...(!notification && { id }), method, params }),
    });
    if (!response.ok) {
      let errorPayload: unknown;
      if (response.status === 429) {
        const text = await response.text().catch(() => "");
        try {
          const parsed = text ? JSON.parse(text) : undefined;
          errorPayload = parsed && typeof parsed === "object" && "error" in parsed ? parsed.error : parsed;
        } catch {
          errorPayload = text ? { message: text } : undefined;
        }
      } else {
        await response.body?.cancel();
      }
      const classified = classifyMcpErrorPayload(errorPayload, response.status, {
        method,
        hasSessionId: Boolean(sessionId),
      });
      throw new McpFailure(classified.status ?? response.status, classified.kind);
    }
    sessionId = response.headers.get("mcp-session-id") ?? sessionId;
    if (notification) {
      await response.body?.cancel();
      return;
    }
    const body = await response.text();
    const message = response.headers.get("content-type")?.includes("text/event-stream")
      ? body.split(/\r?\n\r?\n/).flatMap((event) => {
          const payload = event.split(/\r?\n/).filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart()).join("\n");
          return payload ? [JSON.parse(payload)] : [];
        }).find((event) => event?.id === id)
      : JSON.parse(body);
    if (!message || message.id !== id) {
      throw new McpFailure(undefined, "unavailable");
    }
    if (message.error) {
      const classified = classifyMcpErrorPayload(message.error);
      throw new McpFailure(classified.status, classified.kind);
    }
    return message.result;
  }
  const init = await rpc("initialize", {
    protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "juriscope", version: "1.0.0" },
  });
  protocolVersion = z.string().parse(init?.protocolVersion);
  await rpc("notifications/initialized", {}, true);
  return async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    const result = await rpc("tools/call", { name, arguments: args });
    if (!result) throw new McpFailure(undefined, "unavailable");
    if (result.isError) {
      const classified = classifyMcpErrorPayload(result);
      throw new McpFailure(classified.status, classified.kind);
    }
    return result.structuredContent ?? JSON.parse(result.content?.find(
      (block: { type?: string }) => block.type === "text",
    )?.text ?? "null");
  };
}

function canonicalPath(law: z.infer<typeof lawContext>["law"]): string | undefined {
  const frbr = regulationPath(law.frbr_uri ?? "");
  if (frbr) return frbr;

  const trimmedCitation = law.citation.trim();
  const uudAmend = /^UUD\s*1945\/P([1-4])(?:\/1945)?$/i.exec(trimmedCitation);
  if (uudAmend) return `akn/id/act/uud/1945/perubahan-${uudAmend[1]}`;
  if (/^UUD\s*1945(?:\/1945)?$/i.test(trimmedCitation)) {
    return "akn/id/act/uud/1945/original";
  }

  const citMatch = /^([A-Z][A-Z0-9-]+)\s+([A-Z0-9.-]+)\/(\d{4})$/i.exec(trimmedCitation);
  if (citMatch) {
    const typeSlug = citMatch[1].toLowerCase().replace(/[^a-z0-9_-]/g, "");
    const numberSlug = citMatch[2].toLowerCase().replace(/[^a-z0-9_-]/g, "");
    return `akn/id/act/${typeSlug}/${citMatch[3]}/${numberSlug}`;
  }

  if (law.regulation_type && law.law_number && law.year) {
    const typeSlug = law.regulation_type.toLowerCase().replace(/[^a-z0-9_-]/g, "");
    const numberSlug = law.law_number.toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (typeSlug && numberSlug) return `akn/id/act/${typeSlug}/${law.year}/${numberSlug}`;
  }

  if (law.law_url) {
    const urlMatch = /\/peraturan\/([a-z0-9_-]+)\/([a-z0-9_-]+)/i.exec(law.law_url);
    if (urlMatch) {
      return `akn/id/act/${urlMatch[1].toLowerCase()}/${urlMatch[2].toLowerCase()}`;
    }
  }

  return undefined;
}

function isTrustedCitationUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  const url = URL.parse(value);
  return Boolean(
    url &&
    url.protocol === "https:" &&
    (url.hostname.endsWith(".go.id") || url.hostname === "pasal.id") &&
    !url.username &&
    !url.password &&
    !url.port &&
    !/[\\\u0000-\u0020\u007f]/.test(value),
  );
}

// Citation links must open a web page; PDF/download URLs trigger file downloads on JDIH/BPK hosts.
function isWebPageCitationUrl(value: string | null | undefined): value is string {
  if (!isTrustedCitationUrl(value)) return false;
  const url = new URL(value);
  return !/\.pdf(?:$|[?#])/i.test(value) && !/\/download(?:\/|$)/i.test(url.pathname);
}

function safeReadLawHref(law: z.infer<typeof lawContext>["law"], path: string | undefined, anchor: string): string {
  if (isWebPageCitationUrl(law.source?.official_url)) return law.source.official_url;
  if (path) return `/pasal/${path}#${anchor}`;
  if (isWebPageCitationUrl(law.law_url)) return `${law.law_url.split("#")[0]}#${anchor}`;
  return "/cari";
}

function formatCitationLabel(citation: string): string {
  return /^UUD\s*1945\/1945$/i.test(citation.trim()) ? "UUD 1945" : citation;
}

function extractCitationYear(law: { citation?: string | null; year?: number | null; promulgation?: { tanggal_berlaku?: string | null } | null }): number {
  if (law.promulgation?.tanggal_berlaku) {
    const match = /\b(19\d{2}|20\d{2})\b/.exec(law.promulgation.tanggal_berlaku);
    if (match) return Number(match[1]);
  }
  if (typeof law.year === "number" && law.year >= 1900) return law.year;
  const citMatch = /\/(19\d{2}|20\d{2})\b/.exec(law.citation ?? "");
  return citMatch ? Number(citMatch[1]) : 0;
}

function getWibYear(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "Asia/Jakarta" }).format(now));
}

/** Rejects only strongly non-legal prompts when Gemini query planning fails, avoiding ambiguous words like "kode"/"program"/"liga". */
export function isDeterministicOffTopic(question: string): boolean {
  const hasLegalCue = /\b(?:hukum|pasal|uu|undang-undang|peraturan|aturan|pp|perpres|permen|perda|uud|pidana|perdata|gugatan|phk|pesangon|tilang|izin|sanksi|kewenangan|etik|legislasi|bpjs|jaminan|pensiun|upah|advokat|ketenagakerjaan|hak|kewajiban|pengadilan|polisi|kontrak|perjanjian|konsumen|penipuan|pencemaran)\b/i.test(question);
  if (hasLegalCue) return false;
  return (
    /```[\s\S]*```/.test(question) ||
    /\b(?:buatin|buatkan|tuliskan|bikinin|contoh)\s+(?:kode|script|skrip|coding|koding|aplikasi|tombol|query\s+sql)\b/i.test(question) ||
    /\b(?:react|next\.?js|typescript|javascript|python|golang|rust|php|html|css|tailwind|sql|coding|koding)\b/i.test(question) ||
    /\b(?:resep(?:\s+masakan)?|cara\s+memasak|bumbu|nasi\s+goreng|rendang|tumis)\b/i.test(question) ||
    /^\s*(?:berapa\s+)?(?:hasil\s+(?:dari\s+)?)?\d+(?:[.,]\d+)?\s*[+\-*/x×÷]\s*\d+(?:[.,]\d+)?(?:\s*[+\-*/x×÷]\s*\d+(?:[.,]\d+)?)*\s*\??\s*$/i.test(question) ||
    /\b(?:akar\s+kuadrat|integral|turunan|persamaan\s+kuadrat)\b/i.test(question) ||
    /\b(?:juara\s+piala\s+dunia|juara\s+dunia|pemenang\s+piala|klasemen|skor\s+pertandingan|hasil\s+pertandingan|jadwal\s+pertandingan|top\s+skor)\b/i.test(question) ||
    /\b(?:buatin|buatkan|tuliskan)\s+(?:puisi|pantun|cerpen|lirik\s+lagu)\b/i.test(question)
  );
}

function stripPiiForMatching(text: string): string {
  return text
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, " ")
    .replace(/\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.[a-z]{2,}(?:\/\S*)?\b/gi, " ")
    .replace(/\b(?:[pP][tT]|[cC][vV]|[uU][dD]|[fF][aA]|[fF]irma|[yY]ayasan|[kK]operasi)\s+(?:[\p{Lu}\d][\p{L}\d.'-]*(?:\s+[\p{Lu}\d][\p{L}\d.'-]*){0,3}|[\p{L}\d.'-]+)/gu, " ")
    .replace(/\b(?:[jJ][lL]\.?|[jJ]alan|[gG][gG]\.?|[gG]ang|[rR][tT]|[rR][wW]|[kK]elurahan|[kK]ecamatan|[kK]abupaten|[kK]ota)\s+(?:[\p{Lu}\d][\p{L}\d.'-]*(?:\s+(?:[\p{Lu}\d][\p{L}\d.'-]*|No\.?\s*\d+)){0,3}|[\p{L}\d.'-]+)/gu, " ")
    .replace(/\b(?:Pak|Bapak|Ibu|Bu|Mas|Mbak|Sdr\.?|Sdri\.?|Nama\s+saya|saya\s+bernama|atas\s+nama)\s+[\p{Lu}][\p{L}'-]+(?:\s+[\p{Lu}][\p{L}'-]+){0,2}/gu, " ")
    .replace(/\bRp\s*[\d.,]+(?:\s*(?:juta|ribu|miliar))?/gi, " ")
    .replace(/\b\d{5,}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const LEGAL_TOPIC_ALLOWLIST: { pattern: RegExp; queries: string[] }[] = [
  {
    pattern: /\b(?:perampasan|penyitaan|dirampas|disita)\s+(?:aset|harta|barang(?:\s+bukti)?)\b/i,
    queries: ["perampasan aset", "penyitaan barang bukti"],
  },
  {
    pattern: /\b(?:phk|pemutusan hubungan kerja|dipecat|memecat|pesangon|surat peringatan|sp\s*[123]|kinerja|hubungan industrial)\b/i,
    queries: ["pemutusan hubungan kerja pesangon", "ketenagakerjaan"],
  },
  {
    pattern: /\b(?:upah|gaji|ump|umk|lembur|cuti|thr|jaminan pensiun|bpjs|ketenagakerjaan)\b/i,
    queries: ["ketenagakerjaan upah jaminan sosial"],
  },
  {
    pattern: /\b(?:tilang|ketilang|sim|stnk|lalu lintas|razia|kendaraan bermotor|kecelakaan)\b/i,
    queries: ["UU 22 tahun 2009", "lalu lintas angkutan jalan"],
  },
  {
    pattern: /\b(?:berita bohong|hoaks|hoax|medsos|media sosial|fitnah|pencemaran|ujaran kebencian|ite|data pribadi)\b/i,
    queries: ["informasi transaksi elektronik", "pelindungan data pribadi"],
  },
  {
    pattern: /\b(?:izin usaha|perizinan berusaha|usaha kecil|usaha mikro|umkm|nib|buka usaha)\b/i,
    queries: ["perizinan berusaha usaha mikro kecil"],
  },
  {
    pattern: /\b(?:penipuan|tertipu|marketplace|belanja online|konsumen|wanprestasi|perjanjian|kontrak|utang|piutang)\b/i,
    queries: ["perlindungan konsumen", "transaksi elektronik"],
  },
  {
    pattern: /\b(?:pidana|penjara|denda|pencurian|penggelapan|penganiayaan|kekerasan|kdrt|narkotika|korupsi)\b/i,
    queries: ["kitab undang-undang hukum pidana"],
  },
  {
    pattern: /\b(?:pajak|pph|ppn|npwp|perpajakan)\b/i,
    queries: ["ketentuan umum perpajakan"],
  },
  {
    pattern: /\b(?:cerai|perceraian|perkawinan|nikah|hak asuh|waris|warisan|tanah|sertifikat tanah|agraria)\b/i,
    queries: ["perkawinan hukum perdata", "pokok-pokok agraria"],
  },
  {
    pattern: /\b(?:kode etik|advokat|prolegnas|legislasi|pembentukan peraturan)\b/i,
    queries: ["advokat", "pembentukan peraturan perundang-undangan"],
  },
  {
    pattern: /\b(?:liga|sepak bola|keolahragaan)\b/i,
    queries: ["sistem keolahragaan nasional"],
  },
];

const OFFICEHOLDER_QUERY_ALLOWLIST: { pattern: RegExp; query: string }[] = [
  { pattern: /\bwakil\s+presiden|wapres\b/i, query: "wakil presiden republik indonesia" },
  { pattern: /\bpresiden\b/i, query: "presiden republik indonesia" },
  { pattern: /\bmenteri|menko\b/i, query: "kementerian negara peraturan presiden" },
  { pattern: /\bgubernur|bupati|wali\s*kota\b/i, query: "pemerintahan daerah" },
  { pattern: /\bkapolri\b/i, query: "kepolisian negara republik indonesia" },
  { pattern: /\bpanglima\b/i, query: "tentara nasional indonesia" },
  { pattern: /\bjaksa\s+agung\b/i, query: "kejaksaan republik indonesia" },
  { pattern: /\bketua\s+(?:dpr|mpr|dpd|ma|mk|kpk|bpk)\b/i, query: "lembaga negara" },
];

function buildOfficeholderAllowlistQueries(question: string, now: Date = new Date()): string[] {
  const year = getWibYear(now);
  const prevYear = year - 1;
  const matched = OFFICEHOLDER_QUERY_ALLOWLIST.find(({ pattern }) => pattern.test(question));
  const baseQuery = matched?.query ?? "presiden republik indonesia";
  return [
    `${baseQuery} ${year}`,
    `${baseQuery} ${prevYear}`,
  ];
}

/** "<type> <number> tahun <year>"; regional types carry their region slug, e.g. "perda-kab-nunukan 1 tahun 2024". */
const exactCitationQuery = /^([a-z]+(?:-[a-z]+)*) (\d+) tahun (\d{4})$/i;
const regionalTypes: Record<string, string> = { perda: "perda", "peraturan daerah": "perda", perbup: "perbup", "peraturan bupati": "perbup", perwali: "perwali", "peraturan wali kota": "perwali", "peraturan walikota": "perwali", pergub: "pergub", "peraturan gubernur": "pergub" };
const regionalLevels: Record<string, string> = { kabupaten: "kab", kab: "kab", kota: "kota", provinsi: "prov", prov: "prov" };

/** Regional citations name the region before the number; the catalog keeps it in the FRBR type (perda-kab-nunukan). */
function regionalCitations(text: string): { query: string; key: string }[] {
  return Array.from(text.matchAll(/\b(perda|perbup|perwali|pergub|peraturan\s+(?:daerah|bupati|wali\s*kota|gubernur))\s+(kabupaten|kab|kota|provinsi|prov)\.?\s+(\p{L}+(?:[\s-]+\p{L}+){0,3}?)\s+(?:no(?:mor)?\.?\s*)?(\d+)\s*(?:\/|tahun)\s*(\d{4})\b/giu), (match) => {
    const type = regionalTypes[match[1].toLowerCase().replace(/\s+/g, " ")];
    const region = match[3].toLowerCase().split(/[\s-]+/).join("-");
    return { query: `${type}-${regionalLevels[match[2].toLowerCase()]}-${region} ${match[4]} tahun ${match[5]}`, key: `${match[4]}/${match[5]}` };
  });
}

/** Builds deterministic search queries strictly from allowlisted legal topics, regulation citations, and office titles (never raw user tokens). */
export function buildDeterministicQueries(question: string, history: string[] = [], now: Date = new Date()): string[] {
  const candidates: string[] = [];
  const collectFromText = (rawText: string) => {
    // Matched before PII scrubbing, which removes "Kabupaten X"/"Kota X"; a full citation is public.
    const regional = regionalCitations(rawText);
    candidates.push(...regional.map(({ query }) => query));
    const scrubbed = stripPiiForMatching(rawText);
    if (/\b(?:uud\s*(?:1945|'45)?|undang-undang\s+dasar)\b/i.test(scrubbed)) {
      candidates.push("UUD 1945");
    }
    for (const match of scrubbed.matchAll(/\b(UU|PP|PERPPU|PERPRES|KEPPRES|INPRES|PERMEN[A-Z]*|PERDA|PERGUB|PERBUP|PERWALI|POJK|PBI)\s+(?:No(?:mor)?\.?\s*)?(\d+)\s*(?:\/|Tahun)\s*(\d{4})\b/gi)) {
      if (/^PER(?:DA|GUB|BUP|WALI)$/i.test(match[1]) && regional.some(({ key }) => key === `${match[2]}/${match[3]}`)) continue;
      candidates.push(`${match[1]} ${match[2]} tahun ${match[3]}`);
    }
    for (const { pattern, queries } of LEGAL_TOPIC_ALLOWLIST) {
      if (pattern.test(scrubbed)) {
        candidates.push(...queries);
      }
    }
  };

  collectFromText(question);
  if (isOfficeholderQuestion(question)) {
    candidates.push(...buildOfficeholderAllowlistQueries(question, now));
  }
  if (!candidates.length && history.length) {
    collectFromText(history[history.length - 1]);
  }

  return [...new Set(candidates.map((q) => q.trim().toLowerCase()))]
    .filter((q) => /^\p{L}[\p{L}\d /.-]{2,99}$/u.test(q) && !/\d{5,}/.test(q))
    .slice(0, isOfficeholderQuestion(question) ? 3 : 2);
}

function buildDeterministicReadings(
  question: string,
  found: z.infer<typeof searchResults>["results"],
  choices: { candidate: z.infer<typeof searchResults>["results"][number]; context: z.infer<typeof lawContext> }[],
  needsClosingBlock: boolean,
): { lawId: number; articles: string[]; includeClosing: boolean }[] {
  const explicitArticles = [...new Set(
    Array.from(question.matchAll(/\bpasal\s+(\d{1,4}[a-z]?)\b/gi), (match) => match[1].toUpperCase()),
  )].slice(0, 6);

  const mentionsUud = /\b(?:uud\s*(?:1945|'45)?|undang-undang\s+dasar)\b/i.test(question);
  const mentionsOfficeholder = isOfficeholderQuestion(question);
  const ranked = [...choices].sort((a, b) => {
    const aUud = mentionsUud && /^UUD\s*1945\/1945$/i.test(a.context.law.citation) ? 1 : 0;
    const bUud = mentionsUud && /^UUD\s*1945\/1945$/i.test(b.context.law.citation) ? 1 : 0;
    if (aUud !== bUud) return bUud - aUud;
    if (mentionsOfficeholder) {
      const aActive = a.context.law.status === "berlaku" ? 1 : 0;
      const bActive = b.context.law.status === "berlaku" ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      const aYear = extractCitationYear(a.context.law);
      const bYear = extractCitationYear(b.context.law);
      if (aYear !== bYear) return bYear - aYear;
      const aPdf = a.context.law.source?.pdf_url ? 1 : 0;
      const bPdf = b.context.law.source?.pdf_url ? 1 : 0;
      if (aPdf !== bPdf) return bPdf - aPdf;
    }
    const aActive = a.context.law.status === "berlaku" ? 1 : 0;
    const bActive = b.context.law.status === "berlaku" ? 1 : 0;
    return bActive - aActive;
  });

  const readings: { lawId: number; articles: string[]; includeClosing: boolean }[] = [];
  for (const { candidate, context } of ranked) {
    if (readings.length >= 2) break;
    const lawId = candidate.law_id;
    const extracted = new Set<string>(explicitArticles);
    if (!explicitArticles.length) {
      if (mentionsUud && /^UUD\s*1945/i.test(context.law.citation) && /\b(?:presiden|kewenangan|wewenang|kekuasaan)\b/i.test(question)) {
        for (const num of ["4", "5", "10", "11", "12", "13"]) extracted.add(num);
      } else if (/\b(?:tilang|sim|stnk|lalu lintas)\b/i.test(question) && /^UU\s+22\/2009$/i.test(context.law.citation)) {
        for (const num of ["77", "106", "281", "288"]) extracted.add(num);
      } else if (!mentionsOfficeholder) {
        for (const hit of found) {
          if (hit.law_id !== lawId) continue;
          if (hit.pasal) {
            for (const m of hit.pasal.matchAll(/\b(\d{1,4}[a-z]?)\b/gi)) {
              extracted.add(m[1].toUpperCase());
            }
          }
          if (hit.snippet) {
            for (const m of hit.snippet.matchAll(/\bpasal\s+(\d{1,4}[a-z]?)\b/gi)) {
              extracted.add(m[1].toUpperCase());
            }
          }
        }
        if (!extracted.size && context.outline_top?.length) {
          for (const heading of context.outline_top) {
            for (const m of heading.matchAll(/\bpasal\s+(\d{1,4}[a-z]?)\b/gi)) {
              extracted.add(m[1].toUpperCase());
            }
          }
        }
      }
    }

    if (extracted.size > 0 || needsClosingBlock) {
      readings.push({
        lawId,
        articles: [...extracted].slice(0, 6),
        includeClosing: needsClosingBlock,
      });
    }
  }
  return readings;
}

function sourceHref(path: string, anchor: string, officialUrl?: string | null) {
  return isWebPageCitationUrl(officialUrl) ? officialUrl : "/pasal/" + path + "#" + anchor;
}

function collectClosingNodes(nodes: OfficialNode[], insideElucidation = false): OfficialNode[] {
  const closing: OfficialNode[] = [];
  for (const node of nodes) {
    const isElucidation = insideElucidation ||
      node.kind === "elucidation" ||
      node.kind === "elucidation-general" ||
      node.kind === "elucidation-article";
    if (node.kind === "closing" && !isElucidation) closing.push(node);
    if (node.children.length) closing.push(...collectClosingNodes(node.children, isElucidation));
  }
  return closing;
}

const citationsIn = (text: string) => buildDeterministicQueries(text).filter((query) => exactCitationQuery.test(query));
const researchTopics = (text: string) => [
  /\b(?:pekerja|buruh|kerja|ketenagakerjaan|mitra|phk|gaji|upah|cuti)\b/i,
  /\b(?:pajak|pph|ppn|npwp)\b/i,
  /\b(?:umkm|izin usaha|perizinan|usaha mikro)\b/i,
  /\b(?:pidana|penipuan|pencurian|korupsi)\b/i,
].flatMap((pattern, index) => pattern.test(text) ? [index] : []);

/** Earlier user questions this one continues, newest first; empty unless the question is a linked follow-up. */
function linkedHistory(question: string, history: string[]): string[] {
  if (citationsIn(question).length || isDeterministicOffTopic(question) ||
    /\b(?:ganti topik|topik baru|beralih|sekarang bahas|soal pajak|tentang pajak)\b/i.test(question) ||
    !/\b(?:lalu|terus|tadi|tersebut|aturan ini|uu itu|kalau|bagaimana dengan|gimana kalau)\b/i.test(question)) return [];
  const currentTopics = researchTopics(question);
  const linked: string[] = [];
  for (const previous of history.slice(-4).reverse()) {
    if (isDeterministicOffTopic(previous) || /\b(?:ganti topik|topik baru|beralih)\b/i.test(previous)) break;
    const previousTopics = researchTopics(previous);
    if (currentTopics.length && previousTopics.length && !currentTopics.some((topic) => previousTopics.includes(topic))) break;
    linked.push(previous);
  }
  return linked;
}

/** Carry only public regulation citations into a clearly linked follow-up, never personal history. */
export function resolveResearchQuestion(question: string, history: string[]): string {
  for (const previous of linkedHistory(question, history)) {
    const refs = citationsIn(previous);
    if (refs.length) return question + "\nRujukan percakapan sebelumnya: " + refs.join("; ") + ".";
  }
  return question;
}

type ArticleTarget = { path: string; articles: string[] };

/** Topics whose governing articles are known; they are read from the cached official text. */
const TOPIC_ARTICLE_TARGETS: { pattern: RegExp; requires?: RegExp; targets: ArticleTarget[] }[] = [
  {
    // UU 27/2026 Pasal 82 sets the PKWT term; Pasal 310 keeps older implementing rules (PP 35/2021) only where consistent.
    pattern: /\b(?:pkwt|perjanjian kerja waktu tertentu|karyawan kontrak|pegawai kontrak|pekerja kontrak)\b/i,
    targets: [{ path: "akn/id/act/uu/2026/27", articles: ["82", "310"] }, { path: "akn/id/act/pp/2021/35", articles: ["8"] }],
  },
  {
    // KUHP: Pasal 23 defines repeat offending (prison or fine-category threshold), Pasal 58-59 set the aggravation, Pasal 79 the fine categories.
    pattern: /\b(?:mengulang(?:i)?|pengulangan|residivis|diulang(?:i)?|berulang kali)\b/i,
    requires: /\b(?:pidana(?:nya)?|pelaku(?:nya)?|penjara|hukuman(?:nya)?|sanksi(?:nya)?|dipidana)\b/i,
    targets: [{ path: "akn/id/act/uu/2023/1", articles: ["23", "58", "59", "79"] }],
  },
];

/** Regulation articles the previous answer cited, e.g. "akn/id/act/uu/2024/1#pasal-i-angka-16-pasal-45". */
function previousAnswerTargets(unitIds: string[]): ArticleTarget[] {
  const byPath = new Map<string, Set<string>>();
  for (const unitId of unitIds) {
    const match = /^(akn\/id\/act\/[a-z0-9-]+\/\d{4}\/[a-z0-9-]+)#(?:.*-)?pasal-(\d{1,4}[a-z]?)$/i.exec(unitId);
    if (!match) continue;
    const articles = byPath.get(match[1]) ?? new Set<string>();
    byPath.set(match[1], articles.add(match[2].toUpperCase()));
  }
  return [...byPath].slice(0, 2).map(([path, articles]) => ({ path, articles: [...articles].slice(0, 6) }));
}

function cachedCitationSources(document: OfficialDocument, path: string, question: string): GroundingSource[] {
  return selectChatDocumentSources(flattenArticles(document), document.nodes, path, question);
}

export async function researchChat(
  question: string,
  history: string[],
  requestSignal: AbortSignal,
  options?: { deadlineMs?: number; now?: Date; previousCitations?: string[] },
) {
  const token = (process.env.PASAL_MCP_TOKEN || process.env.PASAL_ID_TOKEN)?.trim();
  const sources: GroundingSource[] = [];
  const researchDeadline = options?.deadlineMs ?? Date.now() + 65_000;
  const remainingMs = () => Math.max(0, researchDeadline - Date.now());
  if (requestSignal.aborted || remainingMs() <= 0) return { sources, state: "unavailable" as const };
  const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(Math.max(1, remainingMs()))]);
  try {
    const officeholderQuery = isOfficeholderQuestion(question);
    const retrievalQuestion = resolveResearchQuestion(question, history);
    const exactQueries = buildDeterministicQueries(retrievalQuestion).filter((query) => exactCitationQuery.test(query));
    if (!officeholderQuery && !enactmentQuestionPattern.test(question)) {
      const linked = linkedHistory(question, history);
      const withArticles = (text: string, articles: string[]) => [text, ...articles.map((article) => "pasal " + article)].join("\n");
      // A follow-up keeps the articles the previous answer cited (e.g. the defamation penalty) in scope.
      const carried = linked.length && !exactQueries.length ? previousAnswerTargets(options?.previousCitations ?? []) : [];
      const topical = citationsIn(question).length ? [] : TOPIC_ARTICLE_TARGETS
        .filter(({ pattern, requires }) => pattern.test(question) && (!requires || requires.test([question, ...linked].join(" "))))
        .flatMap(({ targets }) => targets);
      const targets = [
        ...carried.map(({ path, articles }) => ({ path, question: withArticles([retrievalQuestion, ...linked.slice(0, 1)].join("\n"), articles) })),
        ...topical.map(({ path, articles }) => ({ path, question: withArticles(retrievalQuestion, articles) })),
        ...exactQueries.map((query) => {
          const match = exactCitationQuery.exec(query)!;
          return { path: `akn/id/act/${match[1].toLowerCase()}/${match[3]}/${match[2]}`, question: retrievalQuestion };
        }),
      ].filter((target, index, all) => all.findIndex(({ path }) => path === target.path) === index).slice(0, 3);
      const cachedGroups: GroundingSource[][] = [];
      for (const target of targets) {
        const cached = await raceWithAbort(readCachedDocument(target.path), signal);
        if (cached) {
          const grounded = cachedCitationSources(cached.document, target.path, target.question);
          if (grounded.length) {
            cachedGroups.push(grounded);
          }
        }
      }
      if (cachedGroups.length && cachedGroups.length === targets.length) {
        const selected: GroundingSource[] = [];
        for (let index = 0; index < 6 && selected.length < 6; index++) {
          for (const group of cachedGroups) if (group[index] && selected.length < 6) selected.push(group[index]);
        }
        console.info("Chat research", { stage: "cached-citation", sourceCount: selected.length });
        return { sources: selected, state: "ready" as const };
      }
    }
    if (!token) return { sources, state: "unavailable" as const };
    const planResult = exactQueries.length && !officeholderQuery && !enactmentQuestionPattern.test(question)
      ? { ok: true as const, data: { scope: "legal" as const, queries: exactQueries } }
      : await generateWithGeminiDetailed(queryPlan,
      "Klasifikasikan pertanyaan terbaru pengguna (`question`) ke salah satu `scope`: " +
      "`legal` jika membahas hukum, peraturan perundang-undangan, pasal, hak atau kewajiban hukum, prosedur hukum, " +
      "aturan, syarat, dan kewenangan jabatan maupun lembaga negara menurut peraturan (misalnya kewenangan Presiden menurut UUD 1945), " +
      "siapa yang mengesahkan/menandatangani/menetapkan suatu peraturan (misalnya 'UU 27/2026 disahkan oleh siapa?'), " +
      "atau siapa pejabat negara/lembaga saat ini maupun pertanyaan campuran (misalnya 'Siapa presiden Indonesia sekarang?', 'Siapa presiden sekarang dan apa kewenangannya?') " +
      "karena nama pejabat dan tanggal penetapan dapat ditelusuri dari peraturan terbaru yang tersedia; " +
      "`off-topic` HANYA jika permintaan sama sekali tidak dapat dijawab dari peraturan perundang-undangan Indonesia (misalnya coding/pemrograman, resep masakan, matematika umum, hiburan). " +
      "Jika `scope` adalah `off-topic`, kembalikan `queries` berupa array kosong `[]`. " +
      "Jika `scope` adalah `legal`, buat maksimal dua kueri istilah hukum Indonesia untuk pencarian peraturan. " +
      "Untuk pertanyaan siapa pejabat yang menjabat sekarang, cari peraturan pemerintah/undang-undang terbaru atau pasal jabatan terkait (misal 'Presiden Republik Indonesia', 'Peraturan Pemerintah', atau nama jabatan/lembaga). " +
      "Mulai dari frasa hukum yang lazim dipakai di naskah aturan, lalu cari istilah yang menunjukkan dasar atau prosedurnya. " +
      "Hindari menyalin kata-kata keluhan pengguna jika ada istilah hukum yang lebih tepat. " +
      "Kueri ini dikirim ke layanan eksternal. Gunakan hanya istilah umum dan nomor peraturan publik. " +
      "Jangan sertakan nama orang/perusahaan, alamat, nomor pribadi, kronologi, atau kutipan pesan.",
      { question, history },
      { signal, timeoutMs: Math.min(24_000, Math.max(1, remainingMs())), attemptTimeoutMs: 10_000, maxRetries: 1 });
    if (planResult.ok && planResult.data.scope === "off-topic") {
      return { sources, state: "out-of-scope" as const };
    }
    if (!planResult.ok && isDeterministicOffTopic(question)) {
      return { sources, state: "out-of-scope" as const };
    }
    if (signal.aborted || remainingMs() <= 0) return { sources, state: "unavailable" as const };
    const questionMentionsDismissal = /\b(?:phk|pemutusan hubungan kerja|kinerja(?:nya)?|target kerja|surat peringatan)\b/i.test(question);
    const relatedQuestions = [question, ...history].join(" ");
    const performanceDismissal = questionMentionsDismissal &&
      /\b(?:phk|pemutusan hubungan kerja)\b/i.test(relatedQuestions) &&
      /\b(?:kinerja(?:nya)?|target kerja|surat peringatan)\b/i.test(relatedQuestions);
    const currentPerformanceCase = performanceDismissal && !/\b20\d{2}\b/.test(relatedQuestions);
    const mentionsUud1945 = /\b(?:uud\s*(?:1945|'45)?|undang-undang\s+dasar)\b/i.test(question);
    const plannedQueries = planResult.ok && planResult.data.queries.length
      ? planResult.data.queries
      : buildDeterministicQueries(question, history, options?.now);
    const citationQueries = buildDeterministicQueries(question)
      .filter((query) => exactCitationQuery.test(query));
    const yearQueries = officeholderQuery ? buildOfficeholderAllowlistQueries(question, options?.now) : [];
    const rawQueries = currentPerformanceCase
      ? ["UU 27 tahun 2026", "pemutusan hubungan kerja surat peringatan"]
      : officeholderQuery
        ? [...yearQueries, ...plannedQueries].slice(0, 4)
        : mentionsUud1945
          ? ["UUD 1945", ...plannedQueries].slice(0, 2)
          : [...citationQueries, ...plannedQueries].slice(0, 2);
    const validQueries = (items: string[]) => [...new Set(items.map((query) => query.trim().toLowerCase()))]
      .filter((query) => /^\p{L}[\p{L}\d /.-]{2,99}$/u.test(query) && !/\d{5,}/.test(query));
    const planned = validQueries(rawQueries);
    const queries = planned.length ? planned : validQueries(buildDeterministicQueries(question, history, options?.now));
    if (!queries.length) return { sources, state: !planResult.ok ? planResult.reason : "ai-unavailable" as const };

    const call = await connect(token, signal);
    const [results, knownEmploymentLaw] = await Promise.all([
      Promise.all(queries.map(async (query) =>
        searchResults.parse(await call("search_legal", { query: exactCitationQuery.test(query) ? query.replace(/-/g, " ") : query, limit: 5 })).results)),
      currentPerformanceCase
        ? call("get_law_context", { law: "UU 27 tahun 2026", detail: "summary" })
          .then((value) => lawContext.parse(value)).catch(() => undefined)
        : undefined,
    ]);
    const found = results.flat();
    if (knownEmploymentLaw?.law.law_id) {
      found.unshift({
        law_id: knownEmploymentLaw.law.law_id,
        citation: knownEmploymentLaw.law.citation,
        law_title: "Pelindungan Ketenagakerjaan",
      });
    }
    const seen = new Set<number>();
    const uniqueFound = found.filter(({ law_id }) => !seen.has(law_id) && seen.add(law_id));
    if (officeholderQuery) {
      uniqueFound.sort((a, b) => {
        const aActive = a.status === "berlaku" ? 1 : 0;
        const bActive = b.status === "berlaku" ? 1 : 0;
        if (aActive !== bActive) return bActive - aActive;
        return extractCitationYear(b) - extractCitationYear(a);
      });
    }
    const candidates = uniqueFound.slice(0, officeholderQuery ? 10 : 6);
    if (!candidates.length) return { sources, state: "no-source" as const };
    const contexts = await Promise.allSettled(candidates.map(async (candidate) => ({
      candidate,
      context: candidate.law_id === knownEmploymentLaw?.law.law_id
        ? knownEmploymentLaw
        : lawContext.parse(await call("get_law_context", { law: candidate.law_id, detail: "summary" })),
    })));
    const choices = contexts.flatMap((item) => item.status === "fulfilled" ? [item.value] : []);
    if (!choices.length) {
      const limited = contexts.some((item) => item.status === "rejected" &&
        item.reason instanceof McpFailure && item.reason.kind === "limited");
      const unavailable = contexts.some((item) => item.status === "rejected" &&
        !(item.reason instanceof McpFailure && item.reason.kind === "not-found"));
      return { sources, state: limited ? "limited" as const : unavailable ? "unavailable" as const : "no-source" as const };
    }
    if (officeholderQuery) {
      choices.sort((a, b) => {
        const aActive = a.context.law.status === "berlaku" ? 1 : 0;
        const bActive = b.context.law.status === "berlaku" ? 1 : 0;
        if (aActive !== bActive) return bActive - aActive;
        const yearDiff = extractCitationYear(b.context.law) - extractCitationYear(a.context.law);
        if (yearDiff !== 0) return yearDiff;
        const aPdf = a.context.law.source?.pdf_url ? 1 : 0;
        const bPdf = b.context.law.source?.pdf_url ? 1 : 0;
        return bPdf - aPdf;
      });
    }
    // For undated performance cases, keep the verified legal transition in scope even when search ranks older laws first.
    const currentEmploymentLaw = currentPerformanceCase
      ? choices.find(({ context }) => canonicalPath(context.law) === "akn/id/act/uu/2026/27" &&
        context.law.status === "berlaku")
      : undefined;
    const needsClosingBlock = enactmentQuestionPattern.test(question) || officeholderQuery;
    const asksSubstantivePowers = /\b(?:(?:kewenangan|wewenang|tugas|fungsi|syarat|hak|kewajiban)(?:nya)?|menurut|uud)\b/i.test(question);
    const skipGeminiSelection = Boolean(currentEmploymentLaw) || (officeholderQuery && !asksSubstantivePowers);
    if (!skipGeminiSelection && (signal.aborted || remainingMs() <= 0)) {
      return { sources, state: "unavailable" as const };
    }
    const selectedResult = currentEmploymentLaw
      ? { ok: true as const, data: { readings: [{ lawId: currentEmploymentLaw.candidate.law_id, articles: ["228", "231", "244", "310", "311", "313"], includeClosing: needsClosingBlock }] } }
      : officeholderQuery && !asksSubstantivePowers
        ? {
            ok: true as const,
            data: {
              readings: choices.slice(0, 2).map(({ candidate }) => ({
                lawId: candidate.law_id,
                articles: [] as string[],
                includeClosing: true,
              })),
            },
          }
        : await generateWithGeminiDetailed(selectionPlan,
            "Pilih maksimal dua dokumen dari kandidat dan nomor pasal yang perlu dibaca. " +
            "Pertimbangkan tanggal kejadian, status, dan tanggal berlaku. Jika ada regulasi baru yang relevan, prioritaskan regulasi tersebut " +
            "beserta ketentuan peralihan dan pasal materi/prosedur/hak. Jika pertanyaan menanyakan siapa yang mengesahkan, menandatangani, " +
            "menetapkan, atau mengundangkan peraturan, atau menanyakan siapa pejabat yang tercantum/menjabat, prioritaskan peraturan terbaru dan set `includeClosing` ke true " +
            "(articles boleh kosong atau sertakan pasal terkait; untuk pertanyaan campuran seperti jabatan dan kewenangan, pilih dokumen pengesahan terbaru sekaligus dokumen pasal kewenangan). " +
            "Jangan mengarang ID. Isi articles dengan angka pasal dan sufiks huruf saja. " +
            "Kembalikan readings kosong jika tidak ada kandidat kredibel.",
            { question, history, choices },
            { signal, timeoutMs: Math.min(24_000, Math.max(1, remainingMs())), attemptTimeoutMs: 10_000, maxRetries: 1 });
    let rawReadings = selectedResult.ok && selectedResult.data.readings.length > 0
      ? selectedResult.data.readings
      : buildDeterministicReadings(question, found, choices, needsClosingBlock);
    if (officeholderQuery && asksSubstantivePowers && choices.length > 0) {
      const newestChoice = choices[0];
      if (!rawReadings.some((item) => item.lawId === newestChoice.candidate.law_id)) {
        rawReadings = [{ lawId: newestChoice.candidate.law_id, articles: [], includeClosing: true }, ...rawReadings].slice(0, 2);
      }
    }
    const mergedReadings = new Map<number, { articles: string[]; includeClosing: boolean }>();
    for (const { lawId, articles, includeClosing } of rawReadings) {
      const existing = mergedReadings.get(lawId) ?? { articles: [], includeClosing: false };
      mergedReadings.set(lawId, {
        articles: [...new Set([...existing.articles, ...articles.map((article) => article.toUpperCase())])].slice(0, 6),
        includeClosing: existing.includeClosing || Boolean(includeClosing) || needsClosingBlock,
      });
    }
    const readings = [...mergedReadings.entries()].map(([lawId, { articles, includeClosing }]) => ({
      lawId,
      articles,
      includeClosing,
    }));
    const outcomes = await Promise.allSettled(readings.map(async ({ lawId, articles, includeClosing }) => {
      const choice = choices.find(({ candidate }) => candidate.law_id === lawId);
      if (!choice) return [];
      const path = canonicalPath(choice.context.law);
      const numbers = [...new Set(articles.map((number) => number.toUpperCase()))];
      const readVersion = /^UUD\s*1945\/1945$/i.test(choice.context.law.citation) ? "terkini" : "asli";
      const hasPdfMirrorOrUrl = Boolean((path && officialPdfMirrors[path]) ?? choice.context.law.source?.pdf_url);
      const officialSignal = hasPdfMirrorOrUrl
        ? signal
        : AbortSignal.any([signal, AbortSignal.timeout(Math.min(Math.max(1, remainingMs()), 8_000))]);
      const [read, official] = await Promise.all([
        numbers.length
          ? call("read_law", { law: lawId, selector: numbers.map((number) => "pasal " + number).join(", "), versi: readVersion, max_chars: 18000 })
              .catch((error) => {
                if (error instanceof McpFailure && error.kind === "not-found") return undefined;
                throw error;
              })
          : Promise.resolve(undefined),
        path
          ? raceWithAbort(
              getOfficialDocument(path, officialPdfMirrors[path] ?? choice.context.law.source?.pdf_url ?? undefined),
              officialSignal,
            ).catch((error) => {
              if (!hasPdfMirrorOrUrl && !signal.aborted && error instanceof McpFailure && error.kind === "unavailable") {
                return { state: "failed" as const, reason: "timeout" as const, sourceUrl: null };
              }
              throw error;
            })
          : Promise.resolve({ state: "failed" as const, reason: "no-source" as const, sourceUrl: null }),
      ]);
      const date = choice.context.law.promulgation?.tanggal_berlaku;
      const status = choice.context.law.status;
      const citationLabel = formatCitationLabel(choice.context.law.citation);
      const extracted: GroundingSource[] = [];
      if (official.state === "ready" && path) {
        if (numbers.length) {
          const parsed = readResult.safeParse(read);
          if (parsed.success) {
            const officialArticles = flattenArticles(official.document);
            for (const section of parsed.data.sections) {
              const number = section.pasal_number?.replace(/\s/g, "").toUpperCase();
              if (!number || !section.content_text || !numbers.includes(number)) continue;
              const matches = officialArticles.filter((item) => item.number.toUpperCase() === number);
              const article = matches.length === 1 ? matches[0] : matches.find((item) => item.anchor === "pasal-" + number.toLowerCase());
              if (!article?.text.trim()) continue;
              extracted.push({
                unitId: path + "#" + article.anchor,
                href: sourceHref(path, article.anchor, choice.context.law.source?.official_url),
                label: `Pasal ${number} ${citationLabel}`,
                side: "after",
                text: article.text.slice(0, 4800),
                context: [date ? "Tanggal mulai berlaku: " + date : "", status ? "Status tercatat: " + status : "",
                  "Teks dari naskah asli resmi; periksa ketentuan perubahan dan peralihan sebelum menyimpulkan aturan yang berlaku."].filter(Boolean).join("\n"),
              });
            }
          }
        }
        if (includeClosing) {
          for (const closingNode of collectClosingNodes(official.document.nodes ?? [])) {
            const text = closingNode.lines
              .filter((line) => !line.furniture)
              .map((line) => line.text.trim())
              .filter(Boolean)
              .join("\n");
            if (!text) continue;
            const parsedEnactment = parseIndonesianEnactmentDate(text) ?? (date ? parseIndonesianEnactmentDate(date) : undefined);
            extracted.push({
              unitId: path + "#" + closingNode.id,
              href: sourceHref(path, closingNode.id, choice.context.law.source?.official_url),
              label: `Pengesahan ${citationLabel}`,
              side: "after",
              text: text.slice(0, 4800),
              context: [
                parsedEnactment ? "Tanggal penetapan tercatat: " + parsedEnactment.label : "",
                date ? "Tanggal mulai berlaku: " + date : "",
                status ? "Status tercatat: " + status : "",
                "Bagian pengesahan dan penutup dari naskah asli resmi.",
              ].filter(Boolean).join("\n"),
            });
          }
        }
      } else if (numbers.length) {
        const parsed = readResult.safeParse(read);
        if (parsed.success) {
          for (const section of parsed.data.sections) {
            const number = section.pasal_number?.replace(/\s/g, "").toUpperCase();
            const content = section.content_text?.trim();
            if (!number || !content || !numbers.includes(number)) continue;
            const anchor = "pasal-" + number.toLowerCase();
            extracted.push({
              unitId: path ? `${path}#${anchor}` : `pasal-${lawId}-${number.toLowerCase()}`,
              href: safeReadLawHref(choice.context.law, path, anchor),
              label: `Pasal ${number} ${citationLabel} (Teks Katalog Resmi)`,
              side: "after",
              text: content.slice(0, 4800),
              context: [date ? "Tanggal mulai berlaku: " + date : "", status ? "Status tercatat: " + status : "",
                "Teks pasal dari indeks peraturan resmi (naskah PDF resmi tidak tersedia untuk ekstraksi langsung; rujuk halaman resmi peraturan untuk naskah lengkap)."].filter(Boolean).join("\n"),
            });
          }
        }
      }
      return extracted;
    }));
    const rawSources = outcomes.flatMap((outcome) => outcome.status === "fulfilled" ? outcome.value : []).slice(0, 10);
    const finalSources = officeholderQuery ? filterLatestClosingSources(rawSources) : rawSources;
    sources.push(...finalSources);
    const limited = outcomes.some((outcome) => outcome.status === "rejected" &&
      outcome.reason instanceof McpFailure && outcome.reason.kind === "limited");
    const allMcpFailed = outcomes.length > 0 && outcomes.every((outcome) =>
      outcome.status === "rejected" && outcome.reason instanceof McpFailure && outcome.reason.kind === "unavailable");
    // An amendment may use Roman article numbers that selection or the catalog
    // cannot resolve. Fall back to actual PDF articles for the explicitly named law.
    if (!sources.length && !officeholderQuery && !limited && !allMcpFailed) {
      const explicitQueries = buildDeterministicQueries(question);
      const exactChoice = choices.find(({ context }) => {
        const citation = /^([A-Z]+)\s+(\d+)\/(\d{4})$/i.exec(context.law.citation.trim());
        return citation && explicitQueries.includes(`${citation[1]} ${citation[2]} tahun ${citation[3]}`.toLowerCase());
      });
      const path = exactChoice && canonicalPath(exactChoice.context.law);
      if (exactChoice && path && remainingMs() > 0 && !signal.aborted) {
        const official = await raceWithAbort(getOfficialDocument(path,
          officialPdfMirrors[path] ?? exactChoice.context.law.source?.pdf_url ?? undefined), signal);
        if (official.state !== "ready") {
          return { sources, state: "unavailable" as const };
        }
        sources.push(...cachedCitationSources(official.document, path, question));
        return { sources, state: sources.length ? "ready" as const : "no-source" as const };
      }
    }
    return {
      sources,
      state: sources.length ? "ready" as const
        : limited ? "limited" as const
        : allMcpFailed ? "unavailable" as const
        : "no-source" as const,
    };
  } catch (error) {
    if (error instanceof McpFailure) {
      if (error.kind === "limited") return { sources, state: "limited" as const };
      if (error.kind === "not-found") return { sources, state: "no-source" as const };
    }
    return { sources, state: "unavailable" as const };
  }
}

export type ResearchChatResult = Awaited<ReturnType<typeof researchChat>>;
export type ResearchChatState = ResearchChatResult["state"] | "ai-limited" | "ai-unavailable";

/** Maps general-chat research outcomes to plain-language Indonesian guidance for users. */
export function researchStateMessage(state: ResearchChatState): string {
  switch (state) {
    case "out-of-scope":
      return "Tanya Juris membantu mencari dan memahami hukum Indonesia. Coba tanyakan soal peraturan, pasal, atau situasi hukum.";
    case "ai-limited":
      return "Layanan AI sedang mencapai batas pemakaian. Coba lagi beberapa saat lagi, atau cari peraturan lewat Jelajahi regulasi.";
    case "ai-unavailable":
      return "Tanya Juris sedang tidak bisa menyiapkan pencarian. Kamu masih bisa mencari dan membaca regulasi lewat Jelajahi regulasi.";
    case "limited":
      return "Kuota pembacaan katalog peraturan sedang tercapai. Coba lagi nanti atau buka pasal yang ingin ditanyakan.";
    case "no-source":
      return "Aku belum mendapatkan kutipan pasal yang cukup untuk memastikan jawabannya. Ini belum berarti topik tersebut tidak diatur. Coba persempit konteks kasusnya, atau cari topiknya melalui Jelajahi regulasi.";
    case "unavailable":
    case "ready":
      return "Sumber hukum sedang tidak bisa diakses. Coba lagi nanti atau buka pasal yang ingin ditanyakan.";
  }
}
