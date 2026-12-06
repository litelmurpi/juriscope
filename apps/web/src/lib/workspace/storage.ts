import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, isNull, sql } from "drizzle-orm";
import { type getDb } from "@/db";
import { chatMessages, chatSessions, collectionItems, comments, comparisons, uploads } from "@/db/schema";
import { analyzeComparison } from "./analysis";
import type {
  ChatDetailResponse, ChatMessage, ChatSession, CollectionItem, CollectionQuery, Comment, Comparison,
  ComparisonDetailResponse, Upload, WorkspaceSummaryResponse,
} from "./contract";

export type WorkspaceDb = NonNullable<ReturnType<typeof getDb>>;

export const ownedComparison = (id: string, ownerId: string) =>
  and(eq(comparisons.id, id), eq(comparisons.ownerId, ownerId));
export const ownedUpload = (id: string, ownerId: string) =>
  and(eq(uploads.id, id), eq(uploads.ownerId, ownerId));

export function workspaceRecordId(ownerId: string, kind: "comparison" | "upload", requestId?: string) {
  if (!requestId) return randomUUID();

  // Scope client retry keys to an account so they cannot probe IDs from another account.
  const hex = createHash("sha256").update(ownerId + ":" + kind + ":" + requestId.toLowerCase()).digest("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), "8" + hex.slice(13, 16), "8" + hex.slice(17, 20), hex.slice(20, 32)].join("-");
}

export const comparisonHref = (id: string) => "/bandingkan/" + id;
export const uploadHref = (id: string) => "/bandingkan?upload=" + id;

export function serializeComparison(row: typeof comparisons.$inferSelect): Comparison {
  const { ownerId: _owner, regulationRef, createdAt, updatedAt, ...comparison } = row;
  return {
    ...comparison,
    regulationRef: regulationRef ?? undefined,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export function serializeCollectionItem(row: typeof collectionItems.$inferSelect): CollectionItem {
  const { id, kind, comparisonId, uploadId, frbr, title, subtitle, href, createdAt } = row;
  return {
    id, kind, title, href, refId: comparisonId ?? uploadId ?? undefined,
    frbr: frbr ?? undefined, subtitle: subtitle ?? undefined, createdAt: createdAt.toISOString(),
  };
}

export function serializeUpload(row: typeof uploads.$inferSelect): Upload {
  const { id, filename, sizeBytes, extractedText, createdAt } = row;
  return { id, filename, sizeBytes, extractedText, createdAt: createdAt.toISOString() };
}

export function serializeComment(row: typeof comments.$inferSelect): Comment {
  const { ownerId: _owner, deletedAt: _deleted, proposedText, publishedAt, createdAt, updatedAt, ...comment } = row;
  return {
    ...comment, proposedText: proposedText ?? undefined, publishedAt: publishedAt?.toISOString() ?? null,
    createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString(),
  };
}

export function serializeChatSession(row: typeof chatSessions.$inferSelect): ChatSession {
  return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}

export function serializeChatMessage(row: typeof chatMessages.$inferSelect): ChatMessage {
  const { answer, createdAt, ...message } = row;
  return { ...message, ...answer, createdAt: createdAt.toISOString() };
}

export async function getWorkspaceSummary(db: WorkspaceDb, ownerId: string): Promise<WorkspaceSummaryResponse> {
  const [[last], [collection], recentCollection, recentActivity, [lastChat]] = await Promise.all([
    db.select().from(comparisons).where(eq(comparisons.ownerId, ownerId))
      .orderBy(desc(comparisons.updatedAt), desc(comparisons.id)).limit(1),
    db.select({ count: count() }).from(collectionItems).where(eq(collectionItems.ownerId, ownerId)),
    db.select().from(collectionItems).where(eq(collectionItems.ownerId, ownerId))
      .orderBy(desc(collectionItems.createdAt), desc(collectionItems.id)).limit(5),
    activityQuery(db, ownerId).limit(5),
    db.select({ id: chatSessions.id, title: chatSessions.title }).from(chatSessions)
      .where(eq(chatSessions.ownerId, ownerId)).orderBy(desc(chatSessions.updatedAt), desc(chatSessions.id)).limit(1),
  ]);

  let lastComparison: WorkspaceSummaryResponse["lastComparison"] = null;
  if (last) {
    const { oldText, newText, ...comparison } = serializeComparison(last);
    const { units } = analyzeComparison(oldText, newText);
    const preview = units.filter((unit) => unit.changeType !== "unchanged")
      .flatMap((unit) => unit.segments.filter((segment) => segment.type !== "equal"))
      .slice(0, 6).map(({ type, value }) => ({ type, value: value.slice(0, 160) }));
    lastComparison = { ...comparison, preview };
  }

  return {
    lastComparison,
    collectionCount: collection?.count ?? 0,
    recentCollection: recentCollection.map(serializeCollectionItem),
    recentActivity: recentActivity.map(serializeComment),
    lastChat: lastChat ?? null,
  };
}

export async function getWorkspaceCollection(db: WorkspaceDb, ownerId: string, { q, kind }: CollectionQuery) {
  const rows = await db.select().from(collectionItems).where(and(
    eq(collectionItems.ownerId, ownerId),
    kind ? eq(collectionItems.kind, kind) : undefined,
    q ? sql`position(lower(${q}) in lower(concat_ws(' ', ${collectionItems.title}, ${collectionItems.subtitle}))) > 0` : undefined,
  )).orderBy(desc(collectionItems.createdAt), desc(collectionItems.id));
  return rows.map(serializeCollectionItem);
}

function activityQuery(db: WorkspaceDb, ownerId: string) {
  return db.select().from(comments).where(and(eq(comments.ownerId, ownerId), isNull(comments.deletedAt)))
    .orderBy(desc(comments.updatedAt), desc(comments.id));
}

export async function getWorkspaceActivity(db: WorkspaceDb, ownerId: string) {
  return (await activityQuery(db, ownerId)).map(serializeComment);
}

export async function getWorkspaceComparison(db: WorkspaceDb, ownerId: string, id: string): Promise<ComparisonDetailResponse | null> {
  const [row] = await db.select().from(comparisons).where(ownedComparison(id, ownerId));
  if (!row) return null;
  return {
    comparison: serializeComparison(row),
    analysis: analyzeComparison(row.oldText, row.newText),
  };
}

export async function getWorkspaceChatSessions(db: WorkspaceDb, ownerId: string): Promise<ChatSession[]> {
  const rows = await db.select().from(chatSessions).where(eq(chatSessions.ownerId, ownerId))
    .orderBy(desc(chatSessions.updatedAt), desc(chatSessions.id));
  return rows.map(serializeChatSession);
}

export async function getWorkspaceChatDetail(db: WorkspaceDb, ownerId: string, id: string): Promise<ChatDetailResponse | null> {
  const [session] = await db.select().from(chatSessions).where(and(eq(chatSessions.id, id), eq(chatSessions.ownerId, ownerId)));
  if (!session) return null;
  const messages = await db.select().from(chatMessages).where(and(eq(chatMessages.sessionId, session.id), eq(chatMessages.ownerId, ownerId)))
    .orderBy(asc(chatMessages.createdAt), asc(chatMessages.id));
  return {
    session: serializeChatSession(session),
    messages: messages.map(serializeChatMessage),
  };
}
