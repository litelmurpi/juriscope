import { boolean, customType, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { OfficialOutlineItem } from "../../lib/official-document/types";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export interface CachedPasalWorkPayload {
  frbr_uri: string;
  title: string;
  type: string;
  type_name?: string | null;
  number?: string | null;
  year?: number | null;
  status?: string | null;
  status_uncertain?: boolean;
  issuing_body?: { name: string } | null;
  source_url?: string | null;
}

export interface CachedPairingPayload {
  status: "paired" | "unpaired";
  beforeFrbr: string | null;
  afterFrbr: string | null;
  candidates: Array<{
    frbr: string;
    title: string;
    type: string;
    number: string | null;
    year: number | null;
    amendmentOrder: number;
    shortCode: string;
    status?: string | null;
  }>;
  chainFrbrs: string[];
  chainStatus: "complete" | "incomplete" | "single";
  chainWarning: string | null;
  metadataStatus?: "ready" | "busy" | "offline";
  searchStatus?: "ready" | "busy" | "offline";
  unsupportedReason?: "unsupported_document_type";
  pairingReason: string;
  currentWork: {
    frbr: string;
    title: string;
    shortCode: string;
    type: string;
    type_name?: string | null;
    number?: string | null;
    year?: number | null;
    status?: string | null;
    source_url?: string | null;
  } | null;
}

export const officialDocuments = pgTable("official_documents", {
  frbr: text("frbr").primaryKey(),
  parserVersion: text("parser_version").notNull(),
  method: text("method", { enum: ["text-layer", "ocr"] }).notNull(),
  pageCount: integer("page_count").notNull(),
  bytesCompressed: bytea("bytes_compressed").notNull(),
  outline: jsonb("outline").$type<OfficialOutlineItem[]>().notNull(),
  pinned: boolean("pinned").notNull().default(false),
  lastReadAt: timestamp("last_read_at", { withTimezone: true }).notNull().defaultNow(),
  extractedAt: timestamp("extracted_at", { withTimezone: true }).notNull(),
}, (table) => [index("official_documents_eviction_idx").on(table.pinned, table.lastReadAt, table.frbr)]);

export const officialMetadataCache = pgTable("official_metadata_cache", {
  frbr: text("frbr").primaryKey(),
  workJson: jsonb("work_json").$type<CachedPasalWorkPayload>().notNull(),
  sourceUrl: text("source_url"),
  sourceCandidates: jsonb("source_candidates").$type<string[]>().notNull().default([]),
  pairingJson: jsonb("pairing_json").$type<CachedPairingPayload | null>(),
  pairingCachedAt: timestamp("pairing_cached_at", { withTimezone: true }),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [index("official_metadata_expires_idx").on(table.expiresAt)]);

export const officialDiffCache = pgTable("official_diff_cache", {
  cacheKey: text("cache_key").primaryKey(),
  beforeFrbr: text("before_frbr").notNull(),
  afterFrbr: text("after_frbr").notNull(),
  parserVersion: text("parser_version").notNull(),
  diffVersion: text("diff_version").notNull(),
  bytesCompressed: bytea("bytes_compressed").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastReadAt: timestamp("last_read_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [
  index("official_diff_eviction_idx").on(table.lastReadAt, table.cacheKey),
  index("official_diff_pair_idx").on(table.beforeFrbr, table.afterFrbr),
]);
