import { eq, sql } from "drizzle-orm";
import { users } from "@/db/schema";
import { commentToggleVoteResponseSchema, idSchema } from "@/lib/workspace/contract";
import { withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";

export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);
    const [row] = await db.select({
      vote: sql<unknown>`toggle_comment_vote(${id}::uuid, ${ownerId}::uuid)`,
    }).from(users).where(eq(users.id, ownerId));
    if (!row?.vote) return workspaceError("not_found", 404);
    return workspaceJson(commentToggleVoteResponseSchema.parse(row.vote));
  });
}
