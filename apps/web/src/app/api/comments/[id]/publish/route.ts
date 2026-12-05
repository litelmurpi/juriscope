import { and, eq, sql } from "drizzle-orm";
import { comments } from "@/db/schema";
import { commentPublishRequestSchema, idSchema } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { ownedComment } from "@/lib/workspace/participation";
import { serializeComment } from "@/lib/workspace/storage";

export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);
    const input = await parseJson(request, commentPublishRequestSchema);
    if (input instanceof Response) return input;

    const [published] = await db.update(comments).set({
      status: "published", publishedAt: sql`now()`, updatedAt: sql`now()`,
    }).where(and(ownedComment(id, ownerId), eq(comments.status, "draft"))).returning();
    if (published) return workspaceJson(serializeComment(published));

    const [existing] = await db.select().from(comments).where(and(ownedComment(id, ownerId), eq(comments.status, "published")));
    return existing ? workspaceJson(serializeComment(existing)) : workspaceError("not_found", 404);
  });
}
