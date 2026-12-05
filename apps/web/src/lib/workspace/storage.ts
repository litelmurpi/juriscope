import "server-only";

import { and, eq } from "drizzle-orm";
import { chatMessages, chatSessions, collectionItems, comments, comparisons, uploads } from "@/db/schema";
import { type ChatMessage, type ChatSession, type CollectionItem, type Comment, type Comparison, type Upload } from "./contract";

export const ownedComparison = (id: string, ownerId: string) =>
  and(eq(comparisons.id, id), eq(comparisons.ownerId, ownerId));
export const ownedUpload = (id: string, ownerId: string) =>
  and(eq(uploads.id, id), eq(uploads.ownerId, ownerId));

export const comparisonHref = (id: string) => "/sandbox?comparison=" + id;
export const uploadHref = (id: string) => "/sandbox?upload=" + id;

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
  const { ownerId: _owner, proposedText, publishedAt, createdAt, updatedAt, ...comment } = row;
  return {
    ...comment, proposedText: proposedText ?? undefined, publishedAt: publishedAt?.toISOString() ?? null,
    createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString(),
  };
}

export function serializeChatSession(row: typeof chatSessions.$inferSelect): ChatSession {
  return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}

export function serializeChatMessage(row: typeof chatMessages.$inferSelect): ChatMessage {
  return { ...row, createdAt: row.createdAt.toISOString() };
}
