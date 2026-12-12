import type { OfficialDocument, OfficialDocumentResult, OfficialNode } from "./types";

export const INITIAL_READER_BYTE_BUDGET = 300_000;

export type FailedReason = Extract<OfficialDocumentResult, { state: "failed" }>["reason"];

export const FAILED_REASON_COPY: Record<FailedReason, { heading: string; message: string }> = {
  "scanned-needs-ocr": {
    heading: "Naskah pindaian sedang disiapkan",
    message: "Naskah resmi berupa hasil pindaian; teks sedang disiapkan.",
  },
  "needs-ingestion": {
    heading: "Naskah sangat panjang sedang disiapkan",
    message:
      "Naskah ini sangat besar sehingga perlu diproses terlebih dahulu agar tampil lengkap tanpa terpotong. Sementara itu, buka naskah resmi lewat tautan sumber.",
  },
  "no-source": {
    heading: "Naskah resmi belum tersedia",
    message: "Tautan berkas naskah resmi untuk peraturan ini belum tersedia di sumber rujukan.",
  },
  "source-unreachable": {
    heading: "Sumber naskah sedang tidak dapat dijangkau",
    message: "Peladen naskah resmi sedang tidak merespons. Coba muat ulang halaman atau buka tautan sumber.",
  },
  "not-pdf": {
    heading: "Format berkas sumber bukan PDF",
    message: "Tautan sumber tidak menyediakan berkas PDF peraturan yang dapat diekstrak menjadi teks.",
  },
  timeout: {
    heading: "Waktu muat naskah habis",
    message: "Pengunduhan atau pemrosesan naskah resmi melebihi batas waktu. Silakan muat ulang halaman.",
  },
  "rate-limited": {
    heading: "Permintaan ke sumber sedang dibatasi",
    message: "Sumber naskah resmi membatasi akses sementara. Coba muat ulang beberapa saat lagi.",
  },
  "parse-error": {
    heading: "Struktur naskah belum dapat diproses",
    message: "Teks pada naskah resmi belum dapat dipetakan secara otomatis ke struktur pasal.",
  },
};

export function toStubRootNode(node: OfficialNode): OfficialNode {
  return {
    id: node.id,
    kind: node.kind,
    label: node.label,
    ...(node.labelSource ? { labelSource: node.labelSource } : {}),
    heading: node.heading,
    lines: [],
    pageStart: node.pageStart,
    pageEnd: node.pageEnd,
    children: [],
  };
}

export function buildInitialReaderDocument(
  document: OfficialDocument,
  byteBudget = INITIAL_READER_BYTE_BUDGET,
): OfficialDocument {
  let usedBytes = 0;
  let budgetExceeded = false;
  let keptAny = false;

  const nodes = document.nodes.map((node) => {
    if (budgetExceeded) {
      return toStubRootNode(node);
    }
    const nodeBytes = Buffer.byteLength(JSON.stringify(node), "utf8");
    if (keptAny && usedBytes + nodeBytes > byteBudget) {
      budgetExceeded = true;
      // Split oversized container attachments (e.g. UU Cipta Kerja Lampiran I) into per-chapter stubs
      if (node.kind === "attachment" && node.children.length > 0 && node.lines.length <= 50) {
        const headerBytes = Buffer.byteLength(JSON.stringify({ ...node, children: [] }), "utf8");
        usedBytes += headerBytes;
        let childExceeded = false;
        const chunkedChildren = node.children.map((child) => {
          if (childExceeded) return toStubRootNode(child);
          const childBytes = Buffer.byteLength(JSON.stringify(child), "utf8");
          if (usedBytes + childBytes > byteBudget) {
            childExceeded = true;
            return toStubRootNode(child);
          }
          usedBytes += childBytes;
          return child;
        });
        return { ...node, children: chunkedChildren };
      }
      return toStubRootNode(node);
    }
    usedBytes += nodeBytes;
    keptAny = true;
    return node;
  });

  return budgetExceeded ? { ...document, nodes } : document;
}
