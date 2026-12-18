import { describe, expect, it } from "vitest";
import uu2008Raw from "../__fixtures__/uu-2008-11.json";
import uu2016Raw from "../__fixtures__/uu-2016-19.json";
import type { OfficialDocument, OfficialNode } from "../types";
import {
  diffOfficialDocumentChain,
  diffOfficialDocuments,
  extractArticleLogicalLines,
  extractDeletedPasalKeysFromInstruction,
} from "../version-diff";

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

  it("handles multi-stage amendment snapshots (V0 -> V2 and V1 -> V2) accurately", () => {
    const v0 = makeDoc("akn/id/act/uu/2008/11", [
      makeArticleNode("pasal-5", "5", ["(1) Informasi Elektronik sah secara hukum."]),
      makeArticleNode("pasal-26", "26", ["(1) Penggunaan data pribadi harus dengan persetujuan."]),
      makeArticleNode("pasal-27", "27", ["(1) Larangan awal versi 2008."]),
    ]);
    const v1 = makeDoc("akn/id/act/uu/2016/19", [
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
            lines: [{ text: "1. Ketentuan Pasal 26 diubah sehingga berbunyi sebagai berikut:", align: "left", page: 1, indent: 0 }],
            pageStart: 1,
            pageEnd: 1,
            children: [makeArticleNode("pasal-i-angka-1-pasal-26", "26", ["(1) Penggunaan data pribadi wajib persetujuan; hak menghapus."])],
          },
        ],
      },
    ]);
    const v2 = makeDoc("akn/id/act/uu/2024/1", [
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
            lines: [{ text: "1. Ketentuan Pasal 27 diubah sehingga berbunyi sebagai berikut:", align: "left", page: 1, indent: 0 }],
            pageStart: 1,
            pageEnd: 1,
            children: [makeArticleNode("pasal-i-angka-1-pasal-27", "27", ["(1) Larangan terbaru versi 2024."])],
          },
        ],
      },
    ]);

    const v0ToV2 = diffOfficialDocumentChain({
      beforeFrbr: "akn/id/act/uu/2008/11",
      afterFrbr: "akn/id/act/uu/2024/1",
      beforeChainDocs: [v0],
      afterChainDocs: [v0, v1, v2],
    });
    expect(v0ToV2.summary.unchangedCount).toBe(1); // Pasal 5 untouched
    expect(v0ToV2.summary.modifiedCount).toBe(2); // Pasal 26 (from V1) and Pasal 27 (from V2)
    expect(v0ToV2.units.find((u) => u.articleNumber === "26")?.afterRef).toBe(
      "akn/id/act/uu/2016/19#pasal-i-angka-1-pasal-26",
    );

    const v1ToV2 = diffOfficialDocumentChain({
      beforeFrbr: "akn/id/act/uu/2016/19",
      afterFrbr: "akn/id/act/uu/2024/1",
      beforeChainDocs: [v0, v1],
      afterChainDocs: [v0, v1, v2],
    });
    expect(v1ToV2.summary.modifiedCount).toBe(1);
    expect(v1ToV2.summary.unchangedCount).toBe(2); // Pasal 5 and Pasal 26
    expect(v1ToV2.units[0]?.articleNumber).toBe("27");
  });

  it("inverts canonical direction deterministically (UU 19/2016 -> UU 11/2008)", () => {
    const inverted = diffOfficialDocuments(uu2008Doc, uu2016Doc, {
      comparisonStrategy: "amendment",
      invertResult: true,
    });
    expect(inverted.beforeFrbr).toBe("akn/id/act/uu/2016/19");
    expect(inverted.afterFrbr).toBe("akn/id/act/uu/2008/11");
    expect(inverted.summary.modifiedCount).toBe(6);
    expect(inverted.summary.addedCount).toBe(0);
    expect(inverted.summary.deletedCount).toBe(2);
    expect(inverted.summary.unchangedCount).toBe(48);
  });

  it("reconciles OCR glyph errors in amendment-item child articles (Pasal 168 -> Pasal 16B)", () => {
    const beforeDoc = makeDoc("akn/id/act/uu/2008/11", [
      makeArticleNode("pasal-1", "1", ["(1) Ketentuan umum."]),
    ]);
    const afterDoc = makeDoc("akn/id/act/uu/2024/1", [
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
            lines: [
              {
                text: "1. Di antara Pasal 16A dan Pasal 17 disisipkan 1 (satu) pasal, yakni Pasal 16B sehingga berbunyi sebagai berikut:",
                align: "left",
                page: 1,
                indent: 0,
              },
            ],
            pageStart: 1,
            pageEnd: 1,
            children: [makeArticleNode("pasal-i-angka-1-pasal-168", "168", ["(1) Perlindungan anak."])],
          },
        ],
      },
    ]);

    const result = diffOfficialDocuments(beforeDoc, afterDoc);
    expect(result.units[0]?.articleNumber).toBe("16B");
    expect(result.units[0]?.label).toBe("Pasal 16B");
    expect(result.units[0]?.identityCorrected).toBe(true);
    expect(result.units[0]?.labelSource).toBe("normalized");
    expect(result.units[0]?.afterRef).toBe("akn/id/act/uu/2024/1#pasal-i-angka-1-pasal-168");
  });

  it("extracts multi-article deletions and ignores ayat/penjelasan/tetap clauses", () => {
    expect(extractDeletedPasalKeysFromInstruction("Pasal 5 dan Pasal 6 dihapus.")).toEqual(["5", "6"]);
    expect(extractDeletedPasalKeysFromInstruction("Pasal 5, Pasal 6, dan Pasal 7 dihapus.")).toEqual([
      "5",
      "6",
      "7",
    ]);
    expect(extractDeletedPasalKeysFromInstruction("Pasal 5 tetap dan Pasal 6 dihapus.")).toEqual(["6"]);
    expect(extractDeletedPasalKeysFromInstruction("Ketentuan ayat (1) Pasal 5 dihapus.")).toEqual([]);
    expect(extractDeletedPasalKeysFromInstruction("Penjelasan Pasal 5 dihapus.")).toEqual([]);
  });

  it("reconciles multi-article insertions (16B, 27B), 64El -> 64B, and anchor-based Pasal 4O -> 40", () => {
    const beforeDoc = makeDoc("akn/id/act/uu/2008/11", [
      {
        id: "pasal-40",
        kind: "article",
        label: "Pasal 40",
        heading: null,
        pageStart: 10,
        pageEnd: 10,
        lines: [{ text: "Teks lama Pasal 40.", indent: 0, align: "left", page: 10 }],
        children: [],
      },
    ]);

    const afterDoc = makeDoc("akn/id/act/uu/2024/1", [
      {
        id: "pasal-i",
        kind: "article",
        label: "Pasal I",
        heading: null,
        pageStart: 1,
        pageEnd: 32,
        lines: [{ text: "Pasal I", indent: 0, align: "center", page: 1 }],
        children: [
          {
            id: "pasal-i-angka-9",
            kind: "amendment-item",
            label: "Angka 9",
            heading: null,
            pageStart: 8,
            pageEnd: 8,
            lines: [
              {
                text: "9. Di antara Pasal 27 dan Pasal 28 disisipkan 2 (dua) pasal, yakni Pasal 27A dan Pasal 27B sehingga berbunyi sebagai berikut:",
                indent: 0,
                align: "left",
                page: 8,
              },
            ],
            children: [
              {
                id: "pasal-i-angka-9-pasal-27a",
                kind: "article",
                label: "Pasal 27A",
                heading: null,
                pageStart: 8,
                pageEnd: 8,
                lines: [{ text: "Isi 27A.", indent: 0, align: "left", page: 8 }],
                children: [],
              },
              {
                id: "pasal-i-angka-9-pasal-278",
                kind: "article",
                label: "Pasal 278",
                heading: null,
                pageStart: 8,
                pageEnd: 8,
                lines: [{ text: "Isi 27B.", indent: 0, align: "left", page: 8 }],
                children: [],
              },
            ],
          },
          {
            id: "pasal-i-angka-13",
            kind: "amendment-item",
            label: "Angka 13",
            heading: null,
            pageStart: 12,
            pageEnd: 12,
            lines: [
              {
                text: "13. Ketentuan Pasal 4O diubah sehingga berbunyi sebagai berikut:",
                indent: 0,
                align: "left",
                page: 12,
              },
            ],
            children: [
              {
                id: "pasal-i-angka-13-pasal-40",
                kind: "article",
                label: "Pasal 4O",
                heading: null,
                pageStart: 12,
                pageEnd: 12,
                lines: [{ text: "Teks baru Pasal 40.", indent: 0, align: "left", page: 12 }],
                children: [],
              },
            ],
          },
        ],
      },
    ]);

    const result = diffOfficialDocuments(beforeDoc, afterDoc);
    expect(result.units.find((u) => u.articleNumber === "27B")).toBeDefined();
    const unit40 = result.units.find((u) => u.articleNumber === "40");
    expect(unit40).toBeDefined();
    expect(unit40?.status).toBe("modified");
    expect(unit40?.label).toBe("Pasal 40");
    expect(result.units.find((u) => u.articleNumber === "4O")).toBeUndefined();
  });
});

// Samples below are copied from the cached official documents audited on 17 December 2026.
describe("comparison normalization (extraction noise vs real wording)", () => {
  const consolidated = (before: OfficialNode[], after: OfficialNode[]) =>
    diffOfficialDocuments(makeDoc("akn/id/act/x/1/1", before), makeDoc("akn/id/act/x/2/2", after), {
      comparisonStrategy: "consolidated",
    });

  it("treats UU 1/2024 Pasal 5 'dan/ atau' and '(l)' as unchanged against UU 11/2008", () => {
    const result = consolidated(
      [makeArticleNode("pasal-5", "5", [
        "(1) Informasi Elektronik dan/atau Dokumen Elektronik",
        "dan/atau hasil cetaknya merupakan alat bukti hukum yang sah.",
        "(2) Ketentuan sebagaimana dimaksud pada ayat (1) berlaku.",
      ])],
      [makeArticleNode("pasal-5", "5", [
        "(1) Informasi Elektronik dan/ atau Dokumen",
        "Elektronik dan/ atau hasil cetaknya merupakan alat bukti hukum yang sah.",
        "(2) Ketentuan sebagaimana dimaksud pada ayat (l) berlaku.",
      ])],
    );
    expect(result.units).toHaveLength(0);
    expect(result.summary.unchangedCount).toBe(1);
  });

  it("ignores hyphen spacing and '12.Pengundangan' spacing (UU 12/2011 vs UU 15/2019)", () => {
    const result = consolidated(
      [makeArticleNode("pasal-1", "1", [
        "12. Pengundangan adalah penempatan Peraturan Perundang-undangan.",
        "13. tidak bertentangan dengan peraturan perundang- undangan yang lebih tinggi;",
      ])],
      [makeArticleNode("pasal-1", "1", [
        "12.Pengundangan adalah penempatan Peraturan Perundang-undangan.",
        "13. tidak bertentangan dengan peraturan perundang-undangan yang lebih tinggi;",
      ])],
    );
    expect(result.units).toHaveLength(0);
  });

  it("drops the 'Pasal24' heading line of PP 51/2023 from the article body", () => {
    const node: OfficialNode = {
      ...makeArticleNode("pasal-i-angka-1-pasal-24", "24", []),
      lines: [
        { text: "Pasal24", align: "center", page: 2, indent: 0 },
        { text: "(1) Upah minimum sebagaimana dimaksud dalam", align: "left", page: 2, indent: 0 },
        { text: "Pasal 23 ayat (1) berlaku bagi Pekerja/Buruh dengan", align: "left", page: 2, indent: 0 },
        { text: "masa kerja kurang dari 1 (satu) tahun pada", align: "left", page: 2, indent: 0 },
        { text: "Perusahaan yang bersangkutan.", align: "left", page: 2, indent: 0 },
      ],
    };
    const lines = extractArticleLogicalLines(node);
    expect(lines.some((line) => /^Pasal\s*24$/.test(line))).toBe(false);
    expect(lines[0]).toMatch(/^\(1\) Upah minimum/);
  });

  it("keeps UU 11/2020 Pasal 9 ayat (1)..(6) without a fake ayat from 'Pasal 7 ayat (7)'", () => {
    const lines = extractArticleLogicalLines(makeArticleNode("pasal-9", "9", [
      "(1) Perizinan Berusaha untuk kegiatan usaha berisiko",
      "menengah sebagaimana dimaksud dalam Pasal 7 ayat",
      "(7) huruf b meliputi:",
      "a. kegiatan usaha berisiko menengah rendah; dan",
      "b. kegiatan usaha berisiko menengah tinggi.",
      "(2) Perizinan Berusaha untuk kegiatan usaha berisiko",
      "menengah rendah sebagaimana dimaksud pada ayat (1)",
      "huruf a berupa pemberian:",
      "(3) Perizinan Berusaha untuk kegiatan usaha berisiko",
      "menengah tinggi sebagaimana dimaksud pada ayat (1)",
      "huruf b berupa pemberian:",
      "(4) Sertifikat standar sebagaimana dimaksud pada ayat (2)",
      "huruf b merupakan pernyataan Pelaku Usaha.",
      "(5) Sertifikat standar sebagaimana dimaksud pada ayat (3)",
      "huruf b merupakan sertifikat standar usaha.",
      "(6) Dalam hal kegiatan usaha berisiko menengah",
      "memerlukan standardisasi produk sebagaimana",
      "dimaksud pada ayat (2) huruf b dan ayat (3) huruf b,",
      "Pemerintah Pusat menerbitkan sertifikat standar produk.",
    ]));
    const ayat = lines.map((line) => /^\((\d+)\)/.exec(line)?.[1]).filter(Boolean).map(Number);
    expect(ayat).toEqual([1, 2, 3, 4, 5, 6]);
    expect(lines[0]).toContain("Pasal 7 ayat (7) huruf b meliputi:");
  });

  it("shows only the real reference change in Nunukan Pasal 102 despite different line wrapping", () => {
    const result = consolidated(
      [makeArticleNode("pasal-102", "102", [
        "(1) Dalam hal pemberian insentif fiskal sebagaimana dimaksud dalam",
        "Pasal 101 ayat (1) merupakan permohonan Wajib Pajak dan/atau",
        "Wajib Retribusi, apabila diperlukan Bupati atau Pejabat yang ditunjuk",
        "dapat melakukan Pemeriksaan Pajak dan/atau Retribusi untuk tujuan",
        "lain.",
        "(2) Pemeriksaan Pajak dan/atau Retribusi sebagaimana dimaksud pada",
        "ayat (1) bertujuan untuk memastikan bahwa Wajib Pajak dan/atau",
        "Wajib Retribusi yang mengajukan permohonan insentif fiskal berhak",
        "untuk menerima insentif fiskal sesuai dengan pertimbangan dan faktor",
        "sebagaimana dimaksud dalam Pasal 98 ayat (3) dan ayat (5).",
      ])],
      [makeArticleNode("pasal-i-angka-19-pasal-102", "102", [
        "(1) Dalam hal pemberian insentif fiskal sebagaimana dimaksud dalam",
        "Pasal 101 ayat (1) merupakan permohonan Wajib Pajak dan/atau",
        "Wajib Retribusi, apabila diperlukan Bupati atau Pejabat yang",
        "ditunjuk dapat melakukan Pemeriksaan Pajak dan/atau Retribusi",
        "untuk tujuan lain.",
        "(2) Pemeriksaan Pajak dan/atau Retribusi sebagaimana dimaksud pada",
        "ayat (1) bertujuan untuk memastikan bahwa Wajib Pajak dan/atau",
        "Wajib Retribusi yang mengajukan permohonan insentif fiskal berhak",
        "untuk menerima insentif fiskal sesuai dengan pertimbangan dan",
        "faktor sebagaimana dimaksud dalam Pasal 100 ayat (3) dan ayat (5).",
      ])],
    );
    expect(result.units).toHaveLength(1);
    const unit = result.units[0]!;
    expect(unit.lines.filter((line) => line.type === "context")).toHaveLength(1);
    expect(unit.lines.filter((line) => line.type === "del").map((line) => line.text).join(" ")).toContain("Pasal 98");
    expect(unit.lines.filter((line) => line.type === "add").map((line) => line.text).join(" ")).toContain("Pasal 100");
  });

  it("still shows real punctuation (PP 55/2015) and capitalization (UU 19/2016) changes", () => {
    const result = consolidated(
      [
        makeArticleNode("pasal-26", "26", ["k. tanah, bangunan, atau tanah dengan bangunan."]),
        makeArticleNode("pasal-40", "40", ["(1) Kecuali ditentukan lain oleh Peraturan Perundang-undangan, penggunaan setiap informasi."]),
      ],
      [
        makeArticleNode("pasal-26", "26", ["k. tanah, bangunan, atau tanah dengan bangunan;"]),
        makeArticleNode("pasal-40", "40", ["(1) Kecuali ditentukan lain oleh peraturan perundang-undangan, penggunaan setiap informasi."]),
      ],
    );
    expect(result.units.map((unit) => unit.status)).toEqual(["modified", "modified"]);
    for (const unit of result.units) {
      expect(unit.lines.map((line) => line.type).sort()).toEqual(["add", "del"]);
    }
  });
  it("keeps a conjunction wrapped alone onto the next line inside its list item (PP 36/2021 Pasal 5, Nunukan Pasal 28)", () => {
    const result = consolidated(
      [makeArticleNode("pasal-5", "5", ["f. hal-hal yang dapat diperhitungkan dengan Upah;", "dan", "g. Upah lainnya."])],
      [makeArticleNode("pasal-5", "5", ["f. hal-hal yang dapat diperhitungkan dengan Upah; dan", "g. Upah lainnya."])],
    );
    expect(result.units).toHaveLength(0);
    expect(result.summary.unchangedCount).toBe(1);
  });
});

describe("amendment chains of three or more versions", () => {
  const carrier = (frbrId: string, items: Array<[string, string, OfficialNode[]]>): OfficialNode => ({
    id: "pasal-i",
    kind: "article",
    label: "Pasal I",
    heading: null,
    lines: [{ text: "Pasal I", align: "center", page: 1, indent: 0 }],
    pageStart: 1,
    pageEnd: 1,
    children: items.map(([n, instruction, children]) => ({
      id: `${frbrId}-pasal-i-angka-${n}`,
      kind: "amendment-item" as const,
      label: `Angka ${n}`,
      heading: null,
      lines: [{ text: instruction, align: "left" as const, page: 1, indent: 0 }],
      pageStart: 1,
      pageEnd: 1,
      children,
    })),
  });
  const base = makeDoc("akn/id/act/pp/2021/36", [
    makeArticleNode("pasal-1", "1", ["Dalam Peraturan Pemerintah ini yang dimaksud dengan Upah."]),
    makeArticleNode("pasal-4", "4", ["(1) Pemerintah Pusat menetapkan kebijakan pengupahan."]),
    makeArticleNode("pasal-24", "24", ["(1) Upah lama."]),
  ]);
  const first = makeDoc("akn/id/act/pp/2023/51", [carrier("a", [
    ["1", "1. Ketentuan Pasal 24 diubah sehingga berbunyi sebagai berikut:", [makeArticleNode("p24", "24", ["(1) Upah baru."])]],
    ["2", "2. Di antara Pasal 26 dan Pasal 27 disisipkan 1 (satu) pasal, yakni Pasal 26A sehingga berbunyi sebagai berikut:",
      [makeArticleNode("p26a", "26A", ["Pasal sisipan."])]],
  ])]);
  const second = makeDoc("akn/id/act/pp/2025/49", [
    carrier("b", [
      ["1", "1. Ketentuan Pasal 4 diubah sehingga berbunyi sebagai berikut:",
        [makeArticleNode("p4", "4", ["(1) Pemerintah Pusat menetapkan kebijakan pengupahan.", "(1a) Pemerintah Pusat melibatkan dewan pengupahan."])]],
      ["2", "2. Pasal 26A dihapus.", []],
    ]),
    makeArticleNode("pasal-ii", "II", ["Peraturan Pemerintah ini mulai berlaku pada tanggal diundangkan."]),
  ]);

  it("applies every amendment in order without deleting untouched articles (PP 36/2021 -> PP 51/2023 -> PP 49/2025)", () => {
    const result = diffOfficialDocumentChain({
      beforeFrbr: base.frbr,
      afterFrbr: second.frbr,
      beforeChainDocs: [base],
      afterChainDocs: [base, first, second],
    });
    expect(result.summary).toMatchObject({ modifiedCount: 2, addedCount: 0, deletedCount: 0, unchangedCount: 1 });
    expect(result.units.map((unit) => unit.articleNumber).sort()).toEqual(["24", "4"]);
    expect(result.units.find((unit) => unit.articleNumber === "4")?.newText).not.toMatch(/Ketentuan|dihapus/);
    expect(result.unparsedAmendmentFrbrs).toBeUndefined();
  });

  it("keeps the earlier snapshot and reports an amendment stage whose items could not be read", () => {
    const unread = makeDoc("akn/id/act/pp/2025/49", [
      makeArticleNode("pasal-4", "4", ["(1) Pemerintah Pusat menetapkan kebijakan pengupahan.", "(1a) Baru."]),
      makeArticleNode("pasal-ii", "II", ["Peraturan Pemerintah ini mulai berlaku pada tanggal diundangkan."]),
    ]);
    const result = diffOfficialDocumentChain({
      beforeFrbr: base.frbr,
      afterFrbr: unread.frbr,
      beforeChainDocs: [base],
      afterChainDocs: [base, first, unread],
    });
    expect(result.summary.deletedCount).toBe(0);
    expect(result.units.some((unit) => unit.articleNumber === "II")).toBe(false);
    expect(result.units.map((unit) => unit.articleNumber).sort()).toEqual(["24", "26A"]);
    expect(result.unparsedAmendmentFrbrs).toEqual(["akn/id/act/pp/2025/49"]);
  });
});

describe("logical line wrapping", () => {
  it("joins a lowercase 'bagian' wrap instead of opening a new line (UU 12/2011 Pasal 64)", () => {
    const lines = extractArticleLogicalLines(makeArticleNode("pasal-64", "64", [
      "(2) Ketentuan mengenai teknik penyusunan tercantum dalam Lampiran II yang merupakan",
      "bagian tidak terpisahkan dari Undang-Undang ini.",
      "Bagian Kedua",
    ]));
    expect(lines).toEqual([
      "(2) Ketentuan mengenai teknik penyusunan tercantum dalam Lampiran II yang merupakan bagian tidak terpisahkan dari Undang-Undang ini.",
      "Bagian Kedua",
    ]);
  });
});
