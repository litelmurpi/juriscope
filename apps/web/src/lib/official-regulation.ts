import { flattenArticles, getOfficialDocument } from "./official-document";
import type { OfficialNode } from "./official-document/types";

// Compatibility for the original article-only reader during the workspace transition.
export async function readOfficialRegulation(source: string | null, path: string) {
  const result = await getOfficialDocument(path);
  if (result.state === "failed") {
    if (result.reason === "no-source") return { state: "unavailable" } as const;
    if (result.reason === "scanned-needs-ocr" && result.sourceUrl) {
      return { state: "unreadable", pdfUrl: result.sourceUrl } as const;
    }
    return { state: "offline" } as const;
  }
  const { document } = result;
  const pdfUrl = document.sources[0]?.url ?? source;
  const articles = flattenArticles(document);
  if (articles.length) return { state: "ready", articles, partial: false, pdfUrl } as const;
  function sourceText(nodes: OfficialNode[]): string {
    return nodes.flatMap((node) => [...node.lines.map((line) => line.text), sourceText(node.children)])
      .filter(Boolean).join("\n");
  }
  return { state: "text", text: sourceText(document.nodes), partial: false, pdfUrl } as const;
}
