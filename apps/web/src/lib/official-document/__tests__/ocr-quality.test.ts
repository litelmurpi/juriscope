import { describe, expect, it } from "vitest";
import { findOcrGlyphs } from "../extract";
import { isGarbledTextLayerLine, repairOcrLines } from "../layout";
import type { OfficialNode } from "../types";

const node = (texts: string[], furniture = false): OfficialNode => ({
  id: "pasal-1", kind: "article", label: "Pasal 1", heading: null, pageStart: 1, pageEnd: 1, children: [],
  lines: texts.map((text) => ({ text, align: "left", page: 1, indent: 0, ...(furniture ? { furniture: "running-header" as const } : {}) })),
});

describe("findOcrGlyphs", () => {
  it("finds publisher OCR glyphs seen in Perppu 2/2022, UU 1/2023 and PP 28/2024 text layers", () => {
    const found = findOcrGlyphs([node([
      "Da1am menjatuhkan putusan berupa tindakan, hakim wajib",
      "5. Pemerintah Pusat adalah Presiden Republik lndonesia",
      "pertahanan keamanan, dan lingkung€rn hidup",
    ])]);
    expect(found).toEqual(["a1a", "lndonesia", "g€"]);
  });

  it("ignores clean legal text, ayat numbers, and lines already marked as furniture", () => {
    expect(findOcrGlyphs([
      node(["(1) Setiap Orang berhak atas Rp1.000.000.000,00 dan Pasal 10 ayat (1a)."]),
      node(["FRESIDEN"], true),
    ])).toEqual([]);
  });
});

describe("OCR repairs proven by the text itself (UU 1/2024)", () => {
  const repaired = (texts: string[]) => {
    const { lines } = node(texts);
    repairOcrLines(lines);
    return lines.map(({ text }) => text);
  };

  it("reads O as 0 only inside thousands-grouped amounts", () => {
    expect(repaired([
      "denda paling banyak Rp1.0O0.0O0.000,00 (satu miliar rupiah).",
      "atau Rp 1.000.O0O.0O0,00 dan Rp1.0OO.0O0.000,0O",
      "Pasal 4O dan Organisasi 1.0O tetap",
    ])).toEqual([
      "denda paling banyak Rp1.000.000.000,00 (satu miliar rupiah).",
      "atau Rp 1.000.000.000,00 dan Rp1.000.000.000,00",
      "Pasal 4O dan Organisasi 1.0O tetap",
    ]);
  });

  it("repairs ayat markers only where the article's own sequence expects them", () => {
    expect(repaired(["(1) Pelanggaran dikenai sanksi.", "(21 Sanksi administratif berupa:", "l2al Ayat sisipan.",
      "(l) bukan urutan.", "(21 Kembali.", "l3l Penyidikan.", "(51 Tidak berurutan."])).toEqual([
      "(1) Pelanggaran dikenai sanksi.", "(2) Sanksi administratif berupa:", "(2a) Ayat sisipan.",
      "(l) bukan urutan.", "(2) Kembali.", "(3) Penyidikan.", "(51 Tidak berurutan."]);
  });

  it("leaves a wrapped date or lowercase continuation that only looks like a damaged marker", () => {
    expect(repaired(["(1) Berlaku sejak tanggal", "(2) Laporan disampaikan paling lambat tanggal", "(31 Desember 2024.",
      "(31 dan seterusnya."])).toEqual(["(1) Berlaku sejak tanggal", "(2) Laporan disampaikan paling lambat tanggal",
      "(31 Desember 2024.", "(31 dan seterusnya."]);
  });

  it("repairs inline ayat references only right after 'ayat ('", () => {
    expect(repaired(["dimaksud pada ayat (ll, ayat (21, dan ayat (2al diatur", "dalam Pasal 278 ayat (21", "ayat (11) tetap"]))
      .toEqual(["dimaksud pada ayat (1), ayat (2), dan ayat (2a) diatur", "dalam Pasal 278 ayat (2)", "ayat (11) tetap"]);
  });

  it("drops the scanned letterhead noise but keeps damaged words and Roman headings", () => {
    expect(isGarbledTextLayerLine(":Ili iirl. IIIilNIinIiiEIA")).toBe(true);
    expect(isGarbledTextLayerLine("TI.I JTFIIIilNFIEFI;FIA")).toBe(true);
    expect(isGarbledTextLayerLine("Lirni,i:h I33;")).toBe(false);
    expect(isGarbledTextLayerLine("LAMPIRAN III")).toBe(false);
    expect(isGarbledTextLayerLine("Sertilikat Elektronik yang dimiliki")).toBe(false);
  });
});
