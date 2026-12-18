import { editDistance, matchesOrdinalGlyphs, type LayoutLine } from "./official-document";

type Edge = "top" | "bottom";
const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const folioGlyphs: Record<string, string> = { O: "0", L: "1", I: "1", T: "7" };
// "Pasnl 90", "P:rsal 282", "Fasal 323": an OCR'd heading keyword still compares equal to its catchword.
const fuzzyPasal = (text: string) => text.replace(/^([^\s\d]\S{2,6}[^\s\d])(?=\s*[0-9OLIT]+(?:\s*[.…]|\s*$))/, (keyword) => {
  const letters = keyword.replace(/[^\p{L}]/gu, "").toLowerCase();
  return /^[pfi]/.test(letters) && letters.length >= 4 && editDistance(letters, "pasal") <= 2 ? "Pasal" : keyword;
});
const catchwordPrefix = (text: string) =>
  normalize(fuzzyPasal(text.trim()).replace(/^\([sS]\)/, "(5)").replace(/^\((\d{1,2})[1lI](?=\s)/, "($1)")
    .replace(/^(?:Pasal|Pasai|Pasa[1IJ]|Ptrsal)\s*([0-9OLIT]+(?:\s+[0-9OLIT]+)*)(?=\s*(?:\.|…|$))/i,
      (_, n: string) => "Pasal " + n.replace(/\s/g, "").replace(/[OLIT]/gi, (glyph) => folioGlyphs[glyph.toUpperCase()])));
const presidency = /^(?:[pf]r[e3]s\s*[i1lt!][diose3l]{1,4}n|pfie[s]iden|presideh\{)(?:\s+republik indonesia)?$/i;
const republic = /^(?:(?:[fr]?rep[uo][be]l[i1lt|]k|fiepublik|rep1jblik|[rf]?[eip]?[pfi][ut]?[b8][l|iu1k]{1,4})\s+)?(?:[i1lt\]]{1,2}n?\{?d[o0t][a-z0-9{\]|, ]{4,10})$/i;
// OCR of the scanned State Secretariat frame: "RTPUBLIK INDONESIA", "R.EPUBUK INDONESIA".
function isRepublicHeader(text: string) {
  const words = text.replace(/[.,]/g, "").split(" ");
  return /^[\p{Lu}\d\s.,|]+$/u.test(text) && words.length === 2 &&
    editDistance(words[0], "REPUBLIK") <= 2 && editDistance(words[1], "INDONESIA") <= 2;
}
// The State Secretariat copy stamp; OCR turns its trailing "A" into 4/8 or glues it ("SK No2737MA").
const copyStamp = /^SK\s*No\.?\s*[0-9OlI][0-9A-Za-z'.,/$ ]{3,10}?(?:\s*[A-Z48])?[.,]?$/i;
// A folio printed between dashes; OCR may garble its digits ("- I[,0 -", "-tt7-", "-25,+ -").
const dashedFolioSlot = /^[-–—_.,'\s]{0,3}[-–—]\s*(\S{1,6}?)\s*([-–—]?)[\s,.'’]*$/;
const gazetteHeader = /^(\d{4},\s*No\.\s*\d+)(?:\s+-?\s*\d+\s*-?)?$/i;
const signatureFooter = /^(?:Dokumen ini telah ditandatangani secara elektronik (?:yang diterbitkan oleh Balai Sertifikasi Elektronik \(BSrE\), BSSN|menggunakan sertifikat elektronik)|yang diterbitkan oleh Balai Besar Sertifikasi Elektronik \(BSrE\), Badan Siber dan Sandi Negara \(BSSN\))\.?$/i;

export function isOfficialSignatureFooter(text: string) {
  return signatureFooter.test(text.trim().replace(/\s+/g, " "));
}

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
  const dashed = /^[-–—_]+\s*([0-9OLIT]{1,4})(?:\s*[,]?\s*[-–—_]+\s*[,.]?|\s*)$/i.exec(text)?.[1]
    ?? /^([0-9OLIT]{1,4})\s*[-–—_]+$/i.exec(text)?.[1];
  if (dashed) {
    const value = Number(dashed.toUpperCase().replace(/[OLIT]/g, (glyph) => folioGlyphs[glyph]));
    return Number.isInteger(value) && value >= 1 && value <= 5000 ? { value, shape: "dashed" } : undefined;
  }
  const labeled = /^(?:hal\.?|halaman|hlm\.?)\s*(\d{1,4})(?:\s*(?:dari|\/)\s*(\d{1,4}))?$/i.exec(text);
  if (labeled) {
    const value = Number(labeled[1]);
    const total = labeled[2] ? Number(labeled[2]) : undefined;
    return value >= 1 && value <= 5000 && (total === undefined || value <= total) ? { value, shape: "labeled" } : undefined;
  }
  const printFooter = /^(\d{1,4}) of (\d{1,4})\s+\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}\s+(?:AM|PM)$/i.exec(text);
  if (printFooter && Number(printFooter[1]) > 0 && Number(printFooter[1]) <= Number(printFooter[2])) {
    return { value: Number(printFooter[1]), shape: "labeled" };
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
  const firstPage = lines[0]?.page;
  const presidencyPages = new Set<number>();
  for (const line of lines) {
    const group = pageLines.get(line.page) ?? [];
    group.push(line);
    if (group.length === 1) pageLines.set(line.page, group);
    const edge = edges.get(line);
    const text = line.text.trim().replace(/\s+/g, " ");
    if (edge === "bottom" && !line.cells && isOfficialSignatureFooter(text)) {
      line.furniture = "copy-mark";
      continue;
    }
    let candidate: { key: string; kind: NonNullable<LayoutLine["furniture"]>; edge: Edge; bare?: boolean } | undefined;
    const pageNumber = edge ? parsePageNumber(line, text, maxPage) : undefined;
    const gazette = edge === "top" && !line.cells ? gazetteHeader.exec(text)?.[1] : undefined;
    if (edge && pageNumber !== undefined) {
      candidate = {
        key: edge + ":page:" + (line.page - pageNumber.value),
        kind: "page-number",
        edge,
        bare: pageNumber.shape === "bare",
      };
    } else if (edge === "bottom" && !line.cells && copyStamp.test(text)) {
      candidate = { key: "copy-mark", kind: "copy-mark", edge };
    } else if (edge && !line.cells &&
        (/^(?:https?:\/\/|www\.)[^\s]+$/i.test(text) ||
          /^www\.djpp\.depkumham\.go\.id\S*\s+.*file:\/\/\//i.test(text) ||
          (edge === "bottom" && /^(?:SALINAN PERATURAN BUPATI .+ TENTANG\b|DAERAH SESUAI DENGAN ASLINYA$)/i.test(text)) ||
          /^(?:Salinan sesuai dengan aslinya[.,]?|JDIH(?:\s+[^.]+)?)$/i.test(text) ||
          /^BAGIAN HUKUM SETDA (?:KABUPATEN|KOTA) [\p{Lu} ]+$/u.test(text) ||
          (edge === "bottom" && /^(?:Berita|Lembaran) Daerah\b.*\bTahun \d{4} Nomor \d+$/i.test(text)))) {
      candidate = { key: `${edge}:${text.toLowerCase()}`, kind: "copy-mark", edge };
    } else if (gazette) {
      candidate = { key: "gazette:" + normalize(gazette), kind: "running-header", edge: "top" };
    } else if (edge === "top" && !line.cells && presidency.test(text)) {
      presidencyPages.add(line.page);
      candidate = { key: "presidency", kind: "running-header", edge };
    } else if (edge === "top" && !line.cells && ((group.length <= 3 && republic.test(text) &&
        (presidencyPages.has(line.page) || /^REPUBLIK INDONESIA$/i.test(text))) ||
        (group.length <= 6 && isRepublicHeader(text)))) {
      candidate = { key: "republic", kind: "running-header", edge };
    } else if (edge === "top" && line.page !== firstPage && !line.cells &&
        /^(?:BUPATI|GUBERNUR|WALI\s*KOTA)\s+[\p{Lu}]+(?:\s+[\p{Lu}]+)*$/u.test(text)) {
      candidate = { key: text.toLowerCase(), kind: "running-header", edge };
    }
    if (candidate) {
      const pages = repeated.get(candidate.key) ?? new Set<number>();
      pages.add(line.page);
      repeated.set(candidate.key, pages);
      candidates.set(line, candidate);
    } else if (edge !== "bottom") {
      const start = pageStarts.get(line.page) ?? [];
      if (start.length < 8) start.push(catchwordPrefix(text));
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
      if (count >= (entry.key.startsWith("gazette:") ? 3 : 2)) line.furniture = entry.kind;
      continue;
    }
    const formattedCount = formattedPageCounts.get(entry.key)?.size ?? 0;
    if (!entry.bare) {
      if (count >= 3 || (count >= 2 && maxPage <= 4)) line.furniture = "page-number";
      continue;
    }
    const group = pageLines.get(line.page) ?? [];
    const index = group.indexOf(line);
    if (entry.edge === "top" && line.align === "center" && candidates.get(group[index - 1])?.key.startsWith("gazette:") &&
        group[index - 1]?.furniture === "running-header") {
      line.furniture = "page-number";
      continue;
    }
    if (count < 3) continue;
    const flankedByDash = entry.edge === "top" &&
      /^[-–—]$/.test(group[index - 1]?.text.trim() ?? "") &&
      /^[-–—]$/.test(group[index + 1]?.text.trim() ?? "");
    if (formattedCount >= 3 && flankedByDash) {
      line.furniture = "page-number";
      continue;
    }
    const atTopBoundary = entry.edge === "top" &&
      (line.align !== "left" || line.indent >= 2) &&
      group.slice(0, index).every((item) => item.furniture === "running-header");
    const atBottomBoundary = entry.edge === "bottom" &&
      group.slice(index + 1).every((item) => item.furniture === "copy-mark" ||
        (candidates.get(item)?.kind === "copy-mark" && (repeated.get(candidates.get(item)!.key)?.size ?? 0) >= 2));
    if (atTopBoundary || atBottomBoundary) line.furniture = "page-number";
  }
  markScannedFrame(pageLines, edges, firstPage);
  for (const [index, line] of lines.entries()) {
    const next = lines[index + 1];
    const beforeCopyMark = next?.page === line.page && next.furniture === "copy-mark";
    if ((edges.get(line) !== "bottom" && !beforeCopyMark) || line.furniture || line.cells) continue;
    if (edges.get(line) === "bottom" && beforeCopyMark && /(?:\.\s*){3,}$|…$/.test(line.text.trim())) {
      line.furniture = "catchword";
      continue;
    }
    const prefix = catchwordPrefix(line.text);
    const ellipsis = /(?:\.\s*){2,}$|…$/.test(line.text.trim());
    const letterCatchword = beforeCopyMark && /^[a-z]\.\s+\p{L}{4,}\.$/iu.test(line.text.trim());
    const samePageContinuation = ellipsis && edges.get(line) === "bottom" &&
      lines.slice(index + 1, index + 5).some((candidate) => {
        if (candidate.page !== line.page || candidate.furniture || candidate.cells) return false;
        const text = catchwordPrefix(candidate.text);
        return text.startsWith(prefix + " ") || (text === prefix && !/(?:\.\s*){2,}$|…$/.test(candidate.text.trim()));
      });
    const sameNextStart = (beforeCopyMark || edges.get(line) === "bottom") &&
      /^(?:pasal|bab|bagian|paragraf)\b/i.test(prefix) &&
      pageStarts.get(line.page + 1)?.some((text) => text === prefix);
    if (prefix.length >= 4 && (sameNextStart || samePageContinuation || pageStarts.get(line.page + 1)?.some((text) =>
      (ellipsis && (text === prefix || text.startsWith(prefix + " "))) ||
      (letterCatchword && text.startsWith(prefix + " ")) || isNumberedCatchword(prefix, text)))) {
      line.furniture = "catchword";
    }
  }
}

// Scanned presidential pages repeat one frame: emblem, PRESIDEN, REPUBLIK INDONESIA, "- folio -", text.
// OCR garbles each part differently per page ("PEPIIBLIK", "EEtrEIEtrN", "-tt7-", "- I[,0 -"), so the frame is
// recognised by position instead: in a document that already shows dashed folios on at least three pages, a
// dash-enclosed token among the first top-edge lines whose only predecessors are short non-sentence lines is
// that page's folio, and those predecessors are the header. Legal text never sits above the folio.
function isFolioSlot(text: string) {
  const slot = dashedFolioSlot.exec(text.trim());
  return Boolean(slot && (/\d/.test(slot[1]) || slot[2]));
}
function isFrameDebris(text: string) {
  const tokens = text.trim().split(/\s+/);
  return text.replace(/\s/g, "").length <= 22 &&
    tokens.filter((token) => /^\p{Ll}{3,}[,.;:]?$/u.test(token)).length < 2;
}
function markScannedFrame<Line extends LayoutLine>(pageLines: Map<number, Line[]>, edges: ReadonlyMap<Line, Edge>,
  firstPage: number | undefined) {
  let dashedFolios = 0;
  for (const group of pageLines.values()) {
    if (group.some((line) => line.furniture === "page-number" && edges.get(line) === "top" && /^[-–—]/.test(line.text.trim()))) dashedFolios++;
  }
  if (dashedFolios < 3) return;
  for (const [page, group] of pageLines) {
    if (page === firstPage) continue;
    const slot = group.findIndex((line, index) => index < 5 && edges.get(line) === "top" && !line.cells &&
      (line.furniture === "page-number" || (!line.furniture && isFolioSlot(line.text))));
    if (slot < 1) continue;
    const above = group.slice(0, slot);
    if (!above.every((line) => line.furniture === "running-header" ||
        (!line.furniture && !line.cells && edges.get(line) === "top" && isFrameDebris(line.text)))) continue;
    for (const line of above) line.furniture ??= "running-header";
    group[slot].furniture ??= "page-number";
  }
}
