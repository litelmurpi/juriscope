import { boolean, customType, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { OfficialOutlineItem } from "../../lib/official-document/types";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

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
