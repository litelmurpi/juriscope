import { describe, expect, it } from "vitest";
import { diffArticleText, parseRegulationText, scanArticleRisks } from "../src";

describe("legislative analysis", () => {
  it("retains chapter, section, article, ayat and letter structure", () => {
    const units = parseRegulationText("BAB II Hak\nBagian Kesatu\nPasal 7A\n(1) Penyedia wajib:\na. melapor;\n(2) laporan berkala.\nPasal 8 Izin berlaku.");
    const article = units.find(({ articleNumber }) => articleNumber === "Pasal 7A");
    expect(article).toMatchObject({
      chapterLabel: "BAB II Hak",
      partLabel: "Bagian Kesatu",
      body: "(1) Penyedia wajib:\na. melapor;\n(2) laporan berkala.",
      clauses: [{ ayat: "1", letters: ["a"] }, { ayat: "2", letters: [] }],
    });
    expect(units.at(-1)).toMatchObject({ articleNumber: "Pasal 8", body: "Izin berlaku." });
  });

  it("uses numbered fallback paragraphs and never drops a preamble", () => {
    expect(parseRegulationText("Draf kebijakan.\n\nPanduan pelaksanaan.").map(({ articleNumber, body }) => [articleNumber, body]))
      .toEqual([["Paragraf 1", "Draf kebijakan."], ["Paragraf 2", "Panduan pelaksanaan."]]);
    expect(parseRegulationText("Keterangan awal.\nPasal 1\nIsi pasal.")[0]?.body).toBe("Keterangan awal.");
  });

  it("diffs changed words and reconstructs each original version", () => {
    const oldText = "Warga wajib  lapor dalam 30 hari.";
    const newText = "Warga dapat  lapor dalam 60 hari.";
    const segments = diffArticleText(oldText, newText);
    expect(segments.filter(({ type }) => type === "del").map(({ value }) => value)).toEqual(["wajib", "30"]);
    expect(segments.filter(({ type }) => type === "add").map(({ value }) => value)).toEqual(["dapat", "60"]);
    expect(segments.filter(({ type }) => type !== "add").map(({ value }) => value).join("")).toBe(oldText);
    expect(segments.filter(({ type }) => type !== "del").map(({ value }) => value).join("")).toBe(newText);
  });

  it("handles documents with too many unrelated tokens for full diff", () => {
    const oldText = "awal " + "hapus ".repeat(2500) + "akhir";
    const newText = "awal " + "sisip ".repeat(2500) + "akhir";
    const segments = diffArticleText(oldText, newText);
    expect(segments[0]).toEqual({ type: "equal", value: "awal " });
    expect(segments.at(-1)).toEqual({ type: "equal", value: " akhir" });
    expect(segments.filter(({ type }) => type !== "add").map(({ value }) => value).join("")).toBe(oldText);
    expect(segments.filter(({ type }) => type !== "del").map(({ value }) => value).join("")).toBe(newText);
  });

  it("detects both modal directions, new vague language, and changed sanction amounts", () => {
    const oldText = "Penyedia dapat mendaftar. Pelanggar dikenai denda Rp1.000.000.";
    const newText = "Penyedia wajib mendaftar jika diperlukan. Pelanggar dikenai denda Rp2.000.000.";
    expect(scanArticleRisks(oldText, newText).map(({ code }) => code)).toEqual([
      "MODAL_SHIFT", "AMBIGUOUS_PHRASE", "SANCTION_CHANGE",
    ]);
    expect(scanArticleRisks(newText, newText)).toEqual([]);
    expect(scanArticleRisks("Warga wajib lapor dan dapat bertanya.", "Warga wajib lapor dan dapat bertanya setiap hari.")).toEqual([]);
    expect(scanArticleRisks("Denda sebesar Rp 1.000.000.", "Denda sebesar Rp1.000.000.")).toEqual([]);
    expect(scanArticleRisks("Masa izin 5 hari dan denda Rp1.000.", "Masa izin 7 hari dan denda Rp1.000.")).toEqual([]);
  });
});
