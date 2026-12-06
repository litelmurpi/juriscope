import { and, eq } from "drizzle-orm";
import { comments } from "@/db/schema";
import { commentUpdateRequestSchema, idSchema } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { cleanComment, ownedComment } from "@/lib/workspace/participation";
import { serializeComment } from "@/lib/workspace/storage";

export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);
    const input = await parseJson(request, commentUpdateRequestSchema);
    if (input instanceof Response) return input;
    const fields = cleanComment(input);
    if (fields instanceof Response) return fields;

    const [draft] = await db.update(comments).set({ ...fields, updatedAt: new Date() })
      .where(and(ownedComment(id, ownerId), eq(comments.status, "draft"))).returning();
    return draft ? workspaceJson(serializeComment(draft)) : workspaceError("not_found", 404);
  });
}

export function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);
    const [draft] = await db.update(comments)
      .set({ body: "", authorName: "", proposedText: null, deletedAt: new Date() })
      .where(and(ownedComment(id, ownerId), eq(comments.status, "draft"))).returning();
    return draft ? workspaceJson({ success: true }) : workspaceError("not_found", 404);
  });
}
