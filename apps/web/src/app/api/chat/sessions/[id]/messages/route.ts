import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { chatMessages, chatSessions } from "@/db/schema";
import {
  checkedCitations, evidenceSchema, excerptCitations, fallbackNotice, generateGrounded, readingNotice, summarizeSources,
} from "@/lib/ai";
import { resolveChatContext } from "@/lib/workspace/chat";
import { chatMessageRequestSchema, idSchema, type ChatAnswerMetadata, type chatMessageResponseSchema } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { serializeChatMessage } from "@/lib/workspace/storage";

const generatedAnswerSchema = z.object({ answer: z.string().trim().min(1).max(3000), evidence: evidenceSchema });

export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);
    const ownedSession = and(eq(chatSessions.id, id), eq(chatSessions.ownerId, ownerId));
    const [session] = await db.select().from(chatSessions).where(ownedSession);
    if (!session) return workspaceError("not_found", 404);
    const input = await parseJson(request, chatMessageRequestSchema);
    if (input instanceof Response) return input;

    const resolved = await resolveChatContext(db, ownerId, session.context);
    const sources = resolved instanceof Response ? [] : resolved.sources;
    const output = await generateGrounded(generatedAnswerSchema,
      "Isi answer dengan penjelasan ringkas yang menjawab pertanyaan dan evidence dengan kutipan pendukung.",
      sources, { question: input.content });
    const checked = output && checkedCitations(sources, output.evidence);
    const metadata: ChatAnswerMetadata = checked
      ? { mode: "ai", citations: checked }
      : { mode: "fallback", citations: excerptCitations(sources) };
    const { summary, risks } = summarizeSources(sources, session.context.kind === "comparison");
    const answer = checked && output
      ? output.answer + "\n\n" + readingNotice
      : [sources.length ? fallbackNotice : "Konteks yang dipilih sedang tidak tersedia.", summary,
        ...risks.map(({ message }) => message), readingNotice].join("\n\n");
    const userMessageId = randomUUID();
    const assistantMessageId = randomUUID();

    // Store both turns and update dashboard recency in the same statement.
    await db.execute(sql`
      with touched as (
        update ${chatSessions} set updated_at = greatest(clock_timestamp(), updated_at + interval '2 microseconds')
        where ${ownedSession}
        returning id, owner_id, updated_at
      )
      insert into ${chatMessages} (id, owner_id, session_id, role, content, answer, created_at)
      select ${userMessageId}::uuid, owner_id, id, 'user'::chat_message_role, ${input.content}, null, updated_at from touched
      union all
      select ${assistantMessageId}::uuid, owner_id, id, 'assistant'::chat_message_role, ${answer},
        ${JSON.stringify(metadata)}::jsonb, updated_at + interval '1 microsecond' from touched
    `);
    const [message] = await db.select().from(chatMessages)
      .where(and(eq(chatMessages.id, assistantMessageId), eq(chatMessages.ownerId, ownerId)));
    return message
      ? workspaceJson<z.infer<typeof chatMessageResponseSchema>>({ ...metadata, message: serializeChatMessage(message) })
      : workspaceError("not_found", 404);
  });
}
