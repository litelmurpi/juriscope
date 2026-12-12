import { describe, expect, it } from "vitest";
import {
  hasInternalPasalMention,
  INLINE_PASAL_RE,
  isExternalPasalMatch,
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
});
