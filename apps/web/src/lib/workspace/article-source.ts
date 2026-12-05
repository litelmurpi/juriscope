import "server-only";

import { readOfficialRegulation } from "@/lib/official-regulation";
import { getRegulation, regulationPath } from "@/lib/pasal-id";
import { workspaceError } from "./http";

export function articleRefParts(ref: string) {
  const [regulationRef = "", anchor = ""] = ref.split("#");
  return { regulationRef, href: "/regulasi/" + regulationRef + "#" + anchor.replace(/-(?:ayat|huruf)-.+$/, "") };
}

export async function resolveOfficialArticle(ref: string) {
  const { regulationRef, href } = articleRefParts(ref);
  const path = regulationPath(regulationRef);
  const unit = /#pasal-([a-z0-9]+)(?:-ayat-([a-z0-9]+))?(?:-huruf-([a-z]))?$/.exec(ref);
  if (!path || !unit) return workspaceError("not_found", 404);
  const [, number, ayat, letter] = unit;

  const result = await getRegulation(path);
  if (result.state === "not-found") return workspaceError("not_found", 404);
  if (result.state !== "ready") return workspaceError("source_unavailable", 503);
  const document = await readOfficialRegulation(result.sourceUrl, path);
  if (document.state !== "ready") return workspaceError("source_unavailable", 503);
  const article = document.articles.find((item) => item.number.toLowerCase() === number);
  if (!article) return document.partial ? workspaceError("source_unavailable", 503) : workspaceError("not_found", 404);

  let text = article.text;
  if (ayat) {
    const passages = text.split(/\n(?=\(\d{1,4}[a-z]?\)(?:\s|$))/i);
    text = passages.find((passage) => passage.toLowerCase().startsWith("(" + ayat + ")")) ?? "";
  }
  if (letter) {
    const passages = text.split(/\n(?=\(?[a-z][.)]\s)/i);
    text = passages.find((passage) => /^\(?([a-z])[.)]\s/i.exec(passage)?.[1].toLowerCase() === letter) ?? "";
  }
  if (!text) return workspaceError("not_found", 404);
  const label = "Pasal " + article.number + (ayat ? " ayat (" + ayat + ")" : "") + (letter ? " huruf " + letter : "");
  return {
    ref, href, text, label, regulationRef,
    title: result.work.title, status: result.work.status_uncertain ? null : result.work.status ?? null,
    sourceUrl: document.pdfUrl, page: article.page,
  };
}
