import { describe, expect, it } from "vitest";
import { createOfficialParser, type LayoutLine } from "../src/official-document";
import { markOfficialFurniture } from "../src/official-furniture";

// Samples come from the State Secretariat scans of Perppu 2/2022, PP 22/2021, PP 28/2025, UU 1/2023 and UU 6/2023.
const line = (text: string, indent = 0): LayoutLine => ({ text, indent, align: "left", page: 1 });
const center = (text: string): LayoutLine => ({ text, indent: 0, align: "center", page: 1 });
const labels = (nodes: { label: string | null }[]) => nodes.map(({ label }) => label);

describe("scanned page frame furniture", () => {
  function frame() {
    const rows: LayoutLine[] = [];
    const edges = new Map<LayoutLine, "top" | "bottom">();
    const page = (number: number, top: string[], body: string[] = [], bottom: string[] = []) => {
      for (const text of top) { const row = { ...line(text), page: number }; rows.push(row); edges.set(row, "top"); }
      for (const text of body) rows.push({ ...line(text), page: number });
      for (const text of bottom) { const row = { ...line(text), page: number }; rows.push(row); edges.set(row, "bottom"); }
    };
    const on = (number: number) => rows.filter((row) => row.page === number).map(({ text, furniture }) => [text, furniture ?? null]);
    return { rows, edges, page, on };
  }

  it("marks garbled folios, damaged headers and emblem debris by their position in the frame", () => {
    const { rows, edges, page, on } = frame();
    page(1, ["SALINAN", "PRESIDEN", "REPUBLIK INDONESIA"], ["PERATURAN PEMERINTAH"]);
    for (const number of [10, 11, 12]) page(number, ["PRESIDEN", "REPUBLIK INDONESIA", `-${number}-`], ["Teks pasal."]);
    page(100, ["PRESIDEN", "REPUBLIK INDONESIA", "- I[,0 -", "(3) Rencana Perlinirirlgan dan Pengelolaan Mutu Air"]);
    page(102, [", _r._ -,- -", "\" ", "PRESIDEN", "REPUELIK INDONESIA", "-ro2-", "b. pelaksanaan pengurangan, penggunaan kembali,"]);
    page(82, ["t", "EEtrEIEtrN", "rrflrl:IfrtTrt rrlEm", "-42-", "(21 Jika Setiap Orang sebagaimana dimaksud pada ayat (1)"]);
    page(117, ["PRESIDET{", "REFUBUK INDOilESI,A", "-tt7-", "c. memenuhi wakhr kerja paling lama 3 (tiga) jam dalam"]);
    markOfficialFurniture(rows, edges);
    expect(on(1)[0]).toEqual(["SALINAN", null]);
    expect(on(100).map(([, kind]) => kind)).toEqual(["running-header", "running-header", "page-number", null]);
    expect(on(102).map(([, kind]) => kind)).toEqual(["running-header", "running-header", "running-header", "running-header", "page-number", null]);
    expect(on(82).map(([, kind]) => kind)).toEqual(["running-header", "running-header", "running-header", "page-number", null]);
    expect(on(117).map(([, kind]) => kind)).toEqual(["running-header", "running-header", "page-number", null]);
  });

  it("leaves a dash line alone when text precedes it, it is a dash list item, or folios are not corroborated", () => {
    const { rows, edges, page, on } = frame();
    for (const number of [10, 11, 12]) page(number, ["PRESIDEN", "REPUBLIK INDONESIA", `-${number}-`], ["Teks pasal."]);
    page(120, ["menjadi dasar penerbitan izin ekspor yang", "- t20 -"]);
    page(121, ["PRESIDEN", "REPUBLIK INDONESIA", "- dan"]);
    markOfficialFurniture(rows, edges);
    expect(on(120).map(([, kind]) => kind)).toEqual([null, null]);
    expect(on(121).at(-1)).toEqual(["- dan", null]);

    const single = frame();
    single.page(5, ["PRESIDEN", "REPUBLIK INDONESIA", "- I[,0 -"]);
    single.page(6, ["PRESIDEN", "REPUBLIK INDONESIA", "-ro2-"]);
    markOfficialFurniture(single.rows, single.edges);
    expect(single.on(5)[2]).toEqual(["- I[,0 -", null]);
    expect(single.on(6)[2]).toEqual(["-ro2-", null]);
  });

  it("marks repeated SK No stamps whose trailing A was read as 4/8 or glued, but not a stamp merged with text", () => {
    const { rows, edges, page, on } = frame();
    page(32, [], ["alasan penolakan melalui Sistem OSS."], ["SK No 2518624"]);
    page(33, [], ["Teks."], ["SK No 160z141 A"]);
    page(34, [], ["Teks."], ["SK No2737MA"]);
    page(35, [], ["Teks."], ["SK No 161l l0 A"]);
    page(36, [], ["Teks."], ["SK No 17604/. A"]);
    page(54, [], ["b. pemeriksaan formulir kerangka acuan;"], ["SK No251840A   c. penyusunan ."]);
    markOfficialFurniture(rows, edges);
    for (const number of [32, 33, 34, 35, 36]) expect(on(number).at(-1)?.[1]).toBe("copy-mark");
    expect(on(54).at(-1)).toEqual(["SK No251840A   c. penyusunan .", null]);
  });
});

describe("OCR-tolerant omnibus structure", () => {
  it("reads Perppu 2/2022 'Pasal I' inside a numeric carrier as Pasal 1 and keeps later carriers nesting", () => {
    const parser = createOfficialParser();
    parser.push([
      center("Pasal 25"), line("Beberapa ketentuan dalam Undang-Undang Nomor 6 Tahun"),
      line("2Ol7 lenlang Arsitek (Lembaran Negara Republik Indonesia"),
      line("Republik Indonesia Nomor 6108) diubah sebagai berikut:"),
      line("1   Ketentuan Pasal I diubah sehingga berbunyi sebagai"), line("berikut:"),
      line("Pasal I", 5), line("Dalam Undang-Undang ini yang dimaksud dengan:"),
      line("2. Ketentuan Pasal 5 diubah sehingga berbunyi sebagai berikut:"), center("Pasal 5"), line("Isi."),
      center("Pasal 26"), line("Perizinan Berusaha terdiri atas sektor:"),
      center("Pasal 27"), line("Beberapa ketentuan dalam Undang-Undang Nomor 3l Tahun 2004 tentang Perikanan"),
      line("diubah sebagai berikut:"), line("1   Ketentuan Pasal 1 diubah sehingga berbunyi sebagai"), line("berikut:"),
      center("Pasal 1"), line("Isi."),
    ], "body");
    const nodes = parser.finish();
    expect(labels(nodes)).toEqual(["Pasal 25", "Pasal 26", "Pasal 27"]);
    expect(nodes[0].children.map((item) => [item.label, labels(item.children)])).toEqual([
      ["Angka 1", ["Pasal 1"]], ["Angka 2", ["Pasal 5"]],
    ]);
    expect(labels(nodes[2].children)).toEqual(["Angka 1"]);
    expect(parser.issues.some((issue) => issue.includes('"Pasal I" → "Pasal 1"'))).toBe(true);
  });

  it("keeps a real amending law's Pasal I and Pasal II roman", () => {
    const parser = createOfficialParser();
    parser.push([
      center("Pasal I"), line("Beberapa ketentuan dalam Undang-Undang Nomor 1 Tahun 2020 diubah sebagai berikut:"),
      line("1. Ketentuan Pasal 3 diubah sehingga berbunyi sebagai berikut:"), center("Pasal 3"), line("Isi."),
      center("Pasal II"), line("Undang-Undang ini mulai berlaku pada tanggal diundangkan."),
    ], "body");
    expect(labels(parser.finish())).toEqual(["Pasal I", "Pasal II"]);
  });

  it("reads damaged amendment ordinals only where sequence and instruction wording corroborate them", () => {
    const damaged: Record<number, string> = {
      15: "5. Ketentuan Pasal 88 diubah sehingga berbunyi sebagai", // dropped leading digit, witnessed by 16
      17: "17. Pasal68 dihapus",
      18: "18. Pasal 164dihapus.",
      19: "lg. Ketentuan Pasal 22 diubah sehingga berbunyi sebagai",
      21: "21. Ketentatan Pasal 128 diubah sehingga berbunyi sebagai",
      22: "22. Di ar:lara Pasal 77 dan Pasal 78 disisipkan2 (dua) pasal,",
      23: "23. Ketentuan Pasal 13 diubatr sehingga berbunyi sebagai",
      24: "24. Pasa1 167dihapus.",
    };
    const numbers = Array.from({ length: 25 }, (_, index) => index + 1);
    const list = "5. ketentuan mengenai tata cara diatur dengan Peraturan Menteri.";
    const parser = createOfficialParser();
    parser.push([
      center("Pasal 33"), line("Beberapa ketentuan dalam Undang-Undang Nomor 13 Tahun 2O1O tentang Hortikultura diubah sebagai berikut:"),
      ...numbers.flatMap((number) => [
        line(damaged[number] ?? `${number}. Ketentuan Pasal ${number + 100} diubah sehingga berbunyi sebagai`), line("berikut:"),
      ]),
      line(list),
    ], "body");
    const [carrier] = parser.finish();
    expect(labels(carrier.children)).toEqual(numbers.map((number) => `Angka ${number}`));
    expect(carrier.children.at(-1)?.lines.at(-1)?.text).toBe(list);
  });

  it("does not promote an unwitnessed short ordinal", () => {
    const parser = createOfficialParser();
    parser.push([
      center("Pasal 33"), line("Beberapa ketentuan dalam Undang-Undang Nomor 13 Tahun 2010 diubah sebagai berikut:"),
      ...Array.from({ length: 13 }, (_, index) => line(`${index + 1}. Ketentuan Pasal ${index + 60} diubah sehingga berbunyi sebagai berikut:`)),
      line("14. Ketentuan Pasal 73 diubah sehingga berbunyi sebagai berikut:"),
      line("5. Ketentuan Pasal 88 diubah sehingga berbunyi sebagai berikut:"),
      line("20. Ketentuan Pasal 90 diubah sehingga berbunyi sebagai berikut:"),
    ], "body");
    expect(labels(parser.finish()[0].children).slice(12)).toEqual(["Angka 13", "Angka 14", "Angka 20"]);
  });

  it("detects single-article and listed omnibus carriers despite 'Tal:un' and 'diubal:'", () => {
    const parser = createOfficialParser();
    parser.push([
      center("Pasal 75"), line("Ketentuan Pasal 15 Undang-Undang Nomor 2 Tal:un 2OO2"),
      line("tentang Kepolisian Negara Republik Indonesia diubah"), line("sehingga berbunyi sebagai berikut:"),
      center("Pasal 15"), line("Isi pasal yang diubah."),
      center("Pasal 76"), line("Isi."),
      center("PasalTT"), line("Beberapa ketentuan dalam Undang-Undang Nomor 25"),
      line("Tahun 2OO7 lenlang Penanaman Modal diubal:"), line("sebagai berikut:"),
      line("1   Ketentuan Pasal 2 diubah sehingga berbunyi sebagai"), line("berikut:"), center("Pasal 2"), line("Isi."),
    ], "body");
    const nodes = parser.finish();
    expect(labels(nodes)).toEqual(["Pasal 75", "Pasal 76", "Pasal 77"]);
    expect(labels(nodes[0].children)).toEqual(["Pasal 15"]);
    expect(labels(nodes[2].children)).toEqual(["Angka 1"]);
  });

  it("accepts a damaged centred heading only as the next article number", () => {
    const parser = createOfficialParser();
    const reference = "sebagaimana dimaksud dalam Pasai 1.06";
    parser.push([
      center("Pasal 278"), line("Isi."), center("Pasal 27c)"), line("Isi."),     // PP 22/2021 hlm. 189: Pasal 279
      center("Pasal 303"), line("Isi."), center("Irasal ,3O4"), line("Isi."),    // hlm. 203: Pasal 304
      center("Fa:.sal I57"), line("Isi."),        // "5" reads as a digit other than the expected 6 (305): text
      center("Pasnl 90"), line(reference),        // a different number: text
      center("Pasal 16"), line("Isi."),           // a clean heading keeps its own number
    ], "body");
    const nodes = parser.finish();
    expect(labels(nodes)).toEqual(["Pasal 278", "Pasal 279", "Pasal 303", "Pasal 304", "Pasal 16"]);
    expect(nodes[3].lines.map(({ text }) => text)).toEqual(["Irasal ,3O4", "Isi.", "Fa:.sal I57", "Isi.", "Pasnl 90", reference]);
  });

  it("marks a bottom catchword whose next-page heading has an OCR-damaged keyword", () => {
    // PP 22/2021 hlm. 79-80: "Pasal 90" above the stamp, "Pasnl 90" heading the next page.
    // Negative: "Pasal 7" above a stamp is text when the next page starts with a different article.
    const rows: LayoutLine[] = [
      { ...line("perundanga n -undangan."), page: 79 }, { ...line("Pasal 90"), page: 79 }, { ...line("SK No 084580 A"), page: 79 },
      { ...center("Pasnl 90"), page: 80 }, { ...line("(1) Perubahan Persetujuan Lingkungan"), page: 80 },
      { ...line("Pasal 7"), page: 81 }, { ...line("SK No 084582 A"), page: 81 }, { ...center("Pasal 8"), page: 82 },
    ];
    const edges = new Map<LayoutLine, "top" | "bottom">();
    for (const row of rows) if (/^SK No/.test(row.text)) edges.set(row, "bottom");
    markOfficialFurniture(rows, edges);
    const kind = (text: string) => rows.find((row) => row.text === text)?.furniture;
    expect(kind("Pasal 90")).toBe("catchword");
    expect(kind("Pasal 7")).toBeUndefined();
    expect(kind("Pasnl 90")).toBeUndefined();
  });
});
