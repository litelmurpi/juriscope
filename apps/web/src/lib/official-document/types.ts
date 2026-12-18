export type OfficialNodeKind =
  | "title"            // judul & nomor peraturan, "DENGAN RAHMAT TUHAN YANG MAHA ESA", jabatan pembentuk
  | "considering"      // Menimbang
  | "observing"        // Mengingat
  | "approval"         // "Dengan Persetujuan Bersama ..." / MEMUTUSKAN / Menetapkan
  | "chapter"          // BAB
  | "part"             // Bagian
  | "paragraph"        // Paragraf
  | "article"          // Pasal (angka atau romawi)
  | "amendment-item"   // angka perubahan di dalam Pasal I peraturan perubahan, berisi pasal yang diubah/disisipkan
  | "closing"          // ketentuan penutup penandatanganan, pengesahan, pengundangan, LN
  | "elucidation"      // PENJELASAN (root)
  | "elucidation-general"
  | "elucidation-article"
  | "attachment"       // LAMPIRAN
  | "text";            // blok teks lain yang tidak masuk kategori di atas (tidak boleh ada teks sumber yang hilang)

export interface OfficialLine {
  text: string;                 // teks baris apa adanya dari sumber
  indent: number;               // tingkat indentasi relatif (0 = rata kiri isi), dari posisi x sumber
  align: "left" | "center" | "right" | "justify";
  emphasis?: "bold" | "italic"; // bila terdeteksi dari font sumber
  page: number;                 // halaman PDF sumber (1-based, kumulatif lintas berkas)
  cells?: string[];             // bila baris ini baris tabel (lampiran), sel per kolom berurutan
  furniture?: "running-header" | "page-number" | "catchword" | "copy-mark";
}

export interface OfficialNode {
  id: string;            // anchor stabil & unik: "bab-i", "bagian-kesatu-bab-ii", "pasal-1", "pasal-i-angka-3-pasal-5", "penjelasan-pasal-1", "lampiran-1"
  kind: OfficialNodeKind;
  label: string | null;  // "BAB I", "Pasal 1", "Angka 3"
  labelSource?: "normalized";
  heading: string | null;// "KETENTUAN UMUM"
  lines: OfficialLine[]; // isi node sendiri (tanpa anak), urutan sesuai sumber
  pageStart: number;
  pageEnd: number;
  children: OfficialNode[];
}

export interface OfficialDocument {
  frbr: string;                       // "akn/id/act/uu/2008/11"
  sources: { url: string; role: "body" | "elucidation" | "attachment" | "combined"; pages: number }[];
  pageCount: number;
  extraction: {
    method: "text-layer" | "ocr";
    parserVersion: string;
    extractedAt: string;              // ISO
    coverage: number;                 // 0..1 rasio karakter text-layer sumber yang masuk ke nodes, dikali porsi halaman ber-text layer (halaman OCR tidak terukur)
    issues: string[];                 // catatan jujur bila ada bagian yang meragukan
    lowTextQuality?: boolean;         // text layer PDF berisi banyak glyph hasil OCR penerbit ("Da1am", "lndonesia", "FRESIDEN")
  };
  nodes: OfficialNode[];              // root berurutan sesuai sumber
}

export interface OfficialOutlineItem { id: string; kind: OfficialNodeKind; label: string | null; labelSource?: "normalized"; heading: string | null; depth: number; pageStart: number; }

export const MISSING_CATALOG_PDF_PREFIX = "Berkas PDF dari katalog tidak dapat dimuat: ";

export function missingCatalogPdfs(document: OfficialDocument): string[] {
  // Existing persisted documents record missing PDFs in these extraction issues.
  return document.extraction.issues
    .filter((issue) => issue.startsWith(MISSING_CATALOG_PDF_PREFIX))
    .map((issue) => issue.slice(MISSING_CATALOG_PDF_PREFIX.length));
}

export type OfficialDocumentResult =
  | { state: "ready"; document: OfficialDocument; outline: OfficialOutlineItem[] }
  | { state: "failed"; reason: "no-source" | "source-unreachable" | "not-pdf" | "scanned-needs-ocr" | "needs-ingestion" | "timeout" | "rate-limited" | "parse-error"; sourceUrl: string | null; detail?: string };
