import { describe, expect, it } from "vitest";
import {
  buildInitialReaderDocument,
  FAILED_REASON_COPY,
  toStubRootNode,
} from "../initial-document";
import type { OfficialDocument, OfficialNode } from "../types";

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

  it("keeps first node even if over budget and stubs subsequent nodes beyond byteBudget", () => {
    const doc: OfficialDocument = {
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
      nodes: [
        makeArticleNode("pasal-1", 300, 1),
        makeArticleNode("pasal-2", 300, 2),
        makeArticleNode("pasal-3", 300, 3),
      ],
    };

    const initial = buildInitialReaderDocument(doc, 500);
    expect(initial.nodes[0].lines).toHaveLength(1);
    expect(initial.nodes[1].lines).toHaveLength(0);
    expect(initial.nodes[2].lines).toHaveLength(0);
  });

  it("splits oversized container attachments into per-chapter stubs", () => {
    const attachment: OfficialNode = {
      id: "lampiran-1",
      kind: "attachment",
      label: "LAMPIRAN I",
      heading: "RINCIAN",
      lines: [{ text: "LAMPIRAN I", indent: 0, align: "center", page: 10 }],
      pageStart: 10,
      pageEnd: 50,
      children: [
        makeArticleNode("lampiran-1-bab-1", 250, 11),
        makeArticleNode("lampiran-1-bab-2", 250, 20),
      ],
    };

    const doc: OfficialDocument = {
      frbr: "akn/id/act/uu/2023/6",
      sources: [{ url: "https://peraturan.go.id/uu.pdf", role: "body", pages: 50 }],
      pageCount: 50,
      extraction: {
        method: "text-layer",
        parserVersion: "1",
        extractedAt: "2026-12-01T00:00:00.000Z",
        coverage: 1,
        issues: [],
      },
      nodes: [makeArticleNode("pasal-1", 200, 1), attachment],
    };

    const budgetForFirstChild =
      Buffer.byteLength(JSON.stringify(doc.nodes[0]), "utf8") +
      Buffer.byteLength(JSON.stringify({ ...attachment, children: [] }), "utf8") +
      Buffer.byteLength(JSON.stringify(attachment.children[0]), "utf8") +
      10;

    const initial = buildInitialReaderDocument(doc, budgetForFirstChild);
    expect(initial.nodes[1].children).toHaveLength(2);
    expect(initial.nodes[1].children[0].lines).toHaveLength(1);
    expect(initial.nodes[1].children[1].lines).toHaveLength(0);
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
