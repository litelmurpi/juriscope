import { uploads } from "@/db/schema";
import { uploadCreateRequestSchema } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { ownedUpload, serializeUpload, workspaceRecordId } from "@/lib/workspace/storage";

export function POST(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const input = await parseJson(request, uploadCreateRequestSchema);
    if (input instanceof Response) return input;

    const id = workspaceRecordId(ownerId, "upload", input.id);
    const [added] = await db.insert(uploads).values({ ...input, id, ownerId }).onConflictDoNothing({ target: uploads.id }).returning();
    if (added) return workspaceJson(serializeUpload(added), 201);

    const [existing] = await db.select().from(uploads).where(ownedUpload(id, ownerId));
    return existing ? workspaceJson(serializeUpload(existing)) : workspaceError("not_found", 404);
  });
}
