import { withUser, workspaceJson } from "@/lib/workspace/http";
import { getWorkspaceActivity } from "@/lib/workspace/storage";

export function GET(request: Request) {
  return withUser(request, async (db, ownerId) => workspaceJson({ items: await getWorkspaceActivity(db, ownerId) }));
}
