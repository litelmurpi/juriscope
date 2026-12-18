import { describe, expect, it } from "vitest";
import {
  buildInitialReaderDocument,
  buildReaderManifest,
  FAILED_REASON_COPY,
  toStubRootNode,
} from "../initial-document";
import type { OfficialDocument, OfficialNode, OfficialOutlineItem } from "../types";

function makeArticleNode(id: string, textSize: number, page: number): OfficialNode {
  return {
    id,
    kind: "article",
    label: id.replace("-", " ").toUpperCase(),
    heading: null,
    lines: [{ text: "x".repeat(textSize), indent: 0, align: "left", page }],
    pageStart: page,
    pageEnd: page,
    children: [],
  };
}

function makeResult(nodes: OfficialNode[]) {
  const document: OfficialDocument = {
    frbr: "akn/id/act/uu/2023/6",
    sources: [{ url: "https://peraturan.go.id/uu.pdf", role: "body", pages: 10 }],
    pageCount: 10,
    extraction: {
      method: "text-layer",
      parserVersion: "1",
      extractedAt: "2026-12-01T00:00:00.000Z",
      coverage: 1,
      issues: [],
    },
    nodes,
  };
  function outlineOf(items: OfficialNode[], depth = 0): OfficialOutlineItem[] {
    return items.flatMap(({ id, kind, label, heading, pageStart, children }) => [
      { id, kind, label, heading, pageStart, depth },
      ...outlineOf(children, depth + 1),
    ]);
  }
  return { state: "ready" as const, document, outline: outlineOf(nodes) };
}

function chapter(id: string, children: OfficialNode[]): OfficialNode {
  return { ...makeArticleNode(id, 5, 1), kind: "chapter", children };
}

function serializedBytes(value: object) {
  return Buffer.byteLength(JSON.stringify(value), "utf8");
}

describe("initial-document helper", () => {
  it("converts nodes to lightweight stubs without lines or children", () => {
    const node = makeArticleNode("pasal-1", 100, 3);
    node.labelSource = "normalized";
    const stub = toStubRootNode(node);

    expect(stub).toEqual({
      id: "pasal-1",
      kind: "article",
      label: "PASAL 1",
      labelSource: "normalized",
      heading: null,
      lines: [],
      pageStart: 3,
      pageEnd: 3,
      children: [],
    });
  });

  it("returns a small result intact at the inclusive UTF-8 byte limit", () => {
    const article = makeArticleNode("pasal-1", 0, 1);
    article.lines[0].text = "kutipan “resmi”";
    const result = makeResult([article, makeArticleNode("pasal-2", 500, 2)]);
    expect(buildInitialReaderDocument(result, serializedBytes(result))).toBe(result);
    expect(buildInitialReaderDocument(result, serializedBytes(result) - 1)).not.toBe(result);
  });

  it("keeps the first article inside an oversized chapter and the complete searchable outline", () => {
    const first = makeArticleNode("pasal-1", 100, 1);
    const second = makeArticleNode("pasal-2", 10_000, 2);
    second.heading = "Penyelenggaraan";
    const attachment: OfficialNode = {
      ...makeArticleNode("lampiran-1", 100, 10),
      kind: "attachment",
      children: [
        chapter("lampiran-1-bab-1", [makeArticleNode("lampiran-1-pasal-1", 10_000, 11)]),
        chapter("lampiran-1-bab-2", [makeArticleNode("lampiran-1-pasal-2", 10_000, 20)]),
      ],
    };
    const laterChapter = chapter("bab-2", [makeArticleNode("pasal-3", 10_000, 3)]);
    const result = makeResult([chapter("bab-1", [first, second]), laterChapter, attachment]);
    const initial = buildInitialReaderDocument(result, 3_000);

    if (initial.state !== "ready") throw new Error("Expected an inline outline");
    expect(serializedBytes(initial)).toBeLessThanOrEqual(3_000);
    expect(initial.outline).toBe(result.outline);
    expect(initial.document.nodes[0].children).toEqual([first, toStubRootNode(second)]);
    expect(initial.document.nodes[1]).toEqual(toStubRootNode(laterChapter));
    expect(initial.document.nodes[2].children).toEqual(attachment.children.map(toStubRootNode));
    expect(result.document.nodes[0].children[1].lines).toHaveLength(1);
  });

  it("stubs a first article too large to fit as a whole", () => {
    const article = makeArticleNode("pasal-1", 10_000, 1);
    const result = makeResult([article]);
    const initial = buildInitialReaderDocument(result, 1_000);
    if (initial.state !== "ready") throw new Error("Expected an inline outline");
    expect(serializedBytes(initial)).toBeLessThanOrEqual(1_000);
    expect(initial.document.nodes).toEqual([toStubRootNode(article)]);
    expect(initial.outline).toBe(result.outline);
  });

  it("defers oversized structure without losing it from the on-demand manifest", () => {
    const first = makeArticleNode("pasal-1", 100, 1);
    const result = makeResult([first, makeArticleNode("pasal-2", 10_000, 2)]);
    result.outline[1].heading = "pengadaan ".repeat(200);

    expect(buildInitialReaderDocument(result, 1_000)).toEqual({ state: "deferred" });
    const manifest = buildReaderManifest(result);
    expect(manifest.outline).toBe(result.outline);
    expect(manifest.document.nodes).toEqual([first, toStubRootNode(result.document.nodes[1])]);
  });

  it("provides copy for every official extraction failure reason", () => {
    expect(Object.keys(FAILED_REASON_COPY).sort()).toEqual([
      "needs-ingestion",
      "no-source",
      "not-pdf",
      "parse-error",
      "rate-limited",
      "scanned-needs-ocr",
      "source-unreachable",
      "timeout",
    ]);
  });
});
