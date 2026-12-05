import { desc, eq } from "drizzle-orm";
import { comments } from "@/db/schema";
import { type ActivityResponse } from "@/lib/workspace/contract";
import { withUser, workspaceJson } from "@/lib/workspace/http";
import { serializeComment } from "@/lib/workspace/storage";

export function GET(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const rows = await db.select().from(comments).where(eq(comments.ownerId, ownerId))
      .orderBy(desc(comments.updatedAt), desc(comments.id));
    return workspaceJson<ActivityResponse>({ items: rows.map(serializeComment) });
  });
}
