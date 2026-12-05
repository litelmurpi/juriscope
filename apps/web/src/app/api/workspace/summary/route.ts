import { count, desc, eq } from "drizzle-orm";
import { chatSessions, collectionItems, comments, comparisons } from "@/db/schema";
import { analyzeComparison } from "@/lib/workspace/analysis";
import { type WorkspaceSummaryResponse } from "@/lib/workspace/contract";
import { withUser, workspaceJson } from "@/lib/workspace/http";
import { serializeCollectionItem, serializeComment, serializeComparison } from "@/lib/workspace/storage";

export function GET(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const [[last], [collection], recentCollection, recentActivity, [lastChat]] = await Promise.all([
      db.select().from(comparisons).where(eq(comparisons.ownerId, ownerId))
        .orderBy(desc(comparisons.updatedAt), desc(comparisons.id)).limit(1),
      db.select({ count: count() }).from(collectionItems).where(eq(collectionItems.ownerId, ownerId)),
      db.select().from(collectionItems).where(eq(collectionItems.ownerId, ownerId))
        .orderBy(desc(collectionItems.createdAt), desc(collectionItems.id)).limit(5),
      db.select().from(comments).where(eq(comments.ownerId, ownerId))
        .orderBy(desc(comments.updatedAt), desc(comments.id)).limit(5),
      db.select({ id: chatSessions.id, title: chatSessions.title }).from(chatSessions)
        .where(eq(chatSessions.ownerId, ownerId)).orderBy(desc(chatSessions.updatedAt), desc(chatSessions.id)).limit(1),
    ]);

    let lastComparison: WorkspaceSummaryResponse["lastComparison"] = null;
    if (last) {
      const { oldText, newText, ...comparison } = serializeComparison(last);
      const { units } = analyzeComparison(oldText, newText);
      const preview = units.filter((unit) => unit.changeType !== "unchanged")
        .flatMap((unit) => unit.segments.filter((segment) => segment.type !== "equal"))
        .slice(0, 6).map(({ type, value }) => ({ type, value: value.slice(0, 160) }));
      lastComparison = { ...comparison, preview };
    }

    return workspaceJson<WorkspaceSummaryResponse>({
      lastComparison,
      collectionCount: collection?.count ?? 0,
      recentCollection: recentCollection.map(serializeCollectionItem),
      recentActivity: recentActivity.map(serializeComment),
      lastChat: lastChat ?? null,
    });
  });
}
