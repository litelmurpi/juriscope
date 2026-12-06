import { and, eq } from "drizzle-orm";
import { collectionItems } from "@/db/schema";
import { idSchema } from "@/lib/workspace/contract";
import { withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";

export function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);

    const [deleted] = await db.delete(collectionItems).where(and(
      eq(collectionItems.ownerId, ownerId), eq(collectionItems.id, id),
    )).returning();
    return deleted ? workspaceJson({ success: true }) : workspaceError("not_found", 404);
  });
}
