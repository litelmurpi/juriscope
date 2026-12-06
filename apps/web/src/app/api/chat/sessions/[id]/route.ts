import { and, asc, eq } from "drizzle-orm";
import { chatMessages, chatSessions } from "@/db/schema";
import { idSchema, type ChatDetailResponse } from "@/lib/workspace/contract";
import { withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { serializeChatMessage, serializeChatSession } from "@/lib/workspace/storage";

export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);

    const [session] = await db.select().from(chatSessions).where(and(
      eq(chatSessions.id, id), eq(chatSessions.ownerId, ownerId),
    ));
    if (!session) return workspaceError("not_found", 404);

    const messages = await db.select().from(chatMessages).where(and(
      eq(chatMessages.sessionId, session.id), eq(chatMessages.ownerId, ownerId),
    )).orderBy(asc(chatMessages.createdAt), asc(chatMessages.id));
    return workspaceJson<ChatDetailResponse>({
      session: serializeChatSession(session),
      messages: messages.map(serializeChatMessage),
    });
  });
}
