import { describe, expect, it } from "vitest";
import {
  findInlinePasalRefs,
  hasInternalPasalMention,
  INLINE_PASAL_RE,
  isExternalPasalMatch,
  pairSplitDiffLines,
} from "../official-reader-utils";

describe("official-reader-utils self-reference detection", () => {
  it("treats self-referential instrument phrases ('ini') as internal references", () => {
    const cases = [
      { text: "Sebagaimana dimaksud dalam Pasal 4 ayat (1) Peraturan ini.", target: "4" },
      { text: "Ketentuan dalam Pasal 5 Undang-Undang ini berlaku sejak diundangkan.", target: "5" },
      { text: "Dimaksud pada Pasal 3 Peraturan Pemerintah ini tetap berlaku.", target: "3" },
      { text: "Sanksi sesuai Pasal 7 Peraturan Daerah ini dikenakan secara bertahap.", target: "7" },
      { text: "Merujuk pada Pasal 8 Peraturan Presiden ini.", target: "8" },
      { text: "Diatur lebih lanjut dalam Pasal 9 Peraturan Menteri ini.", target: "9" },
      { text: "Sebagaimana dimaksud pada Pasal 10 Perppu ini.", target: "10" },
      { text: "Sebagaimana dimaksud dalam Pasal 5 Peraturan Menteri Keuangan ini.", target: "5" },
      { text: "Ketentuan Pasal 4 Peraturan Daerah Provinsi Lampung ini.", target: "4" },
    ];

    for (const { text, target } of cases) {
      const match = Array.from(text.matchAll(INLINE_PASAL_RE))[0];
      expect(match).toBeDefined();
      const endIdx = (match.index ?? 0) + match[0].length;
      expect(isExternalPasalMatch(text, endIdx)).toBe(false);
      expect(hasInternalPasalMention(text, target)).toBe(true);
    }
  });

  it("treats references to numbered external regulations as external", () => {
    const cases = [
      { text: "Melanggar ketentuan Pasal 27 UU 11/2008 tentang ITE.", target: "27" },
      { text: "Mengacu pada Pasal 5 Peraturan Pemerintah Nomor 10 Tahun 2020.", target: "5" },
      { text: "Sesuai Pasal 12 ayat (2) Undang-Undang Nomor 1 Tahun 2023.", target: "12" },
      { text: "Ketentuan Pasal 3 Peraturan Daerah Nomor 4 Tahun 2022.", target: "3" },
      { text: "Merujuk Pasal 5 Peraturan Menteri Keuangan Nomor 12 Tahun 2024.", target: "5" },
      { text: "Merujuk Pasal 5 Peraturan Menteri Keuangan Nomor 12 Tahun 2024 ini.", target: "5" },
    ];

    for (const { text, target } of cases) {
      const match = Array.from(text.matchAll(INLINE_PASAL_RE))[0];
      expect(match).toBeDefined();
      const endIdx = (match.index ?? 0) + match[0].length;
      expect(isExternalPasalMatch(text, endIdx)).toBe(true);
      expect(hasInternalPasalMention(text, target)).toBe(false);
    }
  });

  it("distinguishes mixed internal and external mentions in the same sentence", () => {
    const text =
      "Pasal 4 ayat (1) Peraturan ini berlaku kecuali ditentukan lain dalam Pasal 4 UU 11/2008.";
    expect(hasInternalPasalMention(text, "4")).toBe(true);

    const matches = Array.from(text.matchAll(INLINE_PASAL_RE));
    expect(matches).toHaveLength(2);
    expect(isExternalPasalMatch(text, (matches[0].index ?? 0) + matches[0][0].length)).toBe(false);
    expect(isExternalPasalMatch(text, (matches[1].index ?? 0) + matches[1][0].length)).toBe(true);
  });

  it("supports lowercase article letter suffixes such as Pasal 27a for internal and inline refs", () => {
    const internalText = "Ketentuan sebagaimana dimaksud dalam Pasal 27a Peraturan ini.";
    const externalText = "Setiap orang dilarang melanggar Pasal 27a UU 11/2008.";
    const inlineText =
      "Merujuk pada Pasal 27a, pasal 28 b Peraturan ini, Pasal 1, serta Pasal 27c UU 1/2024.";

    const match = Array.from(internalText.matchAll(new RegExp(INLINE_PASAL_RE.source, INLINE_PASAL_RE.flags)))[0];
    expect(match?.[1]).toBe("27a");
    expect(hasInternalPasalMention(internalText, "27A")).toBe(true);
    expect(hasInternalPasalMention(externalText, "27A")).toBe(false);

    const anchorMap = new Map([
      ["1", "pasal-1"],
      ["27A", "pasal-27a"],
      ["27C", "pasal-27c"],
      ["28B", "pasal-28b"],
    ]);
    const segments = findInlinePasalRefs(inlineText, "1", anchorMap);
    expect(segments).toEqual([
      {
        start: inlineText.indexOf("Pasal 27a"),
        end: inlineText.indexOf("Pasal 27a") + "Pasal 27a".length,
        rawText: "Pasal 27a",
        normalizedNumber: "27A",
        targetId: "pasal-27a",
      },
      {
        start: inlineText.indexOf("pasal 28 b"),
        end: inlineText.indexOf("pasal 28 b") + "pasal 28 b".length,
        rawText: "pasal 28 b",
        normalizedNumber: "28B",
        targetId: "pasal-28b",
      },
    ]);
  });

  it("pairs split diff lines into horizontally aligned rows with null placeholders", () => {
    const pairs = pairSplitDiffLines([
      {
        type: "context",
        oldLineNumber: 1,
        newLineNumber: 1,
        segments: [{ type: "equal", text: "Ayat (1) tetap." }],
        text: "Ayat (1) tetap.",
      },
      {
        type: "del",
        oldLineNumber: 2,
        newLineNumber: null,
        segments: [{ type: "del", text: "Kalimat lama 1." }],
        text: "Kalimat lama 1.",
      },
      {
        type: "del",
        oldLineNumber: 3,
        newLineNumber: null,
        segments: [{ type: "del", text: "Kalimat lama 2." }],
        text: "Kalimat lama 2.",
      },
      {
        type: "add",
        oldLineNumber: null,
        newLineNumber: 2,
        segments: [{ type: "add", text: "Kalimat baru 1." }],
        text: "Kalimat baru 1.",
      },
      {
        type: "context",
        oldLineNumber: 4,
        newLineNumber: 3,
        segments: [{ type: "equal", text: "Ayat (3) tetap." }],
        text: "Ayat (3) tetap.",
      },
    ]);

    expect(pairs).toHaveLength(4);
    expect(pairs[0]?.left?.text).toBe("Ayat (1) tetap.");
    expect(pairs[0]?.right?.text).toBe("Ayat (1) tetap.");
    expect(pairs[1]?.left?.text).toBe("Kalimat lama 1.");
    expect(pairs[1]?.right?.text).toBe("Kalimat baru 1.");
    expect(pairs[2]?.left?.text).toBe("Kalimat lama 2.");
    expect(pairs[2]?.right).toBeNull();
    expect(pairs[3]?.left?.text).toBe("Ayat (3) tetap.");
    expect(pairs[3]?.right?.text).toBe("Ayat (3) tetap.");
  });
});
