import "server-only";

import type { GroundingSource } from "@/lib/ai";
import { articleRefSchema, type ChatContext } from "./contract";
import { resolveOfficialArticle } from "./article-source";
import { workspaceError } from "./http";
import { comparisonHref, getWorkspaceComparison, type WorkspaceDb } from "./storage";

function normalizedText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export async function resolveChatContext(db: WorkspaceDb, ownerId: string, context: ChatContext) {
  if (context.kind === "general") return { sources: [], title: "Tanya Juris" };
  if (context.kind === "comparison") {
    const ref = "ref" in context ? context.ref : context.comparisonId;
    const comparison = await getWorkspaceComparison(db, ownerId, ref);
    if (!comparison) return workspaceError("not_found", 404);
    const units = comparison.analysis.units;
    let unit = context.unitId ? units.find(({ id }) => id === context.unitId) : undefined;
    if (context.unitId && !unit) return workspaceError("not_found", 404);
    if ("selectedText" in context) {
      const selected = normalizedText(context.selectedText);
      const matches = (unit ? [unit] : units).filter(({ oldText, newText }) =>
        [oldText, newText].some((text) => normalizedText(text).includes(selected)));
      if (matches.length !== 1) return workspaceError("invalid_request", 400);
      unit = matches[0];
    } else {
      unit ??= units.find(({ changeType }) => changeType !== "unchanged") ?? units[0];
    }
    const sources: GroundingSource[] = [];
    if (unit) {
      const citation = { unitId: unit.id, label: unit.label, href: comparisonHref(ref) };
      if (unit.oldText) sources.push({ ...citation, side: "before", text: unit.oldText });
      if (unit.newText) sources.push({ ...citation, side: "after", text: unit.newText });
    }
    return { sources, title: (unit?.label ?? comparison.comparison.title).slice(0, 200) };
  }

  const ref = articleRefSchema.safeParse("ref" in context ? context.ref : context.articleId);
  if (!ref.success) return { sources: [], title: "Asisten hukum" };
  const article = await resolveOfficialArticle(ref.data);
  if (article instanceof Response) return article;
  const text = "selectedText" in context ? normalizedText(context.selectedText) : article.text;
  if (!normalizedText(article.text).includes(text)) return workspaceError("invalid_request", 400);
  return {
    title: article.label,
    sources: [{ unitId: article.ref, label: article.label, href: article.href, side: "after" as const, text }],
  };
}
