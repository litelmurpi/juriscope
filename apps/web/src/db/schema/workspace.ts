import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { CachedAiExplanation, ChatAnswerMetadata, ChatContext, ComparisonStats } from "@/lib/workspace/contract";
import { users } from "./auth";

export const comparisonSource = pgEnum("comparison_source", ["paste", "pdf", "regulation"]);
export const collectionKind = pgEnum("collection_kind", ["regulation", "document", "comparison", "saved_result"]);
export const commentStatus = pgEnum("comment_status", ["draft", "published"]);
export const commentStance = pgEnum("comment_stance", ["support", "oppose", "suggestion"]);
export const chatMessageRole = pgEnum("chat_message_role", ["user", "assistant"]);

const owner = () => uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" });
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const comparisons = pgTable("comparisons", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: owner(),
  title: text("title").notNull(),
  source: comparisonSource("source").notNull(),
  oldLabel: text("old_label").notNull(),
  newLabel: text("new_label").notNull(),
  oldText: text("old_text").notNull(),
  newText: text("new_text").notNull(),
  regulationRef: text("regulation_ref"),
  stats: jsonb("stats").$type<ComparisonStats>().notNull(),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  index("comparisons_owner_updated_idx").on(t.ownerId, t.updatedAt.desc()),
  unique("comparisons_owner_id_unique").on(t.ownerId, t.id),
  check("comparisons_regulation_ref_check", sql`(${t.source} = 'regulation') = (${t.regulationRef} is not null)`),
]);

export const uploads = pgTable("uploads", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: owner(),
  filename: text("filename").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  extractedText: text("extracted_text").notNull(),
  createdAt: created(),
}, (t) => [unique("uploads_owner_id_unique").on(t.ownerId, t.id)]);

export const collectionItems = pgTable("collection_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: owner(),
  kind: collectionKind("kind").notNull(),
  comparisonId: uuid("comparison_id"),
  uploadId: uuid("upload_id"),
  frbr: text("frbr"),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  href: text("href").notNull(),
  createdAt: created(),
}, (t) => [
  index("collection_items_owner_created_idx").on(t.ownerId, t.createdAt.desc()),
  unique("collection_items_owner_comparison_unique").on(t.ownerId, t.kind, t.comparisonId),
  unique("collection_items_owner_upload_unique").on(t.ownerId, t.uploadId),
  unique("collection_items_owner_frbr_unique").on(t.ownerId, t.frbr),
  foreignKey({
    name: "collection_items_owner_comparison_fk",
    columns: [t.ownerId, t.comparisonId],
    foreignColumns: [comparisons.ownerId, comparisons.id],
  }).onDelete("cascade"),
  foreignKey({
    name: "collection_items_owner_upload_fk",
    columns: [t.ownerId, t.uploadId],
    foreignColumns: [uploads.ownerId, uploads.id],
  }).onDelete("cascade"),
  check("collection_items_target_check", sql`
    (${t.kind} = 'regulation' and ${t.frbr} is not null and ${t.comparisonId} is null and ${t.uploadId} is null)
    or (${t.kind} = 'document' and ${t.uploadId} is not null and ${t.comparisonId} is null and ${t.frbr} is null)
    or (${t.kind} in ('comparison', 'saved_result') and ${t.comparisonId} is not null and ${t.uploadId} is null and ${t.frbr} is null)
  `),
]);

export const comments = pgTable("comments", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: owner(),
  articleId: text("article_id").notNull(),
  href: text("href").notNull(),
  authorName: text("author_name").notNull(),
  stance: commentStance("stance").notNull(),
  body: text("body").notNull(),
  proposedText: text("proposed_text"),
  upvotes: integer("upvotes").notNull().default(0),
  status: commentStatus("status").notNull().default("draft"),
  createdAt: created(),
  updatedAt: updated(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  index("comments_owner_updated_idx").on(t.ownerId, t.updatedAt.desc()),
  index("comments_owner_created_idx").on(t.ownerId, t.createdAt.desc()),
  index("comments_article_status_idx").on(t.articleId, t.status),
  check("comments_published_at_check", sql`(${t.status} = 'published') = (${t.publishedAt} is not null)`),
  check("comments_deleted_draft_check", sql`${t.deletedAt} is null or (${t.status} = 'draft' and ${t.body} = '' and ${t.proposedText} is null and ${t.authorName} = '')`),
]);

export const commentVotes = pgTable("comment_votes", {
  id: uuid("id").defaultRandom().primaryKey(),
  commentId: uuid("comment_id").notNull().references(() => comments.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: created(),
}, (t) => [
  unique("comment_votes_comment_user_unique").on(t.commentId, t.userId),
  index("comment_votes_user_id_idx").on(t.userId),
]);

export const chatSessions = pgTable("chat_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: owner(),
  title: text("title").notNull(),
  context: jsonb("context").$type<ChatContext>().notNull(),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  index("chat_sessions_owner_updated_idx").on(t.ownerId, t.updatedAt.desc()),
  unique("chat_sessions_owner_id_unique").on(t.ownerId, t.id),
]);

export const chatMessages = pgTable("chat_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: owner(),
  sessionId: uuid("session_id").notNull(),
  role: chatMessageRole("role").notNull(),
  content: text("content").notNull(),
  answer: jsonb("answer").$type<ChatAnswerMetadata>(),
  createdAt: created(),
}, (t) => [
  index("chat_messages_owner_session_created_idx").on(t.ownerId, t.sessionId, t.createdAt),
  foreignKey({
    name: "chat_messages_owner_session_fk",
    columns: [t.ownerId, t.sessionId],
    foreignColumns: [chatSessions.ownerId, chatSessions.id],
  }).onDelete("cascade"),
]);

export const aiAnalyses = pgTable("ai_analyses", {
  articleId: text("article_id").notNull(),
  persona: text("persona").notNull(),
  contextHash: text("context_hash").notNull(),
  structuredExplanation: jsonb("structured_explanation").$type<CachedAiExplanation>().notNull(),
  cachedAt: timestamp("cached_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("ai_analyses_article_persona_unique").on(t.articleId, t.persona)]);
