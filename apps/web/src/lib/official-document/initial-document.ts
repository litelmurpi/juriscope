import type { OfficialDocumentResult, OfficialNode } from "./types";

const INLINE_READER_BYTE_BUDGET = 300_000;
export const INITIAL_READER_BYTE_BUDGET = 1_000_000;

type ReadyDocument = Extract<OfficialDocumentResult, { state: "ready" }>;
export type InitialReaderResult = OfficialDocumentResult | { state: "deferred" };

export type FailedReason = Extract<OfficialDocumentResult, { state: "failed" }>["reason"];

export const FAILED_REASON_COPY: Record<FailedReason, { heading: string; message: string }> = {
  "scanned-needs-ocr": {
    heading: "Teks pindaian belum tersedia",
    message: "Buka PDF resmi untuk membaca naskah ini.",
  },
  "needs-ingestion": {
    heading: "Naskah sangat panjang",
    message:
      "Ukuran atau jumlah halaman naskah ini melampaui batas ekstraksi langsung. Kamu tetap bisa membuka naskah lengkapnya melalui tautan resmi di bawah.",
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

function serializedBytes(value: object) {
  return Buffer.byteLength(JSON.stringify(value), "utf8");
}

function firstArticlePath(nodes: OfficialNode[]): OfficialNode[] {
  for (const node of nodes) {
    if (node.kind === "article" && node.lines.some((line) => !line.furniture && line.text.trim())) {
      return [node];
    }
    const childPath = firstArticlePath(node.children);
    if (childPath.length) return [node, ...childPath];
  }
  return [];
}

function projectNode(node: OfficialNode, articlePath: Set<string>): OfficialNode {
  if (articlePath.has(node.id)) {
    return { ...node, children: node.children.map((child) => projectNode(child, articlePath)) };
  }
  if (node.kind === "attachment" && node.children.length && node.lines.length <= 50) {
    return { ...node, children: node.children.map(toStubRootNode) };
  }
  return toStubRootNode(node);
}

export function buildInitialReaderDocument(
  result: ReadyDocument,
  byteBudget = INITIAL_READER_BYTE_BUDGET,
): ReadyDocument | { state: "deferred" } {
  const { document } = result;
  const baseBytes = serializedBytes(withNodes(result, []));
  let nodeBytes = 0;
  if (baseBytes <= byteBudget && document.nodes.every((node, index) => {
    nodeBytes += serializedBytes(node);
    return nodeBytes <= INLINE_READER_BYTE_BUDGET && baseBytes + nodeBytes + index <= byteBudget;
  })) return result;

  const structure = withNodes(result, document.nodes.map(toStubRootNode));
  const bytesLeft = byteBudget - serializedBytes(structure);
  if (bytesLeft < 0) return { state: "deferred" };
  return includeInitialText(result, structure, bytesLeft);
}

export function buildReaderManifest(result: ReadyDocument): ReadyDocument {
  const structure = withNodes(result, result.document.nodes.map(toStubRootNode));
  return includeInitialText(result, structure, INLINE_READER_BYTE_BUDGET);
}

function withNodes(result: ReadyDocument, nodes: OfficialNode[]): ReadyDocument {
  return { ...result, document: { ...result.document, nodes } };
}

function includeInitialText(result: ReadyDocument, structure: ReadyDocument, bytesLeft: number) {
  const { document } = result;
  const stubs = structure.document.nodes;
  const path = firstArticlePath(document.nodes);
  const articlePath = new Set(path.map((node) => node.id));
  const firstRoot = document.nodes.indexOf(path[0]);
  // Reserve the first article before spending bytes on the preamble or attachment headers.
  const order = document.nodes.map((_, index) => index).filter((index) => index !== firstRoot);
  if (firstRoot >= 0) order.unshift(firstRoot);
  for (const index of order) {
    const node = document.nodes[index];
    const projected = ["title", "considering", "observing", "approval"].includes(node.kind)
      ? node
      : projectNode(node, articlePath);
    if (projected.lines.length === 0 && projected.children.length === 0) continue;
    const addedBytes = serializedBytes(projected) - serializedBytes(stubs[index]);
    if (addedBytes <= bytesLeft) {
      stubs[index] = projected;
      bytesLeft -= addedBytes;
    }
  }
  return structure;
}
