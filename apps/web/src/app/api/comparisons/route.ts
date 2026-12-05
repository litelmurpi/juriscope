import { desc, eq, sql } from "drizzle-orm";
import { collectionItems, comparisons } from "@/db/schema";
import { analyzeComparison } from "@/lib/workspace/analysis";
import { comparisonCreateRequestSchema, type ComparisonDetailResponse, type ComparisonListResponse } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { comparisonHref, ownedComparison, serializeComparison, workspaceRecordId } from "@/lib/workspace/storage";

export function GET(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const rows = await db.select().from(comparisons).where(eq(comparisons.ownerId, ownerId))
      .orderBy(desc(comparisons.updatedAt), desc(comparisons.id));
    return workspaceJson<ComparisonListResponse>({ items: rows.map(serializeComparison) });
  });
}

export function POST(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const input = await parseJson(request, comparisonCreateRequestSchema);
    if (input instanceof Response) return input;

    const id = workspaceRecordId(ownerId, "comparison", input.id);
    const { title, source, oldLabel, newLabel, oldText, newText, regulationRef } = input;
    const analysis = analyzeComparison(oldText, newText);

    // Both records commit together, including when using the Neon HTTP driver.
    await db.execute(sql`
      with saved as (
        insert into ${comparisons} (id, owner_id, title, source, old_label, new_label, old_text, new_text, regulation_ref, stats)
        values (${id}, ${ownerId}, ${title}, ${source}, ${oldLabel}, ${newLabel}, ${oldText}, ${newText},
                ${regulationRef ?? null}, ${JSON.stringify(analysis.stats)}::jsonb)
        on conflict (id) do nothing
        returning id, owner_id, title
      )
      insert into ${collectionItems} (owner_id, kind, comparison_id, title, href)
      select owner_id, 'comparison', id, title, ${comparisonHref(id)} from saved
    `);

    const [row] = await db.select().from(comparisons).where(ownedComparison(id, ownerId));
    if (!row) return workspaceError("not_found", 404);
    const savedAnalysis = row.oldText === oldText && row.newText === newText
      ? analysis : analyzeComparison(row.oldText, row.newText);
    return workspaceJson<ComparisonDetailResponse>({ comparison: serializeComparison(row), analysis: savedAnalysis }, 201);
  });
}
