import { sql } from "drizzle-orm";
import { collectionItems, comparisons } from "@/db/schema";
import { analyzeComparison } from "@/lib/workspace/analysis";
import { comparisonUpdateRequestSchema, idSchema, type ComparisonDetailResponse } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { ownedComparison, serializeComparison } from "@/lib/workspace/storage";

type RouteContext = { params: Promise<{ id: string }> };

export function GET(request: Request, context: RouteContext) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);

    const [row] = await db.select().from(comparisons).where(ownedComparison(id, ownerId));
    if (!row) return workspaceError("not_found", 404);
    return workspaceJson<ComparisonDetailResponse>({
      comparison: serializeComparison(row),
      analysis: analyzeComparison(row.oldText, row.newText),
    });
  });
}

export function PATCH(request: Request, context: RouteContext) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);
    const input = await parseJson(request, comparisonUpdateRequestSchema);
    if (input instanceof Response) return input;

    await db.execute(sql`
      with renamed as (
        update ${comparisons}
        set title = coalesce(${input.title ?? null}, title),
            old_label = coalesce(${input.oldLabel ?? null}, old_label),
            new_label = coalesce(${input.newLabel ?? null}, new_label),
            updated_at = now()
        where ${ownedComparison(id, ownerId)}
        returning id, title
      )
      update ${collectionItems} set title = renamed.title
      from renamed where ${collectionItems.ownerId} = ${ownerId}
        and ${collectionItems.comparisonId} = renamed.id and ${collectionItems.kind} = 'comparison'
        and ${input.title !== undefined}
    `);

    const [row] = await db.select().from(comparisons).where(ownedComparison(id, ownerId));
    if (!row) return workspaceError("not_found", 404);
    return workspaceJson(serializeComparison(row));
  });
}

export function DELETE(request: Request, context: RouteContext) {
  return withUser(request, async (db, ownerId) => {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return workspaceError("not_found", 404);
    const [deleted] = await db.delete(comparisons).where(ownedComparison(id, ownerId)).returning();
    return deleted ? workspaceJson({ success: true }) : workspaceError("not_found", 404);
  });
}
