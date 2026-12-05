import type { z } from "zod";
import { getDb } from "@/db";
import { excerptCitations, summarizeSources } from "@/lib/ai";
import { resolveArticlePair } from "@/lib/workspace/article-source";
import { rdpuExportQuerySchema, type rdpuExportResponseSchema } from "@/lib/workspace/contract";
import { withUser, workspaceError, workspaceJson } from "@/lib/workspace/http";
import { getCommentThread } from "@/lib/workspace/participation";
import { comparisonHref, getWorkspaceComparison } from "@/lib/workspace/storage";

type ExportData = z.infer<typeof rdpuExportResponseSchema>;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const targets = params.getAll("target");
  const before = params.get("before") ?? undefined;
  const comparisonId = params.get("comparisonId");
  if (comparisonId !== null && (targets.length || before !== undefined)) return workspaceError("invalid_request", 400);
  const query = rdpuExportQuerySchema.safeParse(comparisonId === null ? { targets, before } : { comparisonId });
  if (!query.success) return workspaceError("invalid_request", 400);

  if ("comparisonId" in query.data) {
    const { comparisonId } = query.data;
    return withUser(request, async (db, ownerId) => {
      const detail = await getWorkspaceComparison(db, ownerId, comparisonId);
      if (!detail) return workspaceError("not_found", 404);
      const { comparison, analysis } = detail;
      const href = comparisonHref(comparisonId);
      const articles = prioritize(analysis.units.filter(({ changeType }) => changeType !== "unchanged").map((unit) => ({
        unitId: unit.id, label: unit.label, articleRef: null, href, risks: unit.risks,
        before: unit.changeType === "added" ? null : unit.oldText,
        after: unit.changeType === "removed" ? null : unit.newText,
        clusters: [], proposals: [], hasMoreComments: false, citations: [],
      })));
      return workspaceJson<ExportData>({
        regulation: {
          title: comparison.title, ref: null, status: null, sourceUrl: null,
          beforeLabel: comparison.oldLabel, afterLabel: comparison.newLabel,
        },
        summary: { articleCount: articles.length, riskCount: analysis.stats.riskCount },
        articles,
      });
    });
  }

  try {
    const db = getDb();
    if (!db) return workspaceError("storage_unavailable", 503);
    const { before } = query.data;
    const results = await Promise.all(query.data.targets.map(async (ref) => {
      const source = await resolveArticlePair(ref, before);
      if (source instanceof Response) return source;
      const thread = await getCommentThread(db, ref);
      return { source, thread };
    }));
    const articles: ExportData["articles"] = [];
    let regulation: ExportData["regulation"] | undefined;
    for (const result of results) {
      if (result instanceof Response) return result;
      const { source, thread } = result;
      const { after, before, sources } = source;
      regulation ??= {
        title: after.title, ref: after.regulationRef, status: after.status, sourceUrl: after.sourceUrl,
        beforeLabel: before?.title ?? null, afterLabel: after.title,
      };
      articles.push({
        unitId: after.ref, label: after.label, href: after.href, articleRef: after.ref,
        before: before?.text ?? null, after: after.text,
        risks: summarizeSources(sources).risks,
        clusters: thread.clusters, hasMoreComments: thread.hasMore,
        proposals: thread.items.flatMap(({ id, proposedText }) => proposedText ? [{ commentId: id, text: proposedText }] : []),
        citations: excerptCitations(sources),
      });
    }
    if (!regulation) return workspaceError("not_found", 404);
    return workspaceJson<ExportData>({
      regulation,
      summary: { articleCount: articles.length, riskCount: articles.reduce((total, article) => total + article.risks.length, 0) },
      articles: prioritize(articles),
    });
  } catch {
    return workspaceError("internal_error", 500);
  }
}

function prioritize(articles: ExportData["articles"]) {
  const score = { low: 1, medium: 2, high: 3 };
  const severity = (article: ExportData["articles"][number]) => Math.max(0, ...article.risks.map(({ severity }) => score[severity]));
  return articles.sort((a, b) => severity(b) - severity(a) || b.risks.length - a.risks.length);
}
