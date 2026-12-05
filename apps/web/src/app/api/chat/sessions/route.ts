import { chatSessions, comparisons } from "@/db/schema";
import { analyzeComparison } from "@/lib/workspace/analysis";
import { chatCreateRequestSchema } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { ownedComparison, serializeChatSession } from "@/lib/workspace/storage";

export function POST(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const input = await parseJson(request, chatCreateRequestSchema);
    if (input instanceof Response) return input;

    const { context } = input;
    if (context.kind === "comparison") {
      const [comparison] = await db.select({ oldText: comparisons.oldText, newText: comparisons.newText })
        .from(comparisons).where(ownedComparison(context.comparisonId, ownerId));
      if (!comparison) return workspaceError("not_found", 404);
      if (context.unitId && !analyzeComparison(comparison.oldText, comparison.newText).units.some((unit) => unit.id === context.unitId)) {
        return workspaceError("not_found", 404);
      }
    }

    const [session] = await db.insert(chatSessions).values({ ...input, ownerId }).returning();
    return session ? workspaceJson(serializeChatSession(session), 201) : workspaceError("internal_error", 500);
  });
}
