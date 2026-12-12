import { describe, expect, it } from "vitest";
import {
  createOfficialParser,
  extractInstructionTargetArticles,
  findQuotedArticleInstruction,
} from "../src/official-document";
import { markOfficialFurniture } from "../src/official-furniture";
import type { LayoutLine } from "../src/official-document";

const line = (text: string, indent = 0) => ({ text, indent, align: "left" as const, page: 1 });

describe("official document structure", () => {
  it("starts the UU 6/2023 Kelautan list under its source Pasal after a previous amendment", () => {
    const parser = createOfficialParser();
    parser.push(["Pasal 17", "Beberapa ketentuan dalam Undang-Undang Nomor 26 Tahun 2007 diubah sebagai berikut:",
      "1. Ketentuan Pasal 1 diubah", "Pasal 1", "Pasal 19",
      "Beberapa ketentuan dalam Undang-Undang 32 Tahun 2014 tentang Kelautan diubah sebagai berikut:",
      "1   Ketentuan Pasal 1 diubah sehingga berbunyi sebagai", "Pasal 1"].map((text) => line(text)), "body");
    expect(parser.finish().map(({ id, children }) => [id, children[0]?.id])).toEqual([
      ["pasal-17", "pasal-17-angka-1"], ["pasal-19", "pasal-19-angka-1"],
    ]);
  });

  it("normalizes an amendment glyph only between corroborating ordinals", () => {
    const parse = (next: string) => {
      const parser = createOfficialParser();
      parser.push(["Pasal I", "20. Ketentuan Pasal 47 diubah",
        "2I. Ketentuan Pasal 48 diubah sehingga berbunyi sebagai", "Pasal 48", next].map((text) => line(text)), "body");
      return parser;
    };
    const parser = parse("22. Pasal 49 dihapus.");
    expect(parser.finish()[0].children.map((node) => node.label)).toEqual(["Angka 20", "Angka 21", "Angka 22"]);
    expect(parser.finish()[0].children[1].lines[0].text).toBe("2I. Ketentuan Pasal 48 diubah sehingga berbunyi sebagai");
    expect(parse("24. Pasal 49 dihapus.").finish()[0].children.map((node) => node.label)).toEqual(["Angka 20", "Angka 24"]);
    const ambiguous = createOfficialParser();
    ambiguous.push(["Pasal I", "16. Ketentuan Pasal 18 diubah",
      "t7. Ketentuan Pasal 19 diubah sehingga berbunyi sebagai", "Pasal 19",
      "18. Ketentuan Pasal 20 diubah"].map((text) => line(text)), "body");
    expect(ambiguous.finish()[0].children[1].label).toBe("Angka 17");
    expect(ambiguous.issues).toEqual(['Normalisasi angka perubahan "t7" → 17 pada Pasal I, hlm. 1.']);
  });

  it("retains a truncated catchword even when its final dots were lost", () => {
    const footer: LayoutLine = line("2. Ketentuan .", 28);
    const copyMark: LayoutLine = { ...line("SK No 176056 A"), furniture: "copy-mark" };
    const heading: LayoutLine = { ...line("2 Ketentuan Pasal 7 diubah sehingga berbunyi sebagai"), page: 2 };
    const lines = [line("Pasal I"), line("1. Pasal 6 dihapus"), footer, copyMark, heading];
    markOfficialFurniture(lines, new Map());
    expect(footer.furniture).toBe("catchword");
    const parser = createOfficialParser();
    parser.push(lines, "body");
    expect(parser.finish()[0].children[1].lines[0]).toBe(heading);
  });

  it("does not turn running article references into headings and exposes recovered labels", () => {
    const parser = createOfficialParser();
    parser.push([line("Pasal 21"), line("Pasal 22 mengatur perizinan."),
      line("Pasa722"), line("Pasal 22 . . ."), line("PasaJ abc"), line("Pasal O"),
      { ...line("Pasa722"), align: "center" }, line("Pasal 23")], "body");
    const nodes = parser.finish();
    expect(nodes[0].lines.slice(1).map(({ text }) => text)).toEqual([
      "Pasal 22 mengatur perizinan.", "Pasa722", "Pasal 22 . . .", "PasaJ abc", "Pasal O",
    ]);
    expect(nodes[1]).toMatchObject({ label: "Pasal 22", labelSource: "normalized" });
    expect(parser.issues[0]).toContain('"Pasa722" → "Pasal 22"');
  });
  it("keeps PDF glyphs while recognizing the headings of UU 27/2022", () => {
    const parser = createOfficialParser();
    const rows = ["Pasal 21", "Pasa722", "'   Pasal 23", "Pasal 24", "Pasal 25", "Pasal 26",
      "Pasal2T", "Pasal 28", ".   Pasal 29", "Pasal 30"];
    parser.push(rows.map((text) => ({ ...line(text), align: "center" as const })), "body");
    const articles = parser.finish();
    expect(articles.map((node) => node.id)).toEqual(rows.map((_, i) => "pasal-" + (i + 21)));
    expect(articles.map((node) => node.lines[0].text)).toEqual(rows);
  });

  it("reads split digits in UU 6/2023 and retains genuine inserted suffixes", () => {
    const parser = createOfficialParser();
    parser.push(["Pasal 10", "Pasal 1 1", "Pasal 12", "Pasal 12A",
      "Pasal 12O", "Pasal 13"].map((text) => ({ ...line(text), align: "center" as const })), "body");
    expect(parser.finish().map((node) => node.id)).toEqual([
      "pasal-10", "pasal-11", "pasal-12", "pasal-12a", "pasal-12o", "pasal-13",
    ]);
  });

  it("does not create an amendment node from a marked catchword", () => {
    const parser = createOfficialParser();
    const catchword = { ...line("1. Ketentuan. . ."), furniture: "catchword" as const };
    parser.push([line("Pasal I"), catchword], "body");
    parser.push([{ ...line("1. Ketentuan Pasal 5 diubah sebagai berikut:"), page: 2 }, line("Pasal 5", 2)], "body", false);
    expect(parser.finish()[0].children[0].lines[0].page).toBe(2);
  });

  it("distinguishes an amendment with a missing dot from a wrapped reference", () => {
    const parser = createOfficialParser();
    parser.push(["Pasal I", "1. Ketentuan Pasal 45 diubah", "Pasal 45",
      "27 ayat (4) dipidana dengan pidana penjara paling", "lama 6 (enam) tahun",
      "2 Pasal 10 dihapus", "Pasal II"].map((text) => line(text)), "body");
    const amendment = parser.finish()[0];
    expect(amendment.children.map(({ id }) => id)).toEqual(["pasal-i-angka-1", "pasal-i-angka-2"]);
    expect(amendment.children[0].children[0].lines[1].text).toBe("27 ayat (4) dipidana dengan pidana penjara paling");
  });

  it("recognizes the numbered instruction from UU 6/2023 after the digit loses its dot", () => {
    const parser = createOfficialParser();
    parser.push(["Pasal 14", "Beberapa ketentuan diubah sebagai berikut:",
      "1   Ketentuan Pasal 1 diubah sehingga berbunyi sebagai",
      "berikut:", "Pasal 1"].map((text) => line(text)), "body");
    expect(parser.finish()[0].children[0]?.id).toBe("pasal-14-angka-1");
  });

  it("requires a matching source instruction before treating a jump as a quoted amendment", () => {
    const actual = line("25. Ketentuan Pasal 50 diubah sehingga berbunyi sebagai");
    expect(findQuotedArticleInstruction([line("sesuai dengan Pasal 50"), actual], 50)).toBe(actual);
    expect(findQuotedArticleInstruction([actual], 5)).toBeUndefined();
    expect(findQuotedArticleInstruction([{ ...actual, furniture: "catchword" }], 50)).toBeUndefined();
  });

  it("recognizes the heading after the running header in PP 26/2025", () => {
    const parser = createOfficialParser();
    parser.push(["Pasal 8", "Pelsal 9", "Pasal 10"].map((text) =>
      ({ ...line(text), align: "center" as const })), "body");
    expect(parser.finish().map((node) => node.id)).toEqual(["pasal-8", "pasal-9", "pasal-10"]);
  });

  it("preserves the text of recurring margins and marks a corroborated catchword", () => {
    const rows: LayoutLine[] = [
      line("PRESIDEN"), line("REPUBLIK INDONESIA"), line("- 1 -"), line("SK No 176177 A"), line("Agar . . ."),
      ...["PRESIDEN", "REPUBLIK INDONESIA", "- 2 -", "Agar setiap orang mengetahuinya,", "SK No 176178 A"].map((text) =>
        ({ ...line(text), page: 2 })),
    ];
    const original = rows.map(({ text }) => text);
    const edges = new Map<LayoutLine, "top" | "bottom">(rows.flatMap((row, index) =>
      index === 8 ? [] : [[row, [3, 4, 9].includes(index) ? "bottom" : "top"]]));
    markOfficialFurniture(rows, edges);
    expect(rows.map(({ furniture }) => furniture)).toEqual([
      "running-header", "running-header", "page-number", "copy-mark", "catchword",
      "running-header", "running-header", "page-number", undefined, "copy-mark",
    ]);
    expect(rows.map(({ text }) => text)).toEqual(original);
  });
  it("recovers compact and misread Pasal headings in the UU 27/2026 PDF text layer", () => {
    const parser = createOfficialParser();
    parser.push(["BAB XV", "PEMUTUSAN HUBUNGAN KERJA", "PaseJ 227", "Cakupan.",
      "PasaJ228", "Pembicaraan merujuk Pasal 244.", "Pasal244", "Hak pekerja."].map((text) => line(text)), "body");
    expect(parser.finish()[0].children.map(({ id, label, lines }) => [id, label, lines[1].text])).toEqual([
      ["pasal-227", "Pasal 227", "Cakupan."],
      ["pasal-228", "Pasal 228", "Pembicaraan merujuk Pasal 244."],
      ["pasal-244", "Pasal 244", "Hak pekerja."],
    ]);
  });

  it("retains the opening, hierarchy, clauses, closing and explanation in order", () => {
    const parser = createOfficialParser();
    const lines = ["UNDANG-UNDANG REPUBLIK INDONESIA", "Menimbang :", "Mengingat :", "MEMUTUSKAN:",
      "BAB I", "KETENTUAN UMUM", "Bagian Kesatu", "Paragraf 1", "Pasal 1", "(1) Informasi Elektronik",
      "a. tulisan", "1. huruf", "Agar setiap orang mengetahuinya,", "Disahkan di Jakarta",
      "LEMBARAN NEGARA REPUBLIK INDONESIA TAHUN 2008 NOMOR 58", "PENJELASAN", "I. UMUM",
      "II. PASAL DEMI PASAL", "Pasal 1", "Cukup jelas."].map((text) => line(text));
    parser.push(lines, "combined");
    const roots = parser.finish();
    expect(roots.map(({ kind }) => kind)).toEqual([
      "title", "considering", "observing", "approval", "chapter", "closing", "elucidation",
    ]);
    const chapter = roots[4];
    expect(chapter.heading).toBe("KETENTUAN UMUM");
    const article = chapter.children[0].children[0].children[0];
    expect(article.id).toBe("pasal-1");
    expect(article.lines.slice(1).map(({ text }) => text)).toEqual(["(1) Informasi Elektronik", "a. tulisan", "1. huruf"]);
    expect(roots[6].children.at(-1)?.id).toBe("penjelasan-pasal-1");
  });

  it("nests amended articles, preserves clause numbering and orders split appendices", () => {
    const parser = createOfficialParser();
    parser.push([line("Pasal I"), line("Lembaran Negara Republik Indonesia Nomor 4843) diubah"),
      line("1. Ketentuan Pasal 5 diubah sehingga berbunyi sebagai berikut:"),
      line("Pasal 5", 2), line("(1) Informasi Elektronik", 2), line("2. rincian pasal", 3),
      line("10. ketentuan lebih lanjut mengenai:"),
      line("2. Di antara Pasal 5 dan Pasal 6 disisipkan satu pasal yakni Pasal 5A"), line("Pasal 5A", 2),
      line("Pasal II"), line("Undang-Undang ini mulai berlaku pada tanggal diundangkan.")], "body");
    const row = {
      ...line("2 Program   Kegiatan   1) SPALD Kabupaten/Kota"),
      cells: ["2 Program", "Kegiatan", "1) SPALD Kabupaten/Kota"],
    };
    parser.push([line("LAMPIRAN"), row], "attachment");
    const roots = parser.finish();
    expect(roots[0].children.map(({ id }) => id)).toEqual(["pasal-i-angka-1", "pasal-i-angka-2"]);
    expect(roots[0].children[0].children[0].id).toBe("pasal-i-angka-1-pasal-5");
    expect(roots[0].children[0].children[0].lines.slice(-2).map(({ text }) => text)).toEqual([
      "2. rincian pasal", "10. ketentuan lebih lanjut mengenai:",
    ]);
    expect(roots[1].id).toBe("pasal-ii");
    expect(roots[2].lines[1]).toEqual(row);
  });

  it("parses the Perppu attached to UU 6/2023 using its own article and explanation scope", () => {
    const parser = createOfficialParser();
    parser.push(["Pasal 1", "ditetapkan menjadi Undang-Undang", "Disahkan di Jakarta",
      "LAMPIRAN", "UNDANG-UNDANG REPUBLIK INDONESIA", "PERATURAN PEMERINTAH",
      "DENGAN RAHMAT TUHAN YANG MAHA ESA", "Menimbang a. bahwa untuk mewujudkan tujuan pembentukan",
      "BAB I", "KETENTUAN UMUM", "Pasal 1", "Dalam Peraturan Pemerintah Pengganti Undang-Undang ini",
      "Pasal 81", "Beberapa ketentuan dalam Undang-Undang diubah sebagai berikut:",
      "1. Ketentuan Pasal 5 diubah sehingga berbunyi sebagai berikut:", "Pasal 5",
      "Ketentuan lebih lanjut", "Pasal 82", "Diundangkan di Jakarta",
      "PENJELASAN", "I. UMUM", "Pasal 1", "Cukup jelas."].map((text) =>
      ({ ...line(text), align: "center" as const })), "combined");
    const attachment = parser.finish().find((node) => node.kind === "attachment");
    const chapter = attachment?.children.find((node) => node.kind === "chapter");
    const carrier = chapter?.children.find((node) => node.id === "lampiran-1-pasal-81");
    expect(carrier?.children[0].children[0].id).toBe("lampiran-1-pasal-81-angka-1-pasal-5");
    expect(chapter?.children.map(({ id }) => id)).toContain("lampiran-1-pasal-82");
    expect(attachment?.children.map(({ kind }) => kind)).toEqual(["considering", "chapter", "closing", "elucidation"]);
  });

  it("exits omnibus carriers cleanly for single-article quotes, indented headings, duplicate targets, and trailing chapters", () => {
    const parser = createOfficialParser();
    const copyMark: LayoutLine = { ...line("SK No 171602 A"), furniture: "copy-mark" };
    const catchword: LayoutLine = line("Pasal 75");
    const nextPageHeading: LayoutLine = { ...line("Pasal 75"), align: "center", page: 2 };
    const rows: LayoutLine[] = [
      line("Pasal 74"),
      line("Beberapa ketentuan dalam Undang-Undang Nomor 1 Tahun 2009 diubah sebagai berikut:"),
      line("1. Ketentuan Pasal 75 diubah sehingga berbunyi sebagai berikut:"),
      line("Pasal 75", 4),
      line("Isi kutipan Pasal 75.", 4),
      catchword,
      copyMark,
      nextPageHeading,
      { ...line("Ketentuan Pasal 22 Undang-Undang Nomor 7 Tahun 1992 diubah sehingga berbunyi sebagai berikut:"), page: 2 },
      { ...line("Pasal 22"), align: "center", page: 2 },
      { ...line("Isi kutipan Pasal 22."), page: 2 },
      { ...line("Pasal 76"), indent: 7, page: 2 },
      { ...line("Beberapa ketentuan dalam Undang-Undang Nomor 2 Tahun 2009 diubah sebagai berikut:"), page: 2 },
      { ...line("1. Ketentuan Pasal 10 diubah"), page: 2 },
      { ...line("Pasal 10", 4), page: 2 },
      { ...line("BAB XII"), align: "center", page: 2 },
      { ...line("KETENTUAN PERALIHAN"), align: "center", page: 2 },
      { ...line("Pasal 77"), align: "center", page: 2 },
      { ...line("PENJELASAN"), align: "center", page: 3 },
      { ...line("II. PASAL DEMI PASAL"), align: "center", page: 3 },
    ];
    markOfficialFurniture(rows, new Map());
    expect(catchword.furniture).toBe("catchword");
    parser.push(rows, "body");
    const roots = parser.finish();
    expect(roots.map((node) => node.id)).toEqual(["pasal-74", "pasal-75", "pasal-76", "bab-xii", "penjelasan"]);
    expect(roots[1].children[0].id).toBe("pasal-75-pasal-22");
    expect(roots[3].children.map((node) => node.id)).toEqual(["pasal-77"]);
  });

  it("marks consistent edge page numbers across formats without tagging list items, table numbers, years, or middle numbers", () => {
    const p1: LayoutLine = { ...line("- 2 -"), page: 2, align: "center" };
    const p2: LayoutLine = { ...line("-3-"), page: 3, align: "center" };
    const p3: LayoutLine = { ...line("- 4"), page: 4, align: "center" };
    const p4: LayoutLine = { ...line("16-"), page: 16, align: "center" };
    const bareA: LayoutLine = { ...line("1"), page: 5, align: "center" };
    const bareB: LayoutLine = { ...line("2"), page: 6, align: "right" };
    const bareC: LayoutLine = { ...line("3"), page: 7, align: "center" };
    const dashBefore: LayoutLine = { ...line("-"), page: 305, indent: 1 };
    const bareCorroborated: LayoutLine = { ...line("305"), page: 305, align: "left", indent: 1 };
    const dashAfter: LayoutLine = { ...line("-"), page: 305, indent: 1 };
    const halA: LayoutLine = { ...line("Hal. 5"), page: 8 };
    const halB: LayoutLine = { ...line("Halaman 6 dari 10"), page: 9 };
    const halC: LayoutLine = { ...line("Halaman 7 dari 10"), page: 10 };
    const listNum: LayoutLine = { ...line("3."), page: 2 };
    const listNext: LayoutLine = { ...line("4."), page: 3 };
    const clause: LayoutLine = { ...line("(3)"), page: 2 };
    const tableHeader2: LayoutLine = { ...line("No. Urut"), page: 11 };
    const tableNum1: LayoutLine = { ...line("11"), page: 11, align: "center" };
    const tableHeader3: LayoutLine = { ...line("No. Urut"), page: 12 };
    const tableNum2: LayoutLine = { ...line("12"), page: 12, align: "right" };
    const tableHeader4: LayoutLine = { ...line("No. Urut"), page: 13 };
    const tableNum3: LayoutLine = { ...line("13"), page: 13, align: "center" };
    const year1: LayoutLine = { ...line("2024"), page: 14, align: "center" };
    const year2: LayoutLine = { ...line("2025"), page: 15, align: "center" };
    const year3: LayoutLine = { ...line("2026"), page: 17, align: "center" };
    const unindentedBareA: LayoutLine = { ...line("1"), page: 18 };
    const unindentedBareB: LayoutLine = { ...line("2"), page: 19 };
    const unindentedBareC: LayoutLine = { ...line("3"), page: 20 };
    const middle: LayoutLine = { ...line("- 5 -"), page: 5, align: "center" };
    const mismatched: LayoutLine = { ...line("-24-"), page: 28, align: "center" };
    const rows: LayoutLine[] = [
      p1, listNum, clause, p2, listNext, p3,
      middle, bareA, bareB, bareC,
      halA, halB, halC,
      tableHeader2, tableNum1, tableHeader3, tableNum2, tableHeader4, tableNum3,
      year1, year2, p4, year3,
      unindentedBareA, unindentedBareB, unindentedBareC,
      mismatched, dashBefore, bareCorroborated, dashAfter,
    ];
    const bottomSet = new Set([bareA, bareB, bareC]);
    const edges = new Map<LayoutLine, "top" | "bottom">(
      rows.filter((row) => row !== middle).map((row) => [row, bottomSet.has(row) ? "bottom" : "top"]),
    );
    markOfficialFurniture(rows, edges);
    expect([p1, p2, p3, p4, bareA, bareB, bareC, bareCorroborated, halA, halB, halC].map((row) => row.furniture)).toEqual(
      Array(11).fill("page-number"),
    );
    expect([listNum, listNext, clause, tableNum1, tableNum2, tableNum3, year1, year2, year3, unindentedBareA, unindentedBareB, unindentedBareC, middle, mismatched].map((row) => row.furniture)).toEqual(
      Array(14).fill(undefined),
    );
  });

  it("reconciles OCR glyph misreads (Pasal 168 -> Pasal 16B) inside amendment-item instructions", () => {
    const parser = createOfficialParser();
    parser.push(
      [
        { text: "Pasal I", align: "center", page: 1, indent: 0 },
        {
          text: "1. Di antara Pasal 16A dan Pasal 17 disisipkan 1 (satu) pasal, yakni Pasal 16B sehingga berbunyi sebagai berikut:",
          align: "left",
          page: 1,
          indent: 0,
        },
        { text: "Pasal 168", align: "center", page: 1, indent: 0 },
        { text: "Ketentuan ini berlaku bagi penyelenggara sistem elektronik.", align: "left", page: 1, indent: 0 },
      ],
      "body",
    );
    const nodes = parser.finish();
    const pasalI = nodes.find((n) => n.kind === "article");
    const item = pasalI?.children.find((n) => n.kind === "amendment-item");
    const childArticle = item?.children.find((n) => n.kind === "article");

    expect(childArticle?.label).toBe("Pasal 16B");
    expect(childArticle?.labelSource).toBe("normalized");
    expect(childArticle?.id).toContain("pasal-16b");
    expect(parser.issues.some((msg) => msg.includes("Pasal 168") && msg.includes("Pasal 16B"))).toBe(true);
  });

  it("extracts multi-target insertion instructions and reconciles Pasal 16B, 27B, 64B (64El), and 40 (4O)", () => {
    expect(
      extractInstructionTargetArticles(
        "Di antara Pasal 16 dan Pasal 17 disisipkan 2 (dua) pasal, yakni Pasal 16A dan Pasal 168 sehingga berbunyi sebagai berikut:",
      ),
    ).toEqual(["16A", "16B"]);

    expect(
      extractInstructionTargetArticles(
        "Di antara Pasal 27 dan Pasal 28 disisipkan 2 (dua) pasal, yakni Pasil 27A dan Pasal 27B sehingga berbunyi sebagai berikut:",
      ),
    ).toEqual(["27A", "27B"]);

    expect(
      extractInstructionTargetArticles(
        "Di antara Pasal 64A dan Pasal 65 disisipkan 1 (satu) pasal, yakni Pasal 648 sehingga berbunyi sebagai berikut:",
      ),
    ).toEqual(["64B"]);

    const parser = createOfficialParser();
    parser.push(
      [
        { text: "Pasal I", align: "center", page: 6, indent: 0 },
        {
          text: "5. Di antara Pasal 16 dan Pasal 17 disisipkan 2 (dua) pasal, yakni Pasal 16A dan Pasal 168 sehingga berbunyi sebagai berikut:",
          align: "left",
          page: 6,
          indent: 0,
        },
        { text: "Pasal 16A", align: "center", page: 6, indent: 0 },
        { text: "(1) Ayat satu A.", align: "left", page: 6, indent: 0 },
        { text: "Pasal 168", align: "center", page: 6, indent: 0 },
        { text: "(1) Ayat satu B.", align: "left", page: 6, indent: 0 },
        {
          text: "9. Di antara Pasal 27 dan Pasal 28 disisipkan 2 (dua) pasal, yakni Pasil 27A dan Pasal 27B sehingga berbunyi sebagai berikut:",
          align: "left",
          page: 8,
          indent: 0,
        },
        { text: "Pasal2TA", align: "center", page: 8, indent: 0 },
        { text: "Ketentuan 27A.", align: "left", page: 8, indent: 0 },
        { text: "Pasal 278", align: "center", page: 8, indent: 0 },
        { text: "Ketentuan 27B.", align: "left", page: 8, indent: 0 },
        {
          text: "17. Ketentuan Pasal 40 diubah sehingga berbunyi sebagai berikut:",
          align: "left",
          page: 12,
          indent: 0,
        },
        { text: "Pasal 4O", align: "center", page: 12, indent: 0 },
        { text: "Ketentuan 40.", align: "left", page: 12, indent: 0 },
        {
          text: "22. Di antara Pasal 64A dan Pasal 65 disisipkan 1 (satu) pasal, yakni Pasal 648 sehingga berbunyi sebagai berikut:",
          align: "left",
          page: 32,
          indent: 0,
        },
        { text: "Pasal 64El", align: "center", page: 32, indent: 0 },
        { text: "Ketentuan 64B.", align: "left", page: 32, indent: 0 },
      ],
      "body",
    );

    const nodes = parser.finish();
    const pasalI = nodes.find((n) => n.kind === "article");
    const items = pasalI?.children.filter((n) => n.kind === "amendment-item") ?? [];
    expect(items).toHaveLength(4);
    expect(items[0]?.children.map((c) => c.label)).toEqual(["Pasal 16A", "Pasal 16B"]);
    expect(items[1]?.children.map((c) => c.label)).toEqual(["Pasal 27A", "Pasal 27B"]);
    expect(items[2]?.children.map((c) => c.label)).toEqual(["Pasal 40"]);
    expect(items[2]?.children[0]?.id).toContain("pasal-40");
    expect(items[3]?.children.map((c) => c.label)).toEqual(["Pasal 64B"]);
  });
});
