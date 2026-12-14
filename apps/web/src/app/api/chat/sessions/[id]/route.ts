import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { chatMessages, chatSessions } from "@/db/schema";
import { idSchema, type ChatDetailResponse } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { serializeChatMessage, serializeChatSession } from "@/lib/workspace/storage";

type RouteContext = { params: Promise<{ id: string }> };

const renameSchema = z.object({ title: z.string().trim().min(1).max(120) });

export function GET(request: Request, context: RouteContext) {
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

export function PATCH(request: Request, context: RouteContext) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);

    const input = await parseJson(request, renameSchema);
    if (input instanceof Response) return input;

    const [updated] = await db.update(chatSessions)
      .set({ title: input.title, updatedAt: new Date() })
      .where(and(eq(chatSessions.id, id), eq(chatSessions.ownerId, ownerId)))
      .returning();
    return updated ? workspaceJson(serializeChatSession(updated)) : workspaceError("not_found", 404);
  });
}

export function DELETE(request: Request, context: RouteContext) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);

    const [session] = await db.select({ id: chatSessions.id }).from(chatSessions).where(and(
      eq(chatSessions.id, id), eq(chatSessions.ownerId, ownerId),
    ));
    if (!session) return workspaceError("not_found", 404);

    // ponytail: two statements, no transaction (neon-http); FK cascade also removes messages if the second step runs alone.
    await db.delete(chatMessages).where(and(eq(chatMessages.sessionId, id), eq(chatMessages.ownerId, ownerId)));
    await db.delete(chatSessions).where(and(eq(chatSessions.id, id), eq(chatSessions.ownerId, ownerId)));
    return workspaceJson({ deleted: true, id });
  });
}
