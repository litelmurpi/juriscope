import { uploads } from "@/db/schema";
import { uploadCreateRequestSchema } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { ownedUpload, serializeUpload } from "@/lib/workspace/storage";

export function POST(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const input = await parseJson(request, uploadCreateRequestSchema);
    if (input instanceof Response) return input;

    const [added] = await db.insert(uploads).values({ ...input, ownerId }).onConflictDoNothing({ target: uploads.id }).returning();
    if (added) return workspaceJson(serializeUpload(added), 201);

    if (!input.id) return workspaceError("internal_error", 500);
    const [existing] = await db.select().from(uploads).where(ownedUpload(input.id, ownerId));
    return existing ? workspaceJson(serializeUpload(existing)) : workspaceError("not_found", 404);
  });
}
