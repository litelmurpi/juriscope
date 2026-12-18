import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { comments, users } from "@/db/schema";
import { resolveOfficialArticle } from "@/lib/workspace/article-source";
import { commentCreateRequestSchema, commentQuerySchema } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { cleanComment, getCommentThread, plainText } from "@/lib/workspace/participation";
import { serializeComment } from "@/lib/workspace/storage";

export async function GET(request: Request) {
  const parsed = commentQuerySchema.safeParse({ target: new URL(request.url).searchParams.get("target") });
  if (!parsed.success) return workspaceError("invalid_request", 400);
  const db = getDb();
  if (!db) return workspaceError("storage_unavailable", 503);
  try {
    return workspaceJson(await getCommentThread(db, parsed.data.target));
  } catch {
    return workspaceError("internal_error", 500);
  }
}

export function POST(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const input = await parseJson(request, commentCreateRequestSchema);
    if (input instanceof Response) return input;
    const fields = cleanComment(input);
    if (fields instanceof Response) return fields;

    const article = await resolveOfficialArticle(input.target);
    if (article instanceof Response) return article;
    const [author] = await db.select({ name: users.name }).from(users).where(eq(users.id, ownerId));
    if (!author) return workspaceError("auth_required", 401);
    const [created] = await db.select({
      id: sql<string | null>`create_comment_draft(${ownerId}::uuid, ${article.ref}, ${article.href},
        ${plainText(author.name) || "Warga Juriscope"}, ${input.stance}::comment_stance, ${fields.body}, ${fields.proposedText ?? null})`,
    }).from(users).where(eq(users.id, ownerId));
    if (!created?.id) return workspaceError("rate_limited", 429);

    const [draft] = await db.select().from(comments).where(eq(comments.id, created.id));
    return draft ? workspaceJson(serializeComment(draft), 201) : workspaceError("internal_error", 500);
  });
}
