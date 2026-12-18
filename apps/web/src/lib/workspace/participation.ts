import "server-only";

import { clusterByTopic } from "@juriscope/legal-engine";
import { and, desc, eq, isNull } from "drizzle-orm";
import { comments } from "@/db/schema";
import { readableKeywords } from "@/lib/regulation-search";
import type { z } from "zod";
import { commentThreadResponseSchema, commentUpdateRequestSchema } from "./contract";
import { workspaceError } from "./http";
import { serializeComment, type WorkspaceDb } from "./storage";

export function plainText(value: string) {
  return value.normalize("NFKC").replace(/<[^>]*>/g, "").replace(/[<>\p{Cc}\p{Cf}]/gu, (char) =>
    char === "\n" || char === "\t" ? char : "").trim();
}

export function cleanComment(input: z.infer<typeof commentUpdateRequestSchema>) {
  const body = input.body === undefined ? undefined : plainText(input.body);
  const proposedText = input.proposed_text === undefined ? undefined : plainText(input.proposed_text ?? "") || null;
  if (body !== undefined && (body.length < 10 || body.length > 1500) || (proposedText?.length ?? 0) > 1500) {
    return workspaceError("invalid_request", 400);
  }
  // shortcut: literal profanity and promotion rules, expand with a reviewed moderation list when available.
  const prohibited = /\b(?:anjing|bangsat|bajingan|goblok|kontol|memek|tolol|judi online|slot gacor)\b|(?:https?:\/\/|www\.|javascript:)/i;
  if (prohibited.test(body ?? "") || prohibited.test(proposedText ?? "")) {
    return workspaceError("prohibited_content", 400);
  }
  return { body, proposedText, stance: input.stance };
}

export function ownedComment(id: string, ownerId: string) {
  return and(eq(comments.id, id), eq(comments.ownerId, ownerId), isNull(comments.deletedAt));
}

export async function getCommentThread(db: WorkspaceDb, target: string): Promise<z.infer<typeof commentThreadResponseSchema>> {
  const limit = 200;
  const rows = await db.select().from(comments)
    .where(and(eq(comments.articleId, target), eq(comments.status, "published")))
    .orderBy(desc(comments.publishedAt), desc(comments.id)).limit(limit + 1);
  const items = rows.slice(0, limit).map((row) => ({ ...serializeComment(row), status: "published" as const }));
  const clusters = clusterByTopic(items.map(({ body }) => body)).map(({ keywords, members }) => ({
    keywords: readableKeywords(keywords), commentIds: members.map((index) => items[index].id), excerpt: items[members[0]].body.slice(0, 240),
  }));
  return { items, clusters, hasMore: rows.length > limit };
}
