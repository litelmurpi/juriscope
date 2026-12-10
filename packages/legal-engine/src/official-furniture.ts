import { matchesOrdinalGlyphs, type LayoutLine } from "./official-document";

type Edge = "top" | "bottom";
const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const presidency = /^(?:pres[i1l][diosel]{1,4}n|presiden)(?:\s+(?:republik indonesia))?$/i;
const republic = /^(?:[rf]?[eip]?[pfi][ut]?[b8][l|iu1k]{1,4}\s+)?ind[o0t][a-z0-9{\]|, ]{4,10}$/i;

function numberedPrefix(text: string) {
  return /^([0-9olit]{1,3})\s+((?:ketentuan|di antara|judul|pasal|penjelasan)\b.*)$/i.exec(text);
}

function isNumberedCatchword(before: string, after: string) {
  const a = numberedPrefix(before), b = numberedPrefix(after);
  if (!a || !b) return false;
  const words = a[2].split(" "), continuation = b[2].split(" ");
  if (words.length > 5 || continuation.length <= words.length) return false;
  const same = (left: string, right: string) => left === right ||
    (/^\d+$/.test(left) && matchesOrdinalGlyphs(right, Number(left))) ||
    (/^\d+$/.test(right) && matchesOrdinalGlyphs(left, Number(right)));
  return same(a[1], b[1]) && words.every((word, index) => same(word, continuation[index]));
}

type PageCandidate = { value: number; shape: "dashed" | "labeled" | "bare" };

function parsePageNumber(line: LayoutLine, text: string, maxPage: number): PageCandidate | undefined {
  if (line.cells) return;
  const dashed = /^[-–—_]+\s*([0-9OlItT]{1,4})(?:\s*[,]?\s*[-–—_]+\s*[,.]?|\s*)$/.exec(text)?.[1]
    ?? /^([0-9OlItT]{1,4})\s*[-–—_]+$/.exec(text)?.[1];
  if (dashed) {
    const value = Number(dashed.toUpperCase().replace(/O/g, "0").replace(/[LI]/g, "1").replace(/T/g, "7"));
    return Number.isInteger(value) && value >= 1 && value <= 5000 ? { value, shape: "dashed" } : undefined;
  }
  const labeled = /^(?:hal\.?|halaman)\s*(\d{1,4})(?:\s*(?:dari|\/)\s*(\d{1,4}))?$/i.exec(text);
  if (labeled) {
    const value = Number(labeled[1]);
    const total = labeled[2] ? Number(labeled[2]) : undefined;
    return value >= 1 && value <= 5000 && (total === undefined || value <= total) ? { value, shape: "labeled" } : undefined;
  }
  const bare = /^([1-9]\d{0,3})$/.exec(text)?.[1];
  if (bare) {
    const value = Number(bare);
    return value <= maxPage ? { value, shape: "bare" } : undefined;
  }
}

export function markOfficialFurniture<Line extends LayoutLine>(lines: Line[], edges: ReadonlyMap<Line, Edge>) {
  const repeated = new Map<string, Set<number>>();
  const candidates = new Map<Line, { key: string; kind: NonNullable<LayoutLine["furniture"]>; edge: Edge; bare?: boolean }>();
  const pageLines = new Map<number, Line[]>();
  const pageStarts = new Map<number, string[]>();
  const maxPage = lines.reduce((max, line) => Math.max(max, line.page), 0);
  let previous: Line | undefined;
  for (const line of lines) {
    const group = pageLines.get(line.page);
    if (group) group.push(line);
    else pageLines.set(line.page, [line]);
    const edge = edges.get(line);
    const text = line.text.trim().replace(/\s+/g, " ");
    let candidate: { key: string; kind: NonNullable<LayoutLine["furniture"]>; edge: Edge; bare?: boolean } | undefined;
    const pageNumber = edge ? parsePageNumber(line, text, maxPage) : undefined;
    if (edge && pageNumber !== undefined) {
      candidate = {
        key: edge + ":page:" + (line.page - pageNumber.value),
        kind: "page-number",
        edge,
        bare: pageNumber.shape === "bare",
      };
    } else if (edge === "bottom" && /^SK\s+No\.?\s*[0-9][0-9A-Z\s]{3,12}[.]?$/i.test(text)) {
      candidate = { key: "copy-mark", kind: "copy-mark", edge };
    } else if (edge && /^www\.[\w.-]+\.go\.id$/i.test(text)) {
      candidate = { key: text.toLowerCase(), kind: "copy-mark", edge };
    } else if (edge === "top" && (presidency.test(text) ||
        (previous?.page === line.page && presidency.test(previous.text.trim()) && republic.test(text)))) {
      candidate = { key: presidency.test(text) ? "presidency" : "republic", kind: "running-header", edge };
    }
    previous = line;
    if (candidate) {
      const pages = repeated.get(candidate.key) ?? new Set<number>();
      pages.add(line.page);
      repeated.set(candidate.key, pages);
      candidates.set(line, candidate);
    } else if (edge !== "bottom") {
      const start = pageStarts.get(line.page) ?? [];
      if (start.length < 8) start.push(normalize(text));
      pageStarts.set(line.page, start);
    }
  }
  const formattedPageCounts = new Map<string, Set<number>>();
  for (const [line, entry] of candidates) {
    if (entry.kind === "page-number" && !entry.bare) {
      const pages = formattedPageCounts.get(entry.key) ?? new Set<number>();
      pages.add(line.page);
      formattedPageCounts.set(entry.key, pages);
    }
  }
  for (const [line, entry] of candidates) {
    const count = repeated.get(entry.key)?.size ?? 0;
    if (entry.kind !== "page-number") {
      if (count >= 2) line.furniture = entry.kind;
      continue;
    }
    const formattedCount = formattedPageCounts.get(entry.key)?.size ?? 0;
    if (!entry.bare) {
      if (count >= 3 || (count >= 2 && maxPage <= 4)) line.furniture = "page-number";
      continue;
    }
    if (count < 3) continue;
    const group = pageLines.get(line.page) ?? [];
    const index = group.indexOf(line);
    const flankedByDash = entry.edge === "top" &&
      /^[-–—]$/.test(group[index - 1]?.text.trim() ?? "") &&
      /^[-–—]$/.test(group[index + 1]?.text.trim() ?? "");
    if (formattedCount >= 3 && flankedByDash) {
      line.furniture = "page-number";
      continue;
    }
    const atTopBoundary = entry.edge === "top" &&
      (line.align !== "left" || line.indent >= 2) &&
      group.slice(0, index).every((item) => candidates.get(item)?.kind === "running-header" && (repeated.get(candidates.get(item)!.key)?.size ?? 0) >= 2);
    const atBottomBoundary = entry.edge === "bottom" &&
      group.slice(index + 1).every((item) => candidates.get(item)?.kind === "copy-mark" && (repeated.get(candidates.get(item)!.key)?.size ?? 0) >= 2);
    if (atTopBoundary || atBottomBoundary) line.furniture = "page-number";
  }
  for (const [index, line] of lines.entries()) {
    const next = lines[index + 1];
    const beforeCopyMark = next?.page === line.page && next.furniture === "copy-mark";
    if ((edges.get(line) !== "bottom" && !beforeCopyMark) || line.furniture) continue;
    const prefix = normalize(line.text);
    const ellipsis = /(?:\.\s*){2,}$|…$/.test(line.text.trim());
    const sameNextStart = beforeCopyMark && /^(?:pasal|bab|bagian|paragraf)\b/i.test(prefix) &&
      pageStarts.get(line.page + 1)?.some((text) => text === prefix);
    if (prefix.length >= 4 && (sameNextStart || pageStarts.get(line.page + 1)?.some((text) =>
      (ellipsis && (text === prefix || text.startsWith(prefix + " "))) || isNumberedCatchword(prefix, text)))) {
      line.furniture = "catchword";
    }
  }
}
