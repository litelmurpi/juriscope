import type { OfficialDiffLineRow } from "@/lib/official-document/diff-types";
import type {
  OfficialDocument,
  OfficialLine,
  OfficialNode,
  OfficialOutlineItem,
} from "@/lib/official-document/types";

export type OfficialLineFurniture = NonNullable<OfficialLine["furniture"]>;
export type OfficialLineWithFurniture = OfficialLine;

export interface FlattenedOfficialArticle {
  id: string;
  number: string;
  text: string;
  page: number;
  chapter: string | null;
  part: string | null;
  rootId: string;
}

export interface OutlineTreeItem {
  item: OfficialOutlineItem;
  children: OutlineTreeItem[];
  articleCount: number;
}

export interface ArticleLineGroup {
  isAyatStart: boolean;
  ayatNumber?: string;
  lines: OfficialLineWithFurniture[];
}

export type AttachmentBlock =
  | { type: "lines"; lines: OfficialLineWithFurniture[] }
  | { type: "table"; rows: string[][]; page: number };

const ARTICLE_NUM_RE = /^Pasal\s+([0-9]+[A-Z]?|[IVXLCDM]+)$/i;
const AYAT_LINE_RE = /^\((\d+[a-z]?)\)\s+/i;

export function extractArticleNumber(label: string | null | undefined, id?: string): string {
  if (label) {
    const m = ARTICLE_NUM_RE.exec(label.trim());
    if (m) return m[1].replace(/\s+/g, "").toUpperCase();
  }
  if (id) {
    const m = /(?:^|-)pasal-([a-z0-9]+)$/i.exec(id);
    if (m) return m[1].toUpperCase();
  }
  return label?.trim() || "—";
}

export function nodePlainText(node: OfficialNode, skipFirstHeadingLine = true): string {
  const ownLines = (
    skipFirstHeadingLine && node.lines.length > 0 && node.label
      ? node.lines.slice(1)
      : node.lines
  ) as OfficialLineWithFurniture[];

  return ownLines
    .filter((line) => !line.furniture)
    .map((line) =>
      line.cells && line.cells.length > 0 ? line.cells.join(" | ") : line.text.trim(),
    )
    .filter(Boolean)
    .join("\n")
    .trim();
}

export function extractArticlesFromNodes(nodes: OfficialNode[]): FlattenedOfficialArticle[] {
  const result: FlattenedOfficialArticle[] = [];

  function walk(
    node: OfficialNode,
    rootId: string,
    chapter: string | null,
    part: string | null,
  ) {
    const nextChapter =
      node.kind === "chapter"
        ? [node.label, node.heading].filter(Boolean).join(" — ") || chapter
        : chapter;
    const nextPart =
      node.kind === "part"
        ? [node.label, node.heading].filter(Boolean).join(" — ") || part
        : part;

    if (node.kind === "article") {
      const number = extractArticleNumber(node.label, node.id);
      const text = nodePlainText(node, true);
      if (text || node.children.length > 0) {
        result.push({
          id: node.id,
          number,
          text: text || node.label || "",
          page: node.pageStart,
          chapter: nextChapter,
          part: nextPart,
          rootId,
        });
      }
    }

    for (const child of node.children) {
      walk(child, rootId, nextChapter, nextPart);
    }
  }

  for (const root of nodes) {
    walk(root, root.id, null, null);
  }

  return result;
}

export function isStubRootNode(node: OfficialNode): boolean {
  return node.lines.length === 0 && node.children.length === 0;
}

export function collectStubNodeIds(
  nodes: OfficialNode[],
  excludeIds?: ReadonlySet<string>,
): string[] {
  const ids: string[] = [];
  function walk(node: OfficialNode) {
    if (isStubRootNode(node)) {
      if (!excludeIds?.has(node.id)) ids.push(node.id);
      return;
    }
    for (const child of node.children) walk(child);
  }
  for (const node of nodes) walk(node);
  return ids;
}

export function mergeFetchedNodes(
  nodes: OfficialNode[],
  incomingById: ReadonlyMap<string, OfficialNode>,
): OfficialNode[] {
  let changed = false;
  const next = nodes.map((node) => {
    const replacement = incomingById.get(node.id);
    if (replacement) {
      changed = true;
      return replacement;
    }
    if (node.children.length > 0) {
      const nextChildren = mergeFetchedNodes(node.children, incomingById);
      if (nextChildren !== node.children) {
        changed = true;
        return { ...node, children: nextChildren };
      }
    }
    return node;
  });
  return changed ? next : nodes;
}

export function buildOutlineTree(outline: OfficialOutlineItem[]): OutlineTreeItem[] {
  const roots: OutlineTreeItem[] = [];
  const stack: OutlineTreeItem[] = [];

  for (const item of outline) {
    const treeNode: OutlineTreeItem = {
      item,
      children: [],
      articleCount: item.kind === "article" ? 1 : 0,
    };

    while (stack.length > 0 && stack[stack.length - 1].item.depth >= item.depth) {
      stack.pop();
    }

    if (stack.length === 0) {
      roots.push(treeNode);
    } else {
      stack[stack.length - 1].children.push(treeNode);
    }
    stack.push(treeNode);
  }

  function countArticles(node: OutlineTreeItem): number {
    let count = node.item.kind === "article" ? 1 : 0;
    for (const child of node.children) {
      count += countArticles(child);
    }
    node.articleCount = count;
    return count;
  }

  for (const root of roots) countArticles(root);
  return roots;
}

export function groupArticleLines(
  lines: OfficialLineWithFurniture[],
  showOriginalMarkers = false,
): ArticleLineGroup[] {
  const visible = showOriginalMarkers ? lines : lines.filter((line) => !line.furniture);
  const merged = mergeWrappedOfficialLines(visible);
  const groups: ArticleLineGroup[] = [];
  let current: ArticleLineGroup | null = null;

  for (const line of merged) {
    if (line.furniture) {
      groups.push({ isAyatStart: false, lines: [line] });
      current = null;
      continue;
    }
    const ayatMatch = AYAT_LINE_RE.exec(line.text.trim());
    if (ayatMatch) {
      current = {
        isAyatStart: true,
        ayatNumber: ayatMatch[1],
        lines: [line],
      };
      groups.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      current = { isAyatStart: false, lines: [line] };
      groups.push(current);
    }
  }
  return groups;
}

const NEW_BLOCK_START_RE =
  /^(?:\(\d+[a-z]?\)\s|[a-z]{1,2}\.\s|\d{1,3}\.\s|[-•]\s|Pasal\s|BAB\s|Bagian\s|Paragraf\s|Menimbang|Mengingat|Memperhatikan|PRESIDEN\b|REPUBLIK INDONESIA\b|-\s*\d+\s*-$)/i;
const MARKER_START_RE = /^(?:\(\d+[a-z]?\)\s|[a-z]{1,2}\.\s|\d{1,3}\.\s|[-•]\s)/i;

function normalizeSourceAlign(align: OfficialLine["align"]): "left" | "center" | "right" {
  return align === "justify" ? "left" : align;
}

export function mergeWrappedOfficialLines(
  lines: OfficialLineWithFurniture[],
  preserveLineBreaks = false,
): OfficialLineWithFurniture[] {
  const merged: OfficialLineWithFurniture[] = [];
  let blockStartIndent = 0;
  let blockHasMarker = false;
  let hangingIndent: number | null = null;

  for (const line of lines) {
    if (line.furniture) {
      merged.push(line);
      hangingIndent = null;
      continue;
    }
    const text = line.text.trim();
    if (!text) continue;

    if (preserveLineBreaks) {
      merged.push({ ...line, text, align: normalizeSourceAlign(line.align) });
      continue;
    }

    const prev = merged.at(-1);
    const prevText = prev?.text ?? "";
    const startsNewBlock =
      !prev ||
      Boolean(prev.furniture) ||
      NEW_BLOCK_START_RE.test(text) ||
      Boolean(line.cells?.length) ||
      Boolean(prev.cells?.length) ||
      line.emphasis !== prev.emphasis;

    const prevEndsComplete = /[.;:!?…]$/.test(prevText);
    const isShortLowercaseTail =
      !startsNewBlock &&
      !prevEndsComplete &&
      /^[a-z]/.test(text) &&
      line.indent <= 4;

    let shouldMerge = false;
    if (prev && !startsNewBlock && !prevEndsComplete) {
      if (line.align === "center" && !isShortLowercaseTail) {
        shouldMerge = false;
      } else if (line.indent === blockStartIndent && (hangingIndent === null || isShortLowercaseTail)) {
        shouldMerge = true;
      } else if (hangingIndent !== null && line.indent === hangingIndent) {
        shouldMerge = true;
      } else if (
        blockHasMarker &&
        hangingIndent === null &&
        line.indent > blockStartIndent &&
        line.indent <= blockStartIndent + 5
      ) {
        hangingIndent = line.indent;
        shouldMerge = true;
      } else if (isShortLowercaseTail && line.indent >= blockStartIndent) {
        shouldMerge = true;
      }
    }

    if (prev && shouldMerge) {
      prev.text = `${prev.text} ${text}`;
      if (prev.align === "right") prev.align = "left";
    } else {
      const normalizedAlign =
        line.align === "right" && !/^(?:Jakarta|Disahkan|Ditetapkan|PRESIDEN|DR\.|Ir\.|H\.)/i.test(text)
          ? "left"
          : normalizeSourceAlign(line.align);
      merged.push({
        ...line,
        text,
        align: normalizedAlign,
      });
      blockStartIndent = line.indent;
      blockHasMarker = MARKER_START_RE.test(text);
      hangingIndent = null;
    }
  }
  return merged;
}

export function groupAttachmentLines(lines: OfficialLine[]): AttachmentBlock[] {
  const blocks: AttachmentBlock[] = [];
  let currentLines: OfficialLine[] = [];
  let currentRows: string[][] = [];
  let currentTablePage = 1;

  const flushLines = () => {
    if (currentLines.length > 0) {
      blocks.push({ type: "lines", lines: currentLines });
      currentLines = [];
    }
  };

  const flushTable = () => {
    if (currentRows.length > 0) {
      blocks.push({ type: "table", rows: currentRows, page: currentTablePage });
      currentRows = [];
    }
  };

  for (const line of lines) {
    if (line.cells && line.cells.length > 0) {
      flushLines();
      if (currentRows.length === 0) currentTablePage = line.page;
      currentRows.push(line.cells);
    } else {
      flushTable();
      currentLines.push(line);
    }
  }

  flushLines();
  flushTable();
  return blocks;
}

export function resolveAnchorTarget(
  rawHash: string,
  outline: OfficialOutlineItem[],
  nodes: OfficialNode[],
): { targetId: string; rootId: string | null } | null {
  const clean = rawHash.replace(/^#/, "").trim().toLowerCase();
  if (!clean) return null;

  if (clean === "pembukaan") {
    const firstPreamble = outline.find(
      (item) => item.kind === "considering" || item.kind === "observing",
    );
    if (firstPreamble) return { targetId: "pembukaan", rootId: firstPreamble.id };
  }

  // Exact match in outline
  const exactOutline = outline.find((item) => item.id.toLowerCase() === clean);
  if (exactOutline) {
    const rootId = findRootIdForOutlineItem(exactOutline.id, outline, nodes);
    return { targetId: exactOutline.id, rootId };
  }

  // Fallback for #pasal-27 matching amendment-item nested pasal-i-angka-3-pasal-27
  if (clean.startsWith("pasal-")) {
    const suffix = "-" + clean;
    const match = outline.find(
      (item) =>
        item.kind === "article" &&
        (item.id.toLowerCase() === clean || item.id.toLowerCase().endsWith(suffix)),
    );
    if (match) {
      const rootId = findRootIdForOutlineItem(match.id, outline, nodes);
      return { targetId: match.id, rootId };
    }
  }

  // Check root nodes directly (e.g. "judul", "persetujuan")
  const rootMatch = nodes.find((n) => n.id.toLowerCase() === clean);
  if (rootMatch) return { targetId: rootMatch.id, rootId: rootMatch.id };

  return null;
}

function findStubNodeIdsSet(nodes: OfficialNode[]): Set<string> {
  const stubIds = new Set<string>();
  function walk(node: OfficialNode) {
    if (isStubRootNode(node)) {
      stubIds.add(node.id);
      return;
    }
    for (const child of node.children) walk(child);
  }
  for (const root of nodes) walk(root);
  return stubIds;
}

function findRootIdForOutlineItem(
  targetId: string,
  outline: OfficialOutlineItem[],
  nodes: OfficialNode[],
): string | null {
  const stubIds = findStubNodeIdsSet(nodes);
  // Walk outline tracking ancestor stack so deepest stubbed ancestor (e.g. bab-xiii-lampiran-1) wins
  const stack: OfficialOutlineItem[] = [];
  for (const item of outline) {
    while (stack.length > 0 && stack[stack.length - 1].depth >= item.depth) {
      stack.pop();
    }
    stack.push(item);
    if (item.id === targetId) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stubIds.has(stack[i].id)) return stack[i].id;
      }
      break;
    }
  }
  // If already loaded in nodes tree, return containing node id
  for (const root of nodes) {
    if (root.id === targetId || containsNodeId(root, targetId)) {
      return root.id;
    }
  }
  let currentRootId: string | null = null;
  for (const item of outline) {
    if (item.depth === 0) currentRootId = item.id;
    if (item.id === targetId) return currentRootId;
  }
  return null;
}

function containsNodeId(node: OfficialNode, id: string): boolean {
  if (node.id === id) return true;
  for (const child of node.children) {
    if (containsNodeId(child, id)) return true;
  }
  return false;
}

export function deriveTitleFromDocument(doc: OfficialDocument): string {
  const titleNode = doc.nodes.find((n) => n.kind === "title");
  if (!titleNode || titleNode.lines.length === 0) return doc.frbr.toUpperCase();

  const lines = titleNode.lines.map((l) => l.text.trim()).filter(Boolean);
  const nomorLine = lines.find((l) => /^NOMOR\s+/i.test(l));
  const tentangIdx = lines.findIndex((l) => /^TENTANG$/i.test(l));
  const subjectLine = tentangIdx >= 0 && lines[tentangIdx + 1] ? lines[tentangIdx + 1] : null;
  const prefix = lines[0]?.includes("UNDANG-UNDANG") ? "Undang-Undang" : lines[0];

  if (nomorLine && subjectLine) {
    return `${prefix} ${nomorLine} tentang ${subjectLine}`;
  }
  return lines.slice(0, 4).join(" ");
}

export const INLINE_PASAL_RE = /\bPasal\s+(\d{1,4}(?:\s*[A-Za-z])?)\b/gi;

export interface InlinePasalRefSegment {
  start: number;
  end: number;
  rawText: string;
  normalizedNumber: string;
  targetId: string;
}

const EXTERNAL_PASAL_LOCATOR =
  "(?:ayat\\s*\\(\\d+[a-z]?\\)|huruf\\s+[a-z0-9]+|angka\\s+\\d+|\\(\\d+[a-z]?\\))";
const EXTERNAL_PASAL_INSTRUMENT_PREFIX_RE = new RegExp(
  `^(?:\\s*(?:,|dan|atau)?\\s*${EXTERNAL_PASAL_LOCATOR})*\\s+(?=(?:UU|Undang-Undang|PP|Peraturan|Perpres|Permen|Perda|Perppu)\\b)`,
  "i",
);
const INSTRUMENT_NUMBER_MARKER_RE = /\b(?:Nomor|No\.?)\s+\d+|\bTahun\s+\d{4}|\/\d{4}\b/i;
const SELF_REFERENTIAL_INSTRUMENT_RE =
  /^(?:Peraturan|Undang-Undang|Perppu|UU|PP|Perpres|Permen|Perda)(?:\s+(?!Nomor\b|No\.?\b|Tahun\b|\d{4}\b)[A-Za-zÀ-ÿ0-9/&-]+){0,8}\s+ini\b/i;

/**
 * Menentukan apakah kemunculan "Pasal X" diikuti penyebutan instrumen hukum eksternal
 * (bukan rujukan internal ke peraturan yang sedang dibaca seperti "Peraturan ini").
 */
export function isExternalPasalMatch(text: string, matchEndIndex: number): boolean {
  const tail = text.slice(matchEndIndex);
  const prefixMatch = EXTERNAL_PASAL_INSTRUMENT_PREFIX_RE.exec(tail);
  if (!prefixMatch) return false;
  const instrumentTail = tail.slice(prefixMatch[0].length);
  const numberMarkerMatch = INSTRUMENT_NUMBER_MARKER_RE.exec(instrumentTail);
  const beforeNumberMarker = numberMarkerMatch
    ? instrumentTail.slice(0, numberMarkerMatch.index)
    : instrumentTail;
  return !SELF_REFERENTIAL_INSTRUMENT_RE.test(beforeNumberMarker);
}

/**
 * Mengecek apakah teks memuat minimal satu rujukan internal ke "Pasal <targetNumUpper>"
 * yang bukan rujukan ke peraturan eksternal.
 */
export function hasInternalPasalMention(text: string, targetNumUpper: string): boolean {
  const normalizedTarget = targetNumUpper.replace(/\s+/g, "").toUpperCase();
  const regex = new RegExp(INLINE_PASAL_RE.source, INLINE_PASAL_RE.flags);
  for (const match of text.matchAll(regex)) {
    const num = match[1].replace(/\s+/g, "").toUpperCase();
    if (num !== normalizedTarget) continue;
    const endIdx = (match.index ?? 0) + match[0].length;
    if (!isExternalPasalMatch(text, endIdx)) {
      return true;
    }
  }
  return false;
}

/**
 * Menemukan segmen tautan rujukan pasal internal yang valid di dalam teks pasal.
 */
export function findInlinePasalRefs(
  text: string,
  ownNumber: string | null,
  articleAnchorByNumber: ReadonlyMap<string, string>,
): InlinePasalRefSegment[] {
  if (!articleAnchorByNumber.size) return [];
  const ownUpper = ownNumber ? ownNumber.replace(/\s+/g, "").toUpperCase() : null;
  const segments: InlinePasalRefSegment[] = [];
  const regex = new RegExp(INLINE_PASAL_RE.source, INLINE_PASAL_RE.flags);

  for (const match of text.matchAll(regex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const normalizedNumber = match[1].replace(/\s+/g, "").toUpperCase();
    const targetId = articleAnchorByNumber.get(normalizedNumber);
    if (
      !targetId ||
      (ownUpper && normalizedNumber === ownUpper) ||
      isExternalPasalMatch(text, end)
    ) {
      continue;
    }
    segments.push({
      start,
      end,
      rawText: match[0],
      normalizedNumber,
      targetId,
    });
  }

  return segments;
}

export interface SplitDiffLinePair {
  left: OfficialDiffLineRow | null;
  right: OfficialDiffLineRow | null;
}

/**
 * Pairs diff lines inside an article for horizontal alignment in Split View:
 * - `context` lines stay aligned on both sides in the same row
 * - consecutive `del` and `add` runs are paired side-by-side, with `null` placeholders
 *   balancing any leftover deletions or additions.
 */
export function pairSplitDiffLines(lines: OfficialDiffLineRow[]): SplitDiffLinePair[] {
  const pairs: SplitDiffLinePair[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx]!;
    if (line.type === "context") {
      pairs.push({ left: line, right: line });
      idx++;
      continue;
    }

    const dels: OfficialDiffLineRow[] = [];
    const adds: OfficialDiffLineRow[] = [];
    while (idx < lines.length && lines[idx]!.type !== "context") {
      const current = lines[idx]!;
      if (current.type === "del") dels.push(current);
      else if (current.type === "add") adds.push(current);
      idx++;
    }

    const rowCount = Math.max(dels.length, adds.length);
    for (let i = 0; i < rowCount; i++) {
      pairs.push({
        left: dels[i] ?? null,
        right: adds[i] ?? null,
      });
    }
  }

  return pairs;
}
