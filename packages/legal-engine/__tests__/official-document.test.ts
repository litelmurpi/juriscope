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
  it("separates the Perppu explanation and keeps the drafting examples in the UU 12/2011 appendix", () => {
    const perppu = createOfficialParser();
    perppu.push(["Pasal 186", "Berlaku pada tanggal diundangkan.",
      "Agar   setiap   orang   mengetahuinya,   memerintahkan", "pengundangan Peraturan Pemerintah Pengganti Undang-Undang ini.",
      "Ditetapkan di Jakarta", "PENJET,ASAN", "ATAS", "II. PASAL DEMI PASAL", "Pasal 1", "Cukup jelas."
    ].map((text) => line(text)), "body");
    const [, closing, explanation] = perppu.finish();
    expect(closing.lines[0].text).toContain("memerintahkan");
    expect(closing.lines.map(({ text }) => text)).not.toContain("Pasal 1");
    expect(explanation.children.at(-1)).toMatchObject({ kind: "elucidation-article", label: "Pasal 1" });

    const handbook = createOfficialParser();
    const example = ["LAMPIRAN II", "A. BENTUK RANCANGAN UNDANG–UNDANG", "UNDANG-UNDANG REPUBLIK INDONESIA",
      "DENGAN RAHMAT TUHAN YANG MAHA ESA", "Pasal 1", "…", "Agar setiap orang mengetahuinya, memerintahkan",
      "Disahkan di Jakarta", "B. RANCANGAN UNDANG–UNDANG", "Pasal 2"];
    handbook.push(example.map((text) => line(text)), "combined");
    const [attachment] = handbook.finish();
    expect(attachment.children).toEqual([]);
    expect(attachment.lines.map(({ text }) => text)).toEqual(example);
  });

  it("recovers only corroborated ambiguous article numbers without rewriting legal text", () => {
    const parser = createOfficialParser();
    const reference = "Pasal lOO dipakai sebagai rujukan.";
    parser.push(["Pasal 26", "Pasal2'7", "Pasal 28", "Pasal 99", reference, "Pasal lOO", "Pasal 101",
      "Pasal 20", "Pasal 2 I", "Pasal 22", "Pasal 309", "Pasal lOO", "Ketentuan berikut tetap berlaku."
    ].map((text) => line(text)), "body");
    expect(parser.finish().map(({ label }) => label)).toEqual([
      "Pasal 26", "Pasal 27", "Pasal 28", "Pasal 99", "Pasal 100", "Pasal 101", "Pasal 20", "Pasal 21", "Pasal 22", "Pasal 309",
    ]);
    expect(parser.finish().find(({ label }) => label === "Pasal 99")?.lines[1].text).toBe(reference);
    expect(parser.finish().at(-1)?.lines[1].text).toBe("Pasal lOO");
  });

  it("marks repeated Jember seals, legacy DJPP links and OCR catchwords only at corroborated margins", () => {
    const longSeal = "SALINAN PERATURAN BUPATI JEMBER NOMOR 8 TAHUN 2026 TENTANG TATA CARA PEMUNGUTAN RETRIBUSI";
    const link = "www.djpp.depkumham.go.idUU 13-2003 file:///D:/My%20AutoRun%20Projects/PUU";
    const mark: LayoutLine[] = [];
    const edges = new Map<LayoutLine, "top" | "bottom">();
    for (const page of [66, 67]) {
      const on = (text: string): LayoutLine => ({ ...line(text), page });
      const president = on("PRES IDEN"), republic = on("REPUBLIK INDONESIA");
      const body = on(page === 66 ? "2" : "Pasal72");
      const footer = on(page === 66 ? "Pasal 72" : "Ketentuan peralihan berlaku.");
      const stamp = on("SK No l610ll A"), first = on(longSeal), second = on("DAERAH SESUAI DENGAN ASLINYA"), url = on(link);
      mark.push(president, republic, body, footer, stamp, first, second, url);
      edges.set(president, "top").set(republic, "top").set(url, "top")
        .set(footer, "bottom").set(stamp, "bottom").set(first, "bottom").set(second, "bottom");
    }
    const quotedSeal = { ...line(longSeal), page: 67 };
    mark.push(quotedSeal);
    markOfficialFurniture(mark, edges);
    expect(mark[3].furniture).toBe("catchword");
    expect(mark[10].furniture).toBeUndefined();
    expect(mark[2].furniture).toBeUndefined();
    expect(mark.filter((l) => l.furniture === "copy-mark")).toHaveLength(8);
    expect(mark.at(-1)?.furniture).toBeUndefined();
  });

  it("marks corroborated print folios and overlapping catchwords while leaving a statutory ellipsis", () => {
    const rows: LayoutLine[] = [
      { ...line("(3) Terhadap …"), page: 33 },
      { ...line("(3) Terhadap pelanggaran yang mengakibatkan luka berat."), page: 33 },
      { ...line("Rumusan dalam rancangan menggunakan …"), page: 33 },
      ...[31, 32, 33].map((page) => ({ ...line(`${page} of 34   3/5/2010 1:19 AM`), page })),
    ];
    const edges = new Map<LayoutLine, "bottom">([[rows[0], "bottom"], ...rows.slice(3).map((row) => [row, "bottom"] as const)]);
    markOfficialFurniture(rows, edges);
    expect(rows.map(({ furniture }) => furniture)).toEqual([
      "catchword", undefined, undefined, "page-number", "page-number", "page-number",
    ]);
  });

  it("keeps UU 12/2011 Pasal 81–104 in the body before the promulgation notice", () => {
    const parser = createOfficialParser();
    const body = "Agar setiap orang mengetahuinya, Peraturan Perundang-undangan harus diundangkan.";
    const closing = "Agar setiap orang mengetahuinya, memerintahkan pengundangan Undang-Undang ini.";
    parser.push([
      "BAB X", "Pasal 81", body,
      ...Array.from({ length: 23 }, (_, i) => [`Pasal ${82 + i}`, "Ketentuan peralihan berlaku."]).flat(),
      closing, "Disahkan di Jakarta",
    ].map((text) => line(text)), "body");

    const [chapter, penutup] = parser.finish();
    expect(chapter.children.map(({ label }) => label)).toEqual(
      Array.from({ length: 24 }, (_, index) => `Pasal ${81 + index}`),
    );
    expect(chapter.children[0].lines[1].text).toBe(body);
    expect(penutup).toMatchObject({ kind: "closing", lines: [line(closing), line("Disahkan di Jakarta")] });
  });

  it("keeps PP 22/2021 Pasal 49's ordinary items and subsequent articles outside amendment nodes", () => {
    const parser = createOfficialParser();
    const regularItem = "1. ketentuan bahwa penanggung jawab atas usaha dan/atau kegiatan wajib memenuhi persyaratan.";
    parser.push([
      "Pasal 49", "Persetujuan diberikan sesuai dengan ketentuan yang berlaku.", regularItem,
      "2. Ketentuan lebih lanjut mengenai persetujuan diatur dalam Peraturan Menteri.",
      "Pasal 50", "Permohonan diajukan melalui sistem elektronik.",
      "Pasal 51", "Kewajiban tersebut berlaku bagi setiap orang.",
    ].map((text) => line(text)), "body");

    const nodes = parser.finish();
    expect(nodes.map(({ label }) => label)).toEqual(["Pasal 49", "Pasal 50", "Pasal 51"]);
    expect(nodes[0].children).toEqual([]);
    expect(nodes[0].lines[2].text).toBe(regularItem);
  });

  it("keeps Padang and PP 51/2023 amendment ordinals with punctuation or insertion wording", () => {
    const parser = createOfficialParser();
    const quoted = "Ketentuan lebih lanjut mengenai tata cara pembayaran diatur dengan Peraturan Wali Kota.";
    parser.push([
      "Pasal I", "4 . Ketentuan Pasal 139 diubah sehingga berbunyi sebagai berikut:", "Pasal 139", quoted,
      "16. Ketentuan Pasal 35 diubah.", "17. Setelah huruf c ayat (2) Pasal 7l ditambahkan 1 (satu) huruf.",
      "18. Sebelum Pasal 72", "disisipkan 1 (satu) pasal.",
    ].map((text) => line(text)), "body");

    const items = parser.finish()[0].children;
    expect(items.map(({ label }) => label)).toEqual(["Angka 4", "Angka 16", "Angka 17", "Angka 18"]);
    expect(items[0].children[0].lines[1].text).toBe(quoted);
  });

  it("starts UU 27/2022 elucidation from PENJEI,ASAN after the closing", () => {
    const parser = createOfficialParser();
    const body = "Penjelasan mengenai pelaksanaan ketentuan ini disampaikan kepada setiap orang.";
    parser.push([
      "Pasal 76", body, "Disahkan di Jakarta", "Diundangkan di Jakarta",
      "PENJEI,ASAN", "ATAS", "UNDANG-UNDANG REPUBLIK INDONESIA", "I. UMUM", "Penjelasan umum.",
      "II. PASAL DEMI PASAL", "Pasal 1", "Cukup jelas.",
    ].map((text) => line(text)), "body");

    const [article, closing, explanation] = parser.finish();
    expect(article.lines[1].text).toBe(body);
    expect(closing.lines.map(({ text }) => text)).toEqual(["Disahkan di Jakarta", "Diundangkan di Jakarta"]);
    expect(explanation).toMatchObject({ kind: "elucidation", label: "PENJELASAN" });
    expect(explanation.children.some(({ kind, label }) => kind === "elucidation-article" && label === "Pasal 1")).toBe(true);
  });

  it("marks recurring UU 11/2020 gazette headers and their page numbers only at the page top", () => {
    const edges = new Map<LayoutLine, "top">();
    const rows = [9, 10, 11].flatMap((page) => {
      const header: LayoutLine = { ...line("2020, No.245"), page };
      const number: LayoutLine = { ...line(page === 9 ? "-9-" : String(page)), align: "center", page };
      const legalReference: LayoutLine = { ...line("2020, No.245"), page };
      edges.set(header, "top").set(number, "top");
      return [header, number, legalReference];
    });

    markOfficialFurniture(rows, edges);
    expect(rows.map(({ furniture }) => furniture)).toEqual(
      Array.from({ length: 3 }, () => ["running-header", "page-number", undefined]).flat(),
    );
  });

  it("marks corroborated OCR header, page number and catchwords from Perppu 2/2022 and UU 1/2024", () => {
    const edges = new Map<LayoutLine, "top" | "bottom">();
    const rows = [16, 17, 18].flatMap((page) => {
      const presidency: LayoutLine = { ...line("FRESIDEN"), page };
      const republic: LayoutLine = { ...line("REPUEL|K INDONESIA"), page };
      const number: LayoutLine = { ...line(page === 17 ? "-L7-" : `-${page}-`), page };
      const text: LayoutLine = { ...line(page === 17 ? "(21 Penetapan dilaksanakan sesuai dengan ketentuan ini." : "Pasal 45"), page };
      const body: LayoutLine = { ...line("(2) Penetapan..."), page };
      const footer: LayoutLine = { ...line(page === 16 ? "(2) Penetapan..." : "(s) R2..."), page };
      const copy: LayoutLine = { ...line("SK No 176056 A"), page };
      edges.set(presidency, "top").set(republic, "top").set(number, "top").set(footer, "bottom");
      if (page !== 16) edges.set(copy, "bottom");
      return [presidency, republic, number, text, body, footer, copy];
    });

    markOfficialFurniture(rows, edges);
    expect(rows.map(({ furniture }) => furniture)).toEqual([
      "running-header", "running-header", "page-number", undefined, undefined, "catchword", undefined,
      "running-header", "running-header", "page-number", undefined, undefined, "catchword", "copy-mark",
      "running-header", "running-header", "page-number", undefined, undefined, "catchword", "copy-mark",
    ]);
  });

  it("marks repeated page furniture while preserving body text and the opening title", () => {
    const signature = "Dokumen ini telah ditandatangani secara elektronik yang diterbitkan oleh Balai Sertifikasi Elektronik (BSrE), BSSN";
    const rows: LayoutLine[] = [];
    const edges = new Map<LayoutLine, "top" | "bottom">();
    for (const page of [1, 2, 3]) {
      const header = { ...line("BUPATI NUNUKAN"), page };
      const heading = { ...line(`Pasal ${page}`), page };
      const number = { ...line(`hlm. ${page}`), page };
      const url = { ...line("https://jdih.nunukankab.go.id"), page };
      const stamp = { ...line("Salinan sesuai dengan aslinya"), page };
      const footer = { ...line(signature), page };
      rows.push(header, heading, { ...line("Akta dapat ditandatangani secara elektronik."), page }, number, url, stamp, footer);
      edges.set(header, "top").set(heading, "top").set(number, "bottom")
        .set(url, "bottom").set(stamp, "bottom").set(footer, "bottom");
    }
    const oneTimeUrl: LayoutLine = { ...line("https://contoh.go.id"), page: 3 };
    rows.push(oneTimeUrl);
    edges.set(oneTimeUrl, "bottom");

    markOfficialFurniture(rows, edges);
    expect(rows.filter(({ furniture }) => furniture === "running-header").map(({ page }) => page)).toEqual([2, 3]);
    expect(rows.filter(({ furniture }) => furniture === "page-number")).toHaveLength(3);
    expect(rows.filter(({ furniture }) => furniture === "copy-mark")).toHaveLength(9);
    expect(rows.filter(({ furniture }) => !furniture).map(({ text }) => text)).toContain("Pasal 1");
    expect(rows.filter(({ furniture }) => !furniture).map(({ text }) => text)).toContain("Akta dapat ditandatangani secara elektronik.");
    expect(oneTimeUrl.furniture).toBeUndefined();
  });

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

  it("recovers UU 18/2025 insertion headings from their numbered instructions", () => {
    const parser = createOfficialParser();
    const line = (text: string, page: number, align: LayoutLine["align"] = "left"): LayoutLine =>
      ({ text, page, align, indent: 0 });
    parser.push([
      line("Pasal I", 10, "center"),
      line("13. Di antara Pasal 9 dan Pasal 10 disisipkan 2 (dua) pasal,", 10),
      line("yalni Pasal 9A dan Pasal 98 sehingga berbunyi sebagai berikut:", 10),
      line("Pasal 9A", 10, "center"),
      line("Pasal 98", 10, "center"),
      line("Dalam menjaga keberlangsungan Ekosistem Kepariwisataan.", 10),
      line("15. Di antara BAB IV dan BAB V disisipkan 3 (tiga) bab, yakni", 10),
      line("BAB IVA, BAB IVB, dan BAB IVC; BAB IVA memuat 2 (dua)", 10),
      line("pasal, yakni Pasal l lA dan Pasal 11B, BAB M memuat 2", 10),
      line("(dua) bagian dan 9 (sembilan) pasal, yakni Pasal llC,", 10),
      line("Pasal 11D, Pasal llE, Pasal 11F sehingga berbunyi sebagai berikut:", 10),
      line("BAB IVA", 10, "center"),
      line("Pasal 1lA", 10, "center"),
      line("Pasal 11E!", 12, "center"),
      line("(1) Perencanaan dilakukan dalam rangka pembangunan", 12),
      line("BAB IVB", 12, "center"),
      line("Bagian Kesatu", 12, "center"),
      line("Pasal 1lC", 12, "center"),
      line("Pasal llD", 12, "center"),
      line("Pasal llE", 12),
      line("Pembangunan dan pengembangan Destinasi Pariwisata.", 12),
      line("Pasal 60", 12, "center"),
      line("Pasal 61E!", 12, "center"),
    ], "body");
    const [insertion, chapters] = parser.finish()[0].children;
    expect(insertion.children.map(({ label }) => label)).toEqual(["Pasal 9A", "Pasal 9B"]);
    const articles = chapters.children.flatMap((chapter) => chapter.children.flatMap((node) =>
      node.kind === "part" ? node.children : [node]));
    expect(articles.map(({ label }) => label)).toEqual(["Pasal 11A", "Pasal 11B", "Pasal 11C", "Pasal 11D", "Pasal 11E", "Pasal 60"]);
    expect(articles[1].lines[0].text).toBe("Pasal 11E!");
    expect(articles[4].lines[1].text).toContain("Pembangunan");
    expect(articles.at(-1)?.lines.at(-1)?.text).toBe("Pasal 61E!");
    expect(extractInstructionTargetArticles("yakni Pasal llH, Pasal 11I, dan Pasal llJ"))
      .toEqual(["11H", "11I", "11J"]);
  });

  it("splits PP 51/1951 Roman headings and Konawe Utara bullet-prefixed headings", () => {
    const parser = createOfficialParser();
    const line = (text: string): LayoutLine => ({ text, page: 1, align: "left", indent: 0 });
    parser.push([
      line("MEMUTUSKAN"), line("Pasal I."), line("Lampiran-lampiran C dan D"), line("Pasal II"),
    ], "combined");
    parser.push([
      line("Pasal 36"), line("Bagian Keenam"), line("•   Pasal 37"), line("Pasal 38"),
      line("•   Pasal 39"), line("• Pasal 41 menjadi rujukan."), line("Pasal 40"),
      line("Ditetapkan di Jakarta"), line("PENJEI.ASAN"), line("II. PASAL DEMI PASAL"), line("Pasal 40"),
    ], "combined");
    const roots = parser.finish();
    expect(roots[1]).toMatchObject({ id: "pasal-i", label: "Pasal I" });
    const part = roots.find(({ kind }) => kind === "part");
    expect(part?.children.map(({ label }) => label)).toEqual(["Pasal 37", "Pasal 38", "Pasal 39", "Pasal 40"]);
    expect(part?.children[2].lines[1].text).toBe("• Pasal 41 menjadi rujukan.");
    expect(roots.at(-1)?.kind).toBe("elucidation");
    expect(roots.at(-1)?.children.at(-1)?.label).toBe("Pasal 40");
  });

  it("marks the Perpres catchword and stamp and recurring Pesisir Barat marginal text", () => {
    const row = (text: string, page: number): LayoutLine => ({ text, page, align: "left", indent: 0 });
    const margin = "BAGIAN HUKUM SETDA KABUPATEN PESISIR BARAT";
    const region1 = row(margin, 2);
    const catchword = row("d. pengelolaan.", 2);
    const stamp = row("SK No 2586,$ A", 2);
    const region2 = row(margin, 3);
    const continuation = row("d. pengelolaan barang milik negara", 3);
    const validStamp = row("SK No 270678 A", 3);
    const interior = row(margin, 4);
    const body = row("d. pengelolaan.", 4);
    markOfficialFurniture([region1, catchword, stamp, region2, continuation, validStamp, interior, body],
      new Map([[region1, "top"], [catchword, "bottom"], [stamp, "bottom"], [region2, "top"], [validStamp, "bottom"]]));
    expect([region1, catchword, stamp, region2].map(({ furniture }) => furniture))
      .toEqual(["copy-mark", "catchword", "copy-mark", "copy-mark"]);
    expect([continuation, interior, body].map(({ furniture }) => furniture)).toEqual([undefined, undefined, undefined]);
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
  it("reads the PP 49/2025 amending heading 'Pasall' as Pasal I only before a 'Beberapa ketentuan' intro", () => {
    const center = (text: string) => ({ ...line(text), align: "center" as const });
    const parser = createOfficialParser();
    parser.push([center("MEMUTUSKAN:"), line("Menetapkan PERATURAN PEMERINTAH TENTANG PERUBAHAN KEDUA."), center("Pasall"),
      line("Beberapa ketentuan dalam Peraturan Pemerintah Nomor 36 Tahun 2021 diubah sebagai berikut:"),
      line("1. Ketentuan Pasal 4 diubah sehingga berbunyi sebagai berikut:"), center("Pasal 4"), line("(1) Isi baru."),
      center("Pasal II"), line("Peraturan Pemerintah ini mulai berlaku pada tanggal diundangkan.")], "body");
    const roots = parser.finish();
    const carrier = roots.find((node) => node.label === "Pasal I");
    expect(carrier?.children[0]).toMatchObject({ kind: "amendment-item", label: "Angka 1" });
    expect(carrier?.children[0].children[0].label).toBe("Pasal 4");

    const plain = createOfficialParser();
    plain.push([center("MEMUTUSKAN:"), center("Pasall"), line("Dalam Peraturan ini yang dimaksud dengan:")], "body");
    expect(plain.finish().some((node) => node.label === "Pasal I")).toBe(false);
  });
  it("keeps a genuine next body article out of a numeric carrier's instruction targets (Pasal 98 vs target 9B)", () => {
    const center = (text: string) => ({ ...line(text), align: "center" as const });
    const parser = createOfficialParser();
    parser.push([center("Pasal 96"), line("Isi Pasal 96."), center("Pasal 97"),
      line("Beberapa ketentuan dalam Undang-Undang Nomor 1 Tahun 2009 diubah sebagai berikut:"),
      line("1. Di antara Pasal 9 dan Pasal 10 disisipkan 2 (dua) pasal, yakni Pasal 9A dan Pasal 9B sehingga berbunyi sebagai berikut:"),
      center("Pasal 9A"), line("Isi kutipan Pasal 9A."),
      center("Pasal 98"), line("Isi Pasal 98 undang-undang ini.")], "body");
    const roots = parser.finish();
    expect(roots.map((node) => node.label)).toEqual(["Pasal 96", "Pasal 97", "Pasal 98"]);
    expect(roots[1].children[0].children.map((node) => node.label)).toEqual(["Pasal 9A"]);
  });
  it("accepts bulleted and Roman-with-period headings only where they read as headings", () => {
    const parser = createOfficialParser();
    parser.push([line("Pasal 1"), line("Isi."), line("• Pasal 2"), line("Isi."), line("• Pasal 40"), line("Pasal i."),
      line("Pasal 3"), line("Isi.")], "body");
    expect(parser.finish().map((node) => node.label)).toEqual(["Pasal 1", "Pasal 2", "Pasal 3"]);
  });
});
