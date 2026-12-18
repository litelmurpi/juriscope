import { regulationExamples } from "@/lib/regulation-examples";
import type { ComparisonSource, SandboxAnalyzeResponse, WorkspaceErrorCode } from "@/lib/workspace/contract";

const DRAFT_STORAGE_KEY = "juriscope:pending-comparison";

export type CompareInputMode = "pdf" | "paste";

export type PendingComparisonDraft = {
  retryId: string;
  title: string;
  source: ComparisonSource;
  oldLabel: string;
  newLabel: string;
  oldText: string;
  newText: string;
  oldMode: CompareInputMode;
  newMode: CompareInputMode;
  analysis?: SandboxAnalyzeResponse;
  autoSave: boolean;
};

export function savePendingComparisonDraft(draft: PendingComparisonDraft): boolean {
  try {
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function readPendingComparisonDraft(): PendingComparisonDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.retryId !== "string" ||
      typeof record.title !== "string" ||
      typeof record.oldLabel !== "string" ||
      typeof record.newLabel !== "string" ||
      typeof record.oldText !== "string" ||
      typeof record.newText !== "string"
    ) {
      return null;
    }
    return {
      retryId: record.retryId,
      title: record.title,
      source: record.source === "pdf" || record.source === "regulation" ? record.source : "paste",
      oldLabel: record.oldLabel,
      newLabel: record.newLabel,
      oldText: record.oldText,
      newText: record.newText,
      oldMode: record.oldMode === "pdf" ? "pdf" : "paste",
      newMode: record.newMode === "pdf" ? "pdf" : "paste",
      analysis: record.analysis as SandboxAnalyzeResponse | undefined,
      autoSave: Boolean(record.autoSave),
    };
  } catch {
    return null;
  }
}

export function clearPendingComparisonDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage access failures.
  }
}

export function buildQuickExampleInput() {
  const example = regulationExamples.umkm;
  const oldText = example.articles.map((a) => `Pasal ${a.number}\n${a.before}`).join("\n\n");
  const newText = example.articles.map((a) => `Pasal ${a.number}\n${a.after}`).join("\n\n");
  return {
    title: example.title,
    oldLabel: "Versi lama (Contoh)",
    newLabel: "Versi baru (Contoh)",
    oldText,
    newText,
  };
}

export type SideErrorInfo = {
  code: WorkspaceErrorCode | "network_error";
  title: string;
  message: string;
  suggestPaste: boolean;
};

export function describeSandboxError(
  code: WorkspaceErrorCode | "network_error",
  side?: "old" | "new",
): SideErrorInfo {
  const sideLabel = side === "old" ? "versi lama" : side === "new" ? "versi baru" : "dokumen";
  switch (code) {
    case "file_too_large":
      return {
        code,
        title: "PDF melebihi 4 MB",
        message: `Berkas ${sideLabel} melebihi 4 MB. Pilih PDF yang lebih kecil atau tempel teksnya.`,
        suggestPaste: true,
      };
    case "unsupported_format":
      return {
        code,
        title: "Format berkas tidak didukung",
        message: `Berkas ${sideLabel} bukan PDF teks yang dapat diproses. Pilih file .pdf atau tempel teksnya.`,
        suggestPaste: true,
      };
    case "scanned_or_empty_pdf":
      return {
        code,
        title: "Teks berkas tidak terbaca.",
        message: "Untuk foto atau PDF scan, salin teks lalu tempel di sini. Pembacaan gambar (OCR) belum tersedia.",
        suggestPaste: true,
      };
    case "text_too_long":
      return {
        code,
        title: "Teks melebihi 50.000 karakter",
        message: `Teks ${sideLabel} melebihi batas 50.000 karakter. Kurangi sebagian teks lalu coba lagi.`,
        suggestPaste: false,
      };
    case "empty_input":
      return {
        code,
        title: `Isi ${sideLabel} belum diisi`,
        message: `Pilih berkas PDF atau tempel teks untuk ${sideLabel} terlebih dahulu.`,
        suggestPaste: false,
      };
    case "storage_unavailable":
      return {
        code,
        title: "Penyimpanan belum tersedia",
        message: "Layanan penyimpanan akun sedang tidak tersedia. Coba simpan ulang sebentar lagi.",
        suggestPaste: false,
      };
    default:
      return {
        code,
        title: "Gagal menganalisis perbandingan",
        message: "Permintaan gagal diproses. Input yang sudah Anda isi tetap tersimpan.",
        suggestPaste: false,
      };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
