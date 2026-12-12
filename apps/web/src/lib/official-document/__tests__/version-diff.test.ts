import { describe, expect, it } from "vitest";
import uu2008Raw from "../__fixtures__/uu-2008-11.json";
import uu2016Raw from "../__fixtures__/uu-2016-19.json";
import type { OfficialDocument, OfficialNode } from "../types";
import { diffOfficialDocuments } from "../version-diff";

const uu2008Doc = uu2008Raw as OfficialDocument;
const uu2016Doc = uu2016Raw as OfficialDocument;

function makeDoc(frbr: string, nodes: OfficialNode[]): OfficialDocument {
  return {
    frbr,
    sources: [{ url: "https://peraturan.go.id/files/sample.pdf", role: "combined", pages: 1 }],
    pageCount: 1,
    extraction: {
      method: "text-layer",
      parserVersion: "official-layout-4",
      extractedAt: "2026-12-12T00:00:00.000Z",
      coverage: 1,
      issues: [],
    },
    nodes,
  };
}

function makeArticleNode(id: string, number: string, bodyLines: string[], page = 1): OfficialNode {
  return {
    id,
    kind: "article",
    label: `Pasal ${number}`,
    heading: null,
    lines: [
      { text: `Pasal ${number}`, align: "center", page, indent: 0 },
      ...bodyLines.map((text) => ({ text, align: "left" as const, page, indent: 0 })),
    ],
    pageStart: page,
    pageEnd: page,
    children: [],
  };
}

describe("diffOfficialDocuments", () => {
  it("aligns UU 11/2008 and amendment UU 19/2016 without false deletions", () => {
    const result = diffOfficialDocuments(uu2008Doc, uu2016Doc);

    expect(result.comparisonMode).toBe("amendment");
    expect(result.beforeFrbr).toBe("akn/id/act/uu/2008/11");
    expect(result.afterFrbr).toBe("akn/id/act/uu/2016/19");
    expect(result.summary.modifiedCount).toBe(6);
    expect(result.summary.addedCount).toBe(2);
    expect(result.summary.deletedCount).toBe(0);
    expect(result.summary.unchangedCount).toBe(48);

    const pasal26 = result.units.find((u) => u.articleNumber === "26");
    expect(pasal26).toBeDefined();
    expect(pasal26?.status).toBe("modified");
    expect(pasal26?.beforeRef).toBe("akn/id/act/uu/2008/11#pasal-26");
    expect(pasal26?.afterRef).toBe("akn/id/act/uu/2016/19#pasal-i-angka-3-pasal-26");
    expect(pasal26?.addedLines).toBeGreaterThanOrEqual(3);
    expect(pasal26?.lines.some((l) => l.type === "context" && l.text.includes("mengajukan gugatan"))).toBe(
      true,
    );
    expect(
      pasal26?.lines.some((l) => l.type === "add" && l.text.includes("menghapus Informasi Elektronik")),
    ).toBe(true);

    const pasal45A = result.units.find((u) => u.articleNumber === "45A");
    expect(pasal45A).toBeDefined();
    expect(pasal45A?.status).toBe("added");
    expect(pasal45A?.beforeRef).toBeNull();
    expect(pasal45A?.afterRef).toBe("akn/id/act/uu/2016/19#pasal-i-angka-8-pasal-45a");
    expect(pasal45A?.riskFlags.length).toBeGreaterThan(0);

    const pasal45B = result.units.find((u) => u.articleNumber === "45B");
    expect(pasal45B?.status).toBe("added");
  });

  it("detects explicit deletion instructions in amendment-item nodes", () => {
    const beforeDoc = makeDoc("akn/id/act/uu/2020/1", [
      makeArticleNode("pasal-1", "1", ["(1) Ketentuan awal tetap berlaku."]),
      makeArticleNode("pasal-29", "29", ["(1) Ketentuan lama yang dicabut."]),
    ]);
    const afterDoc = makeDoc("akn/id/act/uu/2024/2", [
      {
        id: "pasal-i",
        kind: "article",
        label: "Pasal I",
        heading: null,
        lines: [{ text: "Pasal I", align: "center", page: 1, indent: 0 }],
        pageStart: 1,
        pageEnd: 1,
        children: [
          {
            id: "pasal-i-angka-1",
            kind: "amendment-item",
            label: "Angka 1",
            heading: null,
            lines: [{ text: "1. Ketentuan Pasal 29 dihapus.", align: "left", page: 1, indent: 0 }],
            pageStart: 1,
            pageEnd: 1,
            children: [],
          },
        ],
      },
    ]);

    const result = diffOfficialDocuments(beforeDoc, afterDoc);
    expect(result.comparisonMode).toBe("amendment");
    expect(result.summary.deletedCount).toBe(1);
    expect(result.summary.unchangedCount).toBe(1);
    expect(result.units[0]).toMatchObject({
      articleNumber: "29",
      status: "deleted",
      beforeRef: "akn/id/act/uu/2020/1#pasal-29",
      afterRef: null,
    });
  });

  it("handles consolidated full-text comparisons (modified, added, deleted, unchanged)", () => {
    const oldDoc = makeDoc("akn/id/act/pp/2020/5", [
      makeArticleNode("pasal-1", "1", ["(1) Pemerintah pusat wajib menyediakan data terbuka."]),
      makeArticleNode("pasal-2", "2", ["(1) Pengawasan dilakukan oleh menteri."]),
      makeArticleNode("pasal-3", "3", ["(1) Ketentuan penutup berlaku sejak diundangkan."]),
    ]);
    const newDoc = makeDoc("akn/id/act/pp/2024/12", [
      makeArticleNode("pasal-1", "1", ["(1) Pemerintah pusat dapat menyediakan data terbuka."]),
      makeArticleNode("pasal-3", "3", ["(1) Ketentuan penutup berlaku sejak diundangkan."]),
      makeArticleNode("pasal-4", "4", ["(1) Sanksi administratif paling banyak Rp500.000.000,00."]),
    ]);

    const result = diffOfficialDocuments(oldDoc, newDoc);
    expect(result.comparisonMode).toBe("consolidated");
    expect(result.summary.modifiedCount).toBe(1);
    expect(result.summary.addedCount).toBe(1);
    expect(result.summary.deletedCount).toBe(1);
    expect(result.summary.unchangedCount).toBe(1);

    const modUnit = result.units.find((u) => u.articleNumber === "1");
    expect(modUnit?.status).toBe("modified");
    expect(modUnit?.riskFlags.some((f) => f.code === "MODAL_SHIFT")).toBe(true);
    expect(modUnit?.lines.some((l) => l.segments.some((s) => s.type === "del" && s.text.includes("wajib")))).toBe(
      true,
    );
    expect(modUnit?.lines.some((l) => l.segments.some((s) => s.type === "add" && s.text.includes("dapat")))).toBe(
      true,
    );
  });

  it("returns zero diff units when two full-text documents are identical", () => {
    const result = diffOfficialDocuments(uu2008Doc, uu2008Doc);
    expect(result.comparisonMode).toBe("consolidated");
    expect(result.units).toHaveLength(0);
    expect(result.summary.unchangedCount).toBe(54);
  });
});
