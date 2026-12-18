import { uploads } from "@/db/schema";
import { idSchema } from "@/lib/workspace/contract";
import { withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { ownedUpload, serializeUpload } from "@/lib/workspace/storage";

export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);

    const [row] = await db.select().from(uploads).where(ownedUpload(id, ownerId));
    return row ? workspaceJson(serializeUpload(row)) : workspaceError("not_found", 404);
  });
}
