import type { OfficialLine } from "./types";

export interface VerifiedOrdinalCorrection {
  frbr: string;
  sourceUrl: string;
  page: number;
  pattern: RegExp;
  ordinal: number;
  reason: string;
}

/**
 * Tabel koreksi ordinal terverifikasi terhadap citra halaman PDF resmi.
 * Dipakai hanya ketika glif text-layer rusak dan tidak memiliki angka tetangga yang cukup
 * untuk disimpulkan secara deterministik oleh parser. Teks baris asli tetap dipertahankan.
 */
export const VERIFIED_ORDINAL_CORRECTIONS: readonly VerifiedOrdinalCorrection[] = [
  {
    frbr: "akn/id/act/uu/2023/6",
    sourceUrl: "https://peraturan.go.id/files/uu-no-6-tahun-2023.pdf",
    page: 676,
    pattern: /^I\s+Ketentuan Pasal 36 diubah sehingga berbunyi sebagai$/,
    ordinal: 9,
    reason: "Citra halaman 676 PDF resmi menampilkan angka '9' yang terekstrak sebagai glif 'I'.",
  },
  {
    frbr: "akn/id/act/uu/2023/6",
    sourceUrl: "https://peraturan.go.id/files/uu-no-6-tahun-2023.pdf",
    page: 677,
    pattern: /^L2\.\s+Ketentuan Pasal 46 diubah sehingga berbunyi sebagai$/,
    ordinal: 12,
    reason: "Citra halaman 677 PDF resmi menampilkan angka '12' yang terekstrak sebagai glif 'L2.'.",
  },
  {
    frbr: "akn/id/act/pp/2025/6",
    sourceUrl: "https://peraturan.bpk.go.id/Download/375603/PP%20Nomor%206%20Tahun%202025.pdf",
    page: 8,
    pattern: /^lO\.\s+Ketentuan Pasal 4O diubah, sehingga Pasal 4O berbunyi$/,
    ordinal: 10,
    reason: "Citra halaman 8 PDF resmi menampilkan angka 10 untuk perubahan Pasal 40.",
  },
];

export function resolveVerifiedOrdinals(
  frbr: string,
  sourceUrl: string,
  lines: readonly OfficialLine[],
): Map<OfficialLine, number> {
  const matches = VERIFIED_ORDINAL_CORRECTIONS.filter(
    (entry) => entry.frbr === frbr && entry.sourceUrl === sourceUrl,
  );
  const verified = new Map<OfficialLine, number>();
  if (!matches.length) return verified;
  for (const line of lines) {
    const text = line.text.trim();
    for (const entry of matches) {
      if (line.page === entry.page && entry.pattern.test(text)) {
        verified.set(line, entry.ordinal);
        break;
      }
    }
  }
  return verified;
}
