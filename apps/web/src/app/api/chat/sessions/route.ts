import { chatSessions } from "@/db/schema";
import { resolveChatContext } from "@/lib/workspace/chat";
import { chatStartRequestSchema } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { serializeChatSession } from "@/lib/workspace/storage";

export function POST(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const input = await parseJson(request, chatStartRequestSchema);
    if (input instanceof Response) return input;

    const { context } = input;
    const resolved = "ref" in context || context.kind === "comparison"
      ? await resolveChatContext(db, ownerId, context) : undefined;
    if (resolved instanceof Response) return resolved;

    const [session] = await db.insert(chatSessions).values({
      ownerId, context, title: input.title ?? resolved?.title ?? "Asisten hukum",
    }).returning();
    return session ? workspaceJson(serializeChatSession(session), 201) : workspaceError("internal_error", 500);
  });
}
