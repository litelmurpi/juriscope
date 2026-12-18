import {
  diffArticleText,
  extractInstructionTargetArticles,
  isOcrGlyphSimilar,
  scanArticleRisks,
  type RiskFlag,
} from "@juriscope/legal-engine";
import type {
  OfficialDiffInlineSegment,
  OfficialDiffLineRow,
  OfficialDiffStatus,
  OfficialDiffSummaryStats,
  OfficialDiffUnitPayload,
} from "./diff-types";
import type { OfficialDocument, OfficialNode } from "./types";

export type { OfficialDiffStatus };
export type OfficialInlineSegment = OfficialDiffInlineSegment;
export type OfficialDiffLine = OfficialDiffLineRow;
export type OfficialDiffUnit = OfficialDiffUnitPayload;

export interface OfficialVersionDiffResult {
  beforeFrbr: string;
  afterFrbr: string;
  comparisonMode: "amendment" | "consolidated";
  summary: OfficialDiffSummaryStats;
  units: OfficialDiffUnit[];
  unparsedAmendmentFrbrs?: string[];
}

interface ExtractedArticleEntry {
  number: string;
  key: string;
  anchor: string;
  chapter: string | null;
  page: number;
  logicalLines: string[];
  plainText: string;
  insideAttachment: boolean;
  identityCorrected?: boolean;
  labelSource?: "raw" | "normalized";
  partialWarning?: string | null;
}

interface ConsolidatedArticleEntry extends ExtractedArticleEntry {
  sourceFrbr: string;
  amendmentInstruction: string | null;
}

interface ExtractedAmendmentItem {
  id: string;
  label: string | null;
  instruction: string;
  articles: ExtractedArticleEntry[];
}

// "Pasal" only opens a logical line as a bare heading; "Pasal 101 ayat (1) ..." is a wrapped reference.
// Structure words open a line only when capitalised: "...yang merupakan" + "bagian tidak terpisahkan" is a wrap.
const NEW_LOGICAL_LINE_RE =
  /^(?:\(\d+[a-z]?\)\s|[A-Za-z]{1,2}\.\s|\d{1,3}[a-z]?\.\s|[-•]\s|[Pp]asal\s+\d+[A-Z]?\s*$|BAB\s|Bagian\s|Paragraf\s)/;
const ABBREV_END_RE = /\b(?:No|a\.l|dkk|dsb|dst|ayat|Pasal|Huruf|s\.d|UU|PP)\.$/i;
// "...dimaksud dalam Pasal 7 ayat" + "(7) huruf b" is a cross-reference wrapped onto the next line, not a new ayat.
const AYAT_REFERENCE_END_RE = /\bayat(?:\s*\(\d+[a-z]?\)\s*(?:,|dan|atau|sampai dengan))?$/i;
const PASAL_HEADING_LINE_RE = /^[.'’\s]*Pas[a-z1I]{1,2}[\s-]*[0-9OLIT](?:\s*[0-9OLIT]){0,4}\s*(?:[A-Z]|El)?[.'’\s]*$/;

/**
 * Comparison key for a line or article text. Display text is never changed; only equality uses this.
 * Whitespace never carries wording in legal text ("dan/ atau", "perundang- undangan", "12.Pengundangan",
 * "Ketenagakerj aan"), and "(l)" / "(21 " are OCR glyphs of the ayat markers "(1)" / "(2)".
 * Punctuation and capitalization are kept, because those can be real amendments.
 */
export function comparisonKey(text: string): string {
  return text
    .replace(/\((?:l|I)\)/g, "(1)")
    .replace(/(^|\n)\((\d)1(?=\s)/g, "$1($2)")
    .replace(/\s+/g, "");
}

const AMENDMENT_PAIR_MAX_CELLS = 90_000;
const SEGMENT_GAP_MAX_LINES = 60;

function resolveArticleKeyFromNode(node: OfficialNode): {
  key: string;
  identityCorrected: boolean;
  labelSource?: "raw" | "normalized";
} {
  const rawNumber = node.label
    ? node.label.replace(/^Pasal\s+/i, "").replace(/\s+/g, "")
    : node.id.replace(/^.*pasal-/i, "");
  const labelKey = normalizeArticleNumberKey(rawNumber);
  const anchorMatch = /(?:^|-)pasal-(\d+[a-z]?)$/i.exec(node.id.trim());
  const anchorKey = anchorMatch ? anchorMatch[1].toUpperCase() : null;

  if (anchorKey && anchorKey !== labelKey && /^\d+$/.test(anchorKey) && isOcrGlyphSimilar(labelKey, anchorKey)) {
    return { key: anchorKey, identityCorrected: true, labelSource: "normalized" };
  }
  return { key: labelKey, identityCorrected: false, labelSource: node.labelSource };
}

export function extractDeletedPasalKeysFromInstruction(instruction: string): string[] {
  if (!instruction || !/\bdihapus\b/i.test(instruction)) return [];
  const rawClauses = instruction.split(/[.;:]+/);
  const clauses = rawClauses.flatMap((part) =>
    /\btetap\b/i.test(part)
      ? part.split(/\btetap(?:\s+dengan\s+perubahan)?(?:\s*,\s*dan|\s*,\s*|\s+dan\s+)/i)
      : [part],
  );
  const deletedKeys: string[] = [];
  const seen = new Set<string>();
  const listDeleteRe =
    /\b(?:Ketentuan\s+)?((?:Pasal\s+\d{1,4}(?:\s*[A-Za-z])?(?:\s*(?:,\s*dan|,|dan)\s*Pasal\s+\d{1,4}(?:\s*[A-Za-z])?)*))\s+dihapus\b/gi;

  for (const rawClause of clauses) {
    const clause = rawClause.replace(/\s+/g, " ").trim();
    if (!clause || !/\bdihapus\b/i.test(clause)) continue;
    if (/\btetap\b/i.test(clause) || /\bpenjelasan\b/i.test(clause)) continue;

    listDeleteRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = listDeleteRe.exec(clause)) !== null) {
      const prefix = clause.slice(0, match.index);
      if (/\b(?:ayat\s*\([^)]+\)|huruf\s+[a-z0-9]+|angka\s+\d+|penjelasan)\s*$/i.test(prefix)) {
        continue;
      }
      const pasalMatches = match[1].matchAll(/\bPasal\s+(\d{1,4}(?:\s*[A-Za-z])?)\b/gi);
      for (const pMatch of pasalMatches) {
        const key = normalizeArticleNumberKey(pMatch[1]);
        if (!seen.has(key)) {
          seen.add(key);
          deletedKeys.push(key);
        }
      }
    }
  }
  return deletedKeys;
}

export function normalizeArticleNumberKey(raw: string): string {
  return raw.replace(/^Pasal\s+/i, "").replace(/\s+/g, "").toUpperCase();
}

function formatArticleLabel(numberKey: string, originalLabel?: string | null): string {
  if (originalLabel && /^Pasal\s+/i.test(originalLabel.trim())) {
    return originalLabel.trim().replace(/\s+/g, " ");
  }
  return `Pasal ${numberKey}`;
}

export function extractArticleLogicalLines(node: OfficialNode): string[] {
  // The first line of an article node is its heading; the source may print it as "Pasal24" or "Pasa1 6".
  const first = node.lines[0]?.text.trim() ?? "";
  const startIndex =
    node.label &&
    (comparisonKey(first).toLowerCase() === comparisonKey(node.label).toLowerCase() ||
      PASAL_HEADING_LINE_RE.test(first))
      ? 1
      : 0;

  const logical: string[] = [];
  for (let i = startIndex; i < node.lines.length; i++) {
    const rawLine = node.lines[i];
    if (rawLine.furniture) continue;
    const text =
      rawLine.cells && rawLine.cells.length > 0
        ? rawLine.cells.join(" | ").replace(/\s+/g, " ").trim()
        : rawLine.text.replace(/\s+/g, " ").trim();
    if (!text) continue;

    const prev = logical.at(-1);
    if (!prev) {
      logical.push(text);
      continue;
    }

    const startsNew = NEW_LOGICAL_LINE_RE.test(text) &&
      !(/^\(\d+[a-z]?\)/.test(text) && AYAT_REFERENCE_END_RE.test(prev));
    const prevComplete = /[.;:!?…]$/.test(prev) && !ABBREV_END_RE.test(prev);
    // "pembayaran;" + "dan" is the list conjunction wrapped alone onto the next line, not a new clause.
    const wrappedConjunction = /^(?:dan|atau|dan\/\s?atau)$/i.test(text);
    if ((startsNew || prevComplete) && !wrappedConjunction) {
      logical.push(text);
      continue;
    }

    // Rejoin PDF end-of-line word hyphenation cleanly (e.g. "Perundang-" + "undangan")
    if (/[A-Za-z0-9]-$/.test(prev) && !/\s-$/.test(prev) && /^[a-z]/.test(text)) {
      logical[logical.length - 1] = `${prev}${text}`;
    } else {
      logical[logical.length - 1] = `${prev} ${text}`;
    }
  }
  return logical;
}

function collectSubstantiveArticles(doc: OfficialDocument): ExtractedArticleEntry[] {
  const articles: ExtractedArticleEntry[] = [];

  function visit(
    nodes: OfficialNode[],
    chapter: string | null,
    insideAttachment: boolean,
  ) {
    for (const node of nodes) {
      const nextChapter =
        node.kind === "chapter"
          ? [node.label, node.heading].filter(Boolean).join(" — ") || chapter
          : chapter;
      const nextAttachment = insideAttachment || node.kind === "attachment";

      const isCarrierArticle =
        node.kind === "article" &&
        node.children.some((child) => child.kind === "amendment-item");

      if (node.kind === "article" && !isCarrierArticle) {
        const resolved = resolveArticleKeyFromNode(node);
        const logicalLines = extractArticleLogicalLines(node);
        articles.push({
          number: resolved.key,
          key: resolved.key,
          anchor: node.id.toLowerCase(),
          chapter: nextChapter,
          page: node.pageStart,
          logicalLines,
          plainText: logicalLines.join("\n"),
          insideAttachment: nextAttachment,
          ...(resolved.identityCorrected ? { identityCorrected: true } : {}),
          ...(resolved.labelSource ? { labelSource: resolved.labelSource } : {}),
        });
      }

      visit(node.children, nextChapter, nextAttachment);
    }
  }

  visit(doc.nodes, null, false);
  return articles;
}

function hasAmendmentItems(doc: OfficialDocument): boolean {
  function walk(nodes: OfficialNode[]): boolean {
    for (const node of nodes) {
      if (node.kind === "amendment-item") return true;
      if (node.children.length > 0 && walk(node.children)) return true;
    }
    return false;
  }
  return walk(doc.nodes);
}

function collectAmendmentItems(doc: OfficialDocument): ExtractedAmendmentItem[] {
  const items: ExtractedAmendmentItem[] = [];

  function walkArticlesInsideItem(
    nodes: OfficialNode[],
    chapter: string | null,
    out: ExtractedArticleEntry[],
  ) {
    for (const node of nodes) {
      const nextChapter =
        node.kind === "chapter"
          ? [node.label, node.heading].filter(Boolean).join(" — ") || chapter
          : chapter;
      if (node.kind === "article") {
        const resolved = resolveArticleKeyFromNode(node);
        const logicalLines = extractArticleLogicalLines(node);
        out.push({
          number: resolved.key,
          key: resolved.key,
          anchor: node.id.toLowerCase(),
          chapter: nextChapter,
          page: node.pageStart,
          logicalLines,
          plainText: logicalLines.join("\n"),
          insideAttachment: false,
          ...(resolved.identityCorrected ? { identityCorrected: true } : {}),
          ...(resolved.labelSource ? { labelSource: resolved.labelSource } : {}),
        });
      }
      walkArticlesInsideItem(node.children, nextChapter, out);
    }
  }

  function walk(nodes: OfficialNode[]) {
    for (const node of nodes) {
      if (node.kind === "amendment-item") {
        const instruction = node.lines
          .filter((l) => !l.furniture)
          .map((l) => l.text.replace(/\s+/g, " ").trim())
          .filter(Boolean)
          .join(" ")
          .replace(/([A-Za-z0-9])-\s+([a-z])/g, "$1-$2");
        const articles: ExtractedArticleEntry[] = [];
        walkArticlesInsideItem(node.children, null, articles);
        const instructionTargets = extractInstructionTargetArticles(instruction);
        if (instructionTargets.length > 0 && articles.length > 0) {
          const usedTargets = new Set<string>();
          for (const entry of articles) {
            if (instructionTargets.includes(entry.key)) {
              usedTargets.add(entry.key);
            }
          }
          articles.forEach((entry, idx) => {
            if (instructionTargets.includes(entry.key)) return;
            const positional = instructionTargets[idx];
            const candidate =
              (positional && !usedTargets.has(positional) && isOcrGlyphSimilar(entry.key, positional)
                ? positional
                : undefined) ??
              instructionTargets.find((t) => !usedTargets.has(t) && isOcrGlyphSimilar(entry.key, t));
            if (candidate) {
              usedTargets.add(candidate);
              entry.number = candidate;
              entry.key = candidate;
              entry.identityCorrected = true;
              entry.labelSource = "normalized";
            }
          });
        }
        items.push({
          id: node.id.toLowerCase(),
          label: node.label,
          instruction,
          articles,
        });
        continue;
      }
      walk(node.children);
    }
  }

  walk(doc.nodes);
  return items;
}

function buildBeforeLookup(articles: ExtractedArticleEntry[]): Map<string, ExtractedArticleEntry> {
  const map = new Map<string, ExtractedArticleEntry>();
  for (const art of articles) {
    const existing = map.get(art.key);
    // Prefer main-body articles over attachment articles when keys collide
    if (!existing || (existing.insideAttachment && !art.insideAttachment)) {
      map.set(art.key, art);
    }
  }
  return map;
}

function wordSimilarity(a: string, b: string): number {
  const wordsA = new Set(a.toLowerCase().split(/\s+/).filter(Boolean));
  const wordsB = new Set(b.toLowerCase().split(/\s+/).filter(Boolean));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection++;
  }
  return intersection / (wordsA.size + wordsB.size - intersection);
}

function pairGapLines(dels: string[], adds: string[]): Array<[number, number]> {
  if (dels.length === 0 || adds.length === 0) return [];
  if (dels.length === 1 && adds.length === 1) return [[0, 0]];
  if (dels.length > SEGMENT_GAP_MAX_LINES || adds.length > SEGMENT_GAP_MAX_LINES) {
    const count = Math.min(dels.length, adds.length);
    return Array.from({ length: count }, (_, idx) => [idx, idx]);
  }

  // Order-preserving maximum-similarity bipartite matching
  const m = dels.length;
  const n = adds.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  const sim: number[][] = dels.map((d) => adds.map((a) => wordSimilarity(d, a)));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      const score = sim[i][j] >= 0.28 ? sim[i][j] + dp[i + 1][j + 1] : dp[i + 1][j + 1];
      dp[i][j] = Math.max(score, dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const pairs: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (
      sim[i][j] >= 0.28 &&
      dp[i][j] >= dp[i + 1][j] - 1e-9 &&
      dp[i][j] >= dp[i][j + 1] - 1e-9 &&
      Math.abs(dp[i][j] - (sim[i][j] + dp[i + 1][j + 1])) < 1e-9
    ) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return pairs;
}

function buildPairedSegments(
  oldLine: string,
  newLine: string,
): { delSegments: OfficialInlineSegment[]; addSegments: OfficialInlineSegment[] } {
  const wordDiff = diffArticleText(oldLine, newLine);
  const delSegments: OfficialInlineSegment[] = [];
  const addSegments: OfficialInlineSegment[] = [];

  for (const seg of wordDiff) {
    if (seg.type === "equal") {
      delSegments.push({ type: "equal", text: seg.value });
      addSegments.push({ type: "equal", text: seg.value });
    } else if (seg.type === "del") {
      delSegments.push({ type: "del", text: seg.value });
    } else {
      addSegments.push({ type: "add", text: seg.value });
    }
  }

  return { delSegments, addSegments };
}

export function buildLineDiff(oldLines: string[], newLines: string[]): {
  lines: OfficialDiffLine[];
  addedLines: number;
  removedLines: number;
} {
  const m = oldLines.length;
  const n = newLines.length;
  const oldKeys = oldLines.map(comparisonKey);
  const newKeys = newLines.map(comparisonKey);

  type Op = { kind: "equal"; oldIdx: number; newIdx: number } | { kind: "del"; oldIdx: number } | { kind: "add"; newIdx: number };
  const ops: Op[] = [];

  if (m === 0) {
    for (let j = 0; j < n; j++) ops.push({ kind: "add", newIdx: j });
  } else if (n === 0) {
    for (let i = 0; i < m; i++) ops.push({ kind: "del", oldIdx: i });
  } else if (m * n > AMENDMENT_PAIR_MAX_CELLS) {
    let prefix = 0;
    while (prefix < m && prefix < n && oldKeys[prefix] === newKeys[prefix]) {
      ops.push({ kind: "equal", oldIdx: prefix, newIdx: prefix });
      prefix++;
    }
    let oldEnd = m;
    let newEnd = n;
    while (oldEnd > prefix && newEnd > prefix && oldKeys[oldEnd - 1] === newKeys[newEnd - 1]) {
      oldEnd--;
      newEnd--;
    }
    for (let i = prefix; i < oldEnd; i++) ops.push({ kind: "del", oldIdx: i });
    for (let j = prefix; j < newEnd; j++) ops.push({ kind: "add", newIdx: j });
    for (let k = 0; k < m - oldEnd; k++) {
      ops.push({ kind: "equal", oldIdx: oldEnd + k, newIdx: newEnd + k });
    }
  } else {
    const dp = new Uint32Array((m + 1) * (n + 1));
    const cols = n + 1;
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i * cols + j] =
          oldKeys[i] === newKeys[j]
            ? 1 + dp[(i + 1) * cols + (j + 1)]!
            : Math.max(dp[(i + 1) * cols + j]!, dp[i * cols + (j + 1)]!);
      }
    }
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (oldKeys[i] === newKeys[j]) {
        ops.push({ kind: "equal", oldIdx: i++, newIdx: j++ });
      } else if (dp[(i + 1) * cols + j]! >= dp[i * cols + (j + 1)]!) {
        ops.push({ kind: "del", oldIdx: i++ });
      } else {
        ops.push({ kind: "add", newIdx: j++ });
      }
    }
    while (i < m) ops.push({ kind: "del", oldIdx: i++ });
    while (j < n) ops.push({ kind: "add", newIdx: j++ });
  }

  const lines: OfficialDiffLine[] = [];
  let addedLines = 0;
  let removedLines = 0;

  let idx = 0;
  while (idx < ops.length) {
    const op = ops[idx]!;
    if (op.kind === "equal") {
      // Equal after normalization: show the newer wording as unchanged context.
      const text = newLines[op.newIdx]!;
      lines.push({
        type: "context",
        oldLineNumber: op.oldIdx + 1,
        newLineNumber: op.newIdx + 1,
        segments: [{ type: "equal", text }],
        text,
      });
      idx++;
      continue;
    }

    const delIndices: number[] = [];
    const addIndices: number[] = [];
    while (idx < ops.length && ops[idx]!.kind !== "equal") {
      const cur = ops[idx]!;
      if (cur.kind === "del") delIndices.push(cur.oldIdx);
      else addIndices.push(cur.newIdx);
      idx++;
    }

    const dels = delIndices.map((o) => oldLines[o]!);
    const adds = addIndices.map((nIdx) => newLines[nIdx]!);
    const pairs = pairGapLines(dels, adds);

    const delSegmentMap = new Map<number, OfficialInlineSegment[]>();
    const addSegmentMap = new Map<number, OfficialInlineSegment[]>();
    for (const [dPos, aPos] of pairs) {
      const { delSegments, addSegments } = buildPairedSegments(dels[dPos]!, adds[aPos]!);
      delSegmentMap.set(dPos, delSegments);
      addSegmentMap.set(aPos, addSegments);
    }

    for (let dPos = 0; dPos < delIndices.length; dPos++) {
      const oIdx = delIndices[dPos]!;
      const text = dels[dPos]!;
      lines.push({
        type: "del",
        oldLineNumber: oIdx + 1,
        newLineNumber: null,
        segments: delSegmentMap.get(dPos) ?? [{ type: "equal", text }],
        text,
      });
      removedLines++;
    }

    for (let aPos = 0; aPos < addIndices.length; aPos++) {
      const nIdx = addIndices[aPos]!;
      const text = adds[aPos]!;
      lines.push({
        type: "add",
        oldLineNumber: null,
        newLineNumber: nIdx + 1,
        segments: addSegmentMap.get(aPos) ?? [{ type: "equal", text }],
        text,
      });
      addedLines++;
    }
  }

  return { lines, addedLines, removedLines };
}

function makeDiffUnit(params: {
  id: string;
  articleNumber: string;
  label: string;
  chapter: string | null;
  status: OfficialDiffStatus;
  beforeRef: string | null;
  afterRef: string | null;
  beforePage: number | null;
  afterPage: number | null;
  amendmentInstruction: string | null;
  oldLines: string[];
  newLines: string[];
  identityCorrected?: boolean;
  labelSource?: "raw" | "normalized";
  partialWarning?: string | null;
}): OfficialDiffUnit {
  const oldText = params.oldLines.join("\n");
  const newText = params.newLines.join("\n");
  const { lines, addedLines, removedLines } = buildLineDiff(params.oldLines, params.newLines);
  const riskFlags = scanArticleRisks(oldText, newText);

  return {
    id: params.id,
    articleNumber: params.articleNumber,
    label: params.label,
    chapter: params.chapter,
    status: params.status,
    beforeRef: params.beforeRef,
    afterRef: params.afterRef,
    beforePage: params.beforePage,
    afterPage: params.afterPage,
    amendmentInstruction: params.amendmentInstruction,
    oldText,
    newText,
    addedLines,
    removedLines,
    lines,
    riskFlags,
    ...(params.identityCorrected ? { identityCorrected: true } : {}),
    ...(params.labelSource ? { labelSource: params.labelSource } : {}),
    ...(params.partialWarning ? { partialWarning: params.partialWarning } : {}),
  };
}

export interface OfficialDiffOptions {
  comparisonStrategy?: "auto" | "amendment" | "consolidated";
  invertResult?: boolean;
}

function summarizeUnits(units: OfficialDiffUnit[], unchangedCount: number) {
  let modifiedCount = 0;
  let addedCount = 0;
  let deletedCount = 0;
  let addedLines = 0;
  let removedLines = 0;
  let riskyUnitCount = 0;
  let totalRiskFlags = 0;

  for (const unit of units) {
    if (unit.status === "modified") modifiedCount++;
    else if (unit.status === "added") addedCount++;
    else deletedCount++;

    addedLines += unit.addedLines;
    removedLines += unit.removedLines;
    if (unit.riskFlags.length > 0) {
      riskyUnitCount++;
      totalRiskFlags += unit.riskFlags.length;
    }
  }

  return {
    modifiedCount,
    addedCount,
    deletedCount,
    unchangedCount,
    addedLines,
    removedLines,
    riskyUnitCount,
    totalRiskFlags,
  };
}

export function buildConsolidatedSnapshot(
  docs: OfficialDocument[],
  strategy: "amendment" | "consolidated" = "amendment",
  unparsedAmendments?: Set<string>,
): Map<string, ConsolidatedArticleEntry> {
  const snapshot = new Map<string, ConsolidatedArticleEntry>();
  if (docs.length === 0) return snapshot;

  const baseDoc = docs[0]!;
  const baseFrbr = baseDoc.frbr.replace(/^\//, "").toLowerCase();
  const baseArticles = collectSubstantiveArticles(baseDoc);
  for (const art of baseArticles) {
    const existing = snapshot.get(art.key);
    if (!existing || (existing.insideAttachment && !art.insideAttachment)) {
      snapshot.set(art.key, {
        ...art,
        sourceFrbr: baseFrbr,
        amendmentInstruction: null,
      });
    }
  }

  for (let i = 1; i < docs.length; i++) {
    const stageDoc = docs[i]!;
    const stageFrbr = stageDoc.frbr.replace(/^\//, "").toLowerCase();
    if (hasAmendmentItems(stageDoc)) {
      const items = collectAmendmentItems(stageDoc);
      for (const item of items) {
        const emittedKeys = new Set<string>();
        for (const art of item.articles) {
          emittedKeys.add(art.key);
          snapshot.set(art.key, {
            ...art,
            sourceFrbr: stageFrbr,
            amendmentInstruction: item.instruction || null,
          });
        }
        for (const deletedKey of extractDeletedPasalKeysFromInstruction(item.instruction)) {
          if (!emittedKeys.has(deletedKey)) {
            snapshot.delete(deletedKey);
          }
        }
      }
    } else if (strategy === "consolidated") {
      const stageArticles = collectSubstantiveArticles(stageDoc);
      snapshot.clear();
      for (const art of stageArticles) {
        const existing = snapshot.get(art.key);
        if (!existing || (existing.insideAttachment && !art.insideAttachment)) {
          snapshot.set(art.key, {
            ...art,
            sourceFrbr: stageFrbr,
            amendmentInstruction: null,
          });
        }
      }
    } else {
      unparsedAmendments?.add(stageFrbr);
    }
  }

  return snapshot;
}

export function invertOfficialDiffResult(
  result: OfficialVersionDiffResult,
): OfficialVersionDiffResult {
  const invertedUnits: OfficialDiffUnit[] = result.units.map((unit) => {
    const invertedStatus: OfficialDiffStatus =
      unit.status === "added"
        ? "deleted"
        : unit.status === "deleted"
          ? "added"
          : "modified";

    const invertedLines: OfficialDiffLine[] = unit.lines.map((line) => ({
      type: line.type === "add" ? "del" : line.type === "del" ? "add" : "context",
      oldLineNumber: line.newLineNumber,
      newLineNumber: line.oldLineNumber,
      segments: line.segments.map((seg) => ({
        type: seg.type === "add" ? "del" : seg.type === "del" ? "add" : "equal",
        text: seg.text,
      })),
      text: line.text,
    }));

    const oldText = unit.newText;
    const newText = unit.oldText;

    return {
      ...unit,
      status: invertedStatus,
      beforeRef: unit.afterRef,
      afterRef: unit.beforeRef,
      beforePage: unit.afterPage,
      afterPage: unit.beforePage,
      oldText,
      newText,
      addedLines: unit.removedLines,
      removedLines: unit.addedLines,
      lines: invertedLines,
      riskFlags: scanArticleRisks(oldText, newText),
    };
  });

  return {
    ...result,
    beforeFrbr: result.afterFrbr,
    afterFrbr: result.beforeFrbr,
    comparisonMode: result.comparisonMode,
    summary: summarizeUnits(invertedUnits, result.summary.unchangedCount),
    units: invertedUnits,
  };
}

export function diffOfficialDocumentChain(params: {
  beforeFrbr: string;
  afterFrbr: string;
  beforeChainDocs: OfficialDocument[];
  afterChainDocs: OfficialDocument[];
  comparisonStrategy?: "amendment" | "consolidated";
  invertResult?: boolean;
}): OfficialVersionDiffResult {
  const beforeFrbr = params.beforeFrbr.replace(/^\//, "").toLowerCase();
  const afterFrbr = params.afterFrbr.replace(/^\//, "").toLowerCase();

  const strategy = params.comparisonStrategy ?? "amendment";
  const unparsedAmendments = new Set<string>();
  const beforeSnapshot = buildConsolidatedSnapshot(params.beforeChainDocs, strategy, unparsedAmendments);
  const afterSnapshot = buildConsolidatedSnapshot(params.afterChainDocs, strategy, unparsedAmendments);

  const units: OfficialDiffUnit[] = [];
  const usedIds = new Set<string>();
  const allocateUnitId = (base: string) => {
    let candidate = base.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
    let idx = 2;
    while (usedIds.has(candidate)) {
      candidate = `${base}-${idx++}`.toLowerCase();
    }
    usedIds.add(candidate);
    return candidate;
  };

  let unchangedCount = 0;
  const matchedBeforeKeys = new Set<string>();

  for (const [key, afterArt] of afterSnapshot) {
    const beforeArt = beforeSnapshot.get(key);
    if (beforeArt) {
      matchedBeforeKeys.add(key);
      if (comparisonKey(beforeArt.plainText) === comparisonKey(afterArt.plainText)) {
        unchangedCount++;
        continue;
      }
      units.push(
        makeDiffUnit({
          id: allocateUnitId(`pasal-${afterArt.key.toLowerCase()}`),
          articleNumber: afterArt.number,
          label: formatArticleLabel(afterArt.number),
          chapter: afterArt.chapter ?? beforeArt.chapter,
          status: "modified",
          beforeRef: `${beforeArt.sourceFrbr}#${beforeArt.anchor}`,
          afterRef: `${afterArt.sourceFrbr}#${afterArt.anchor}`,
          beforePage: beforeArt.page,
          afterPage: afterArt.page,
          amendmentInstruction: afterArt.amendmentInstruction,
          oldLines: beforeArt.logicalLines,
          newLines: afterArt.logicalLines,
          identityCorrected: afterArt.identityCorrected,
          labelSource: afterArt.labelSource,
          partialWarning: afterArt.partialWarning,
        }),
      );
    } else {
      units.push(
        makeDiffUnit({
          id: allocateUnitId(`pasal-${afterArt.key.toLowerCase()}`),
          articleNumber: afterArt.number,
          label: formatArticleLabel(afterArt.number),
          chapter: afterArt.chapter,
          status: "added",
          beforeRef: null,
          afterRef: `${afterArt.sourceFrbr}#${afterArt.anchor}`,
          beforePage: null,
          afterPage: afterArt.page,
          amendmentInstruction: afterArt.amendmentInstruction,
          oldLines: [],
          newLines: afterArt.logicalLines,
          identityCorrected: afterArt.identityCorrected,
          labelSource: afterArt.labelSource,
          partialWarning: afterArt.partialWarning,
        }),
      );
    }
  }

  for (const [key, beforeArt] of beforeSnapshot) {
    if (!matchedBeforeKeys.has(key)) {
      units.push(
        makeDiffUnit({
          id: allocateUnitId(`pasal-${beforeArt.key.toLowerCase()}`),
          articleNumber: beforeArt.number,
          label: formatArticleLabel(beforeArt.number),
          chapter: beforeArt.chapter,
          status: "deleted",
          beforeRef: `${beforeArt.sourceFrbr}#${beforeArt.anchor}`,
          afterRef: null,
          beforePage: beforeArt.page,
          afterPage: null,
          amendmentInstruction: beforeArt.amendmentInstruction,
          oldLines: beforeArt.logicalLines,
          newLines: [],
        }),
      );
    }
  }

  const result: OfficialVersionDiffResult = {
    beforeFrbr,
    afterFrbr,
    comparisonMode: strategy,
    summary: summarizeUnits(units, unchangedCount),
    units,
    ...(unparsedAmendments.size ? { unparsedAmendmentFrbrs: [...unparsedAmendments] } : {}),
  };

  return params.invertResult ? invertOfficialDiffResult(result) : result;
}

export function diffOfficialDocuments(
  beforeDoc: OfficialDocument,
  afterDoc: OfficialDocument,
  options: OfficialDiffOptions = {},
): OfficialVersionDiffResult {
  const beforeFrbr = beforeDoc.frbr.replace(/^\//, "").toLowerCase();
  const afterFrbr = afterDoc.frbr.replace(/^\//, "").toLowerCase();

  const beforeArticles = collectSubstantiveArticles(beforeDoc);
  const beforeByKey = buildBeforeLookup(beforeArticles);
  const strategy = options.comparisonStrategy ?? "auto";
  const amendmentMode =
    strategy === "amendment"
      ? true
      : strategy === "consolidated"
        ? false
        : hasAmendmentItems(afterDoc);

  const units: OfficialDiffUnit[] = [];
  const usedIds = new Set<string>();
  const allocateUnitId = (base: string) => {
    let candidate = base.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
    let idx = 2;
    while (usedIds.has(candidate)) {
      candidate = `${base}-${idx++}`.toLowerCase();
    }
    usedIds.add(candidate);
    return candidate;
  };

  let unchangedCount = 0;

  if (amendmentMode) {
    const amendmentItems = collectAmendmentItems(afterDoc);
    const touchedBeforeKeys = new Set<string>();

    for (const item of amendmentItems) {
      const itemArticleKeys = new Set<string>();
      for (const afterArt of item.articles) {
        itemArticleKeys.add(afterArt.key);
        const beforeArt = beforeByKey.get(afterArt.key);
        if (beforeArt) {
          touchedBeforeKeys.add(beforeArt.key);
          if (comparisonKey(beforeArt.plainText) === comparisonKey(afterArt.plainText)) {
            unchangedCount++;
            continue;
          }
          units.push(
            makeDiffUnit({
              id: allocateUnitId(`pasal-${afterArt.key.toLowerCase()}`),
              articleNumber: afterArt.number,
              label: formatArticleLabel(afterArt.number),
              chapter: afterArt.chapter ?? beforeArt.chapter,
              status: "modified",
              beforeRef: `${beforeFrbr}#${beforeArt.anchor}`,
              afterRef: `${afterFrbr}#${afterArt.anchor}`,
              beforePage: beforeArt.page,
              afterPage: afterArt.page,
              amendmentInstruction: item.instruction || null,
              oldLines: beforeArt.logicalLines,
              newLines: afterArt.logicalLines,
              identityCorrected: afterArt.identityCorrected,
              labelSource: afterArt.labelSource,
              partialWarning: afterArt.partialWarning,
            }),
          );
        } else {
          units.push(
            makeDiffUnit({
              id: allocateUnitId(`pasal-${afterArt.key.toLowerCase()}`),
              articleNumber: afterArt.number,
              label: formatArticleLabel(afterArt.number),
              chapter: afterArt.chapter,
              status: "added",
              beforeRef: null,
              afterRef: `${afterFrbr}#${afterArt.anchor}`,
              beforePage: null,
              afterPage: afterArt.page,
              amendmentInstruction: item.instruction || null,
              oldLines: [],
              newLines: afterArt.logicalLines,
              identityCorrected: afterArt.identityCorrected,
              labelSource: afterArt.labelSource,
              partialWarning: afterArt.partialWarning,
            }),
          );
        }
      }

      // Check clause-based deletion instructions even when amendment-item also has article nodes
      for (const deletedKey of extractDeletedPasalKeysFromInstruction(item.instruction)) {
        if (itemArticleKeys.has(deletedKey) || touchedBeforeKeys.has(deletedKey)) continue;
        const beforeArt = beforeByKey.get(deletedKey);
        if (beforeArt) {
          touchedBeforeKeys.add(deletedKey);
          units.push(
            makeDiffUnit({
              id: allocateUnitId(`pasal-${beforeArt.key.toLowerCase()}`),
              articleNumber: beforeArt.number,
              label: formatArticleLabel(beforeArt.number),
              chapter: beforeArt.chapter,
              status: "deleted",
              beforeRef: `${beforeFrbr}#${beforeArt.anchor}`,
              afterRef: null,
              beforePage: beforeArt.page,
              afterPage: null,
              amendmentInstruction: item.instruction,
              oldLines: beforeArt.logicalLines,
              newLines: [],
            }),
          );
        }
      }
    }

    for (const [key] of beforeByKey) {
      if (!touchedBeforeKeys.has(key)) {
        unchangedCount++;
      }
    }
  } else {
    // Consolidated or full-text comparison
    const afterArticles = collectSubstantiveArticles(afterDoc);
    const matchedBeforeKeys = new Set<string>();
    const seenAfterKeys = new Set<string>();

    for (const afterArt of afterArticles) {
      if (afterArt.insideAttachment && seenAfterKeys.has(afterArt.key)) continue;
      seenAfterKeys.add(afterArt.key);

      const beforeArt = beforeByKey.get(afterArt.key);
      if (beforeArt) {
        matchedBeforeKeys.add(beforeArt.key);
        if (comparisonKey(beforeArt.plainText) === comparisonKey(afterArt.plainText)) {
          unchangedCount++;
          continue;
        }
        units.push(
          makeDiffUnit({
            id: allocateUnitId(`pasal-${afterArt.key.toLowerCase()}`),
            articleNumber: afterArt.number,
            label: formatArticleLabel(afterArt.number),
            chapter: afterArt.chapter ?? beforeArt.chapter,
            status: "modified",
            beforeRef: `${beforeFrbr}#${beforeArt.anchor}`,
            afterRef: `${afterFrbr}#${afterArt.anchor}`,
            beforePage: beforeArt.page,
            afterPage: afterArt.page,
            amendmentInstruction: null,
            oldLines: beforeArt.logicalLines,
            newLines: afterArt.logicalLines,
          }),
        );
      } else {
        units.push(
          makeDiffUnit({
            id: allocateUnitId(`pasal-${afterArt.key.toLowerCase()}`),
            articleNumber: afterArt.number,
            label: formatArticleLabel(afterArt.number),
            chapter: afterArt.chapter,
            status: "added",
            beforeRef: null,
            afterRef: `${afterFrbr}#${afterArt.anchor}`,
            beforePage: null,
            afterPage: afterArt.page,
            amendmentInstruction: null,
            oldLines: [],
            newLines: afterArt.logicalLines,
          }),
        );
      }
    }

    for (const [key, beforeArt] of beforeByKey) {
      if (!matchedBeforeKeys.has(key)) {
        units.push(
          makeDiffUnit({
            id: allocateUnitId(`pasal-${beforeArt.key.toLowerCase()}`),
            articleNumber: beforeArt.number,
            label: formatArticleLabel(beforeArt.number),
            chapter: beforeArt.chapter,
            status: "deleted",
            beforeRef: `${beforeFrbr}#${beforeArt.anchor}`,
            afterRef: null,
            beforePage: beforeArt.page,
            afterPage: null,
            amendmentInstruction: null,
            oldLines: beforeArt.logicalLines,
            newLines: [],
          }),
        );
      }
    }
  }

  const result: OfficialVersionDiffResult = {
    beforeFrbr,
    afterFrbr,
    comparisonMode: amendmentMode ? "amendment" : "consolidated",
    summary: summarizeUnits(units, unchangedCount),
    units,
  };

  return options.invertResult ? invertOfficialDiffResult(result) : result;
}
