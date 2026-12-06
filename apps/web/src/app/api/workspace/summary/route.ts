import { withUser, workspaceJson } from "@/lib/workspace/http";
import { getWorkspaceSummary } from "@/lib/workspace/storage";

export function GET(request: Request) {
  return withUser(request, async (db, ownerId) => workspaceJson(await getWorkspaceSummary(db, ownerId)));
}
