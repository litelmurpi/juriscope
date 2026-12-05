import { and, desc, eq, sql } from "drizzle-orm";
import { collectionItems, comparisons, uploads } from "@/db/schema";
import { collectionCreateRequestSchema, collectionQuerySchema, type CollectionListResponse } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { comparisonHref, ownedComparison, ownedUpload, serializeCollectionItem, uploadHref } from "@/lib/workspace/storage";

export function GET(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const params = new URL(request.url).searchParams;
    const parsed = collectionQuerySchema.safeParse({ q: params.get("q") ?? undefined, kind: params.get("kind") ?? undefined });
    if (!parsed.success) return workspaceError("invalid_request", 400);

    const { q, kind } = parsed.data;
    const rows = await db.select().from(collectionItems).where(and(
      eq(collectionItems.ownerId, ownerId),
      kind ? eq(collectionItems.kind, kind) : undefined,
      q ? sql`position(lower(${q}) in lower(concat_ws(' ', ${collectionItems.title}, ${collectionItems.subtitle}))) > 0` : undefined,
    )).orderBy(desc(collectionItems.createdAt), desc(collectionItems.id));
    return workspaceJson<CollectionListResponse>({ items: rows.map(serializeCollectionItem) });
  });
}

export function POST(request: Request) {
  return withUser(request, async (db, ownerId) => {
    const input = await parseJson(request, collectionCreateRequestSchema);
    if (input instanceof Response) return input;

    const values = { ownerId, kind: input.kind, title: input.title, subtitle: input.subtitle };
    let target;
    let targetFilter;
    if (input.kind === "regulation") {
      const frbr = "/" + input.frbr.replace(/^\//, "").toLowerCase();
      target = { frbr, href: "/regulasi" + frbr };
      targetFilter = eq(collectionItems.frbr, frbr);
    } else if (input.kind === "document") {
      const [upload] = await db.select({ id: uploads.id }).from(uploads).where(ownedUpload(input.refId, ownerId));
      if (!upload) return workspaceError("not_found", 404);
      target = { uploadId: upload.id, href: uploadHref(upload.id) };
      targetFilter = eq(collectionItems.uploadId, upload.id);
    } else {
      const [comparison] = await db.select({ id: comparisons.id }).from(comparisons).where(ownedComparison(input.refId, ownerId));
      if (!comparison) return workspaceError("not_found", 404);
      target = { comparisonId: comparison.id, href: comparisonHref(comparison.id) };
      targetFilter = eq(collectionItems.comparisonId, comparison.id);
    }

    const [added] = await db.insert(collectionItems).values({ ...values, ...target }).onConflictDoNothing().returning();
    if (added) return workspaceJson(serializeCollectionItem(added), 201);

    const [existing] = await db.select().from(collectionItems).where(and(
      eq(collectionItems.ownerId, ownerId), eq(collectionItems.kind, input.kind), targetFilter,
    ));
    return existing ? workspaceJson(serializeCollectionItem(existing)) : workspaceError("not_found", 404);
  });
}
