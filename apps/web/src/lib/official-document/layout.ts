import type { getDocumentProxy } from "unpdf";
import { officialExplanationTitle } from "@juriscope/legal-engine";
import type { OfficialLine } from "./types";

type PdfPage = Awaited<ReturnType<Awaited<ReturnType<typeof getDocumentProxy>>["getPage"]>>;
type Fragment = { text: string; x: number; y: number; width: number; height: number; font: string };

export function characterCount(text: string) {
  return text.replace(/\s/g, "").length;
}

// Digit groups in OCR text: "Rp1.0O0.0O0.000,00", "Rp 1.000.O0O.0O0,00". The letter O only becomes 0 inside a
// token that is already a thousands-grouped number, so words and article suffixes are never touched.
const GROUPED_NUMBER_RE = /(?<![\p{L}\d])[\dOo]{1,3}(?:\.[\dOo]{3}){2,}(?:,[\dOo]{2})?(?![\p{L}\d])/gu;

/**
 * Repairs OCR glyphs that a regulation's own text proves: digit groups in amounts, and ayat markers that read
 * "(21" / "l2cl" / "(2al" when the marker sequence of the same article expects exactly that number.
 * Applied to OCR documents only; a text-layer PDF keeps its glyphs as published.
 */
export function repairOcrLines(lines: OfficialLine[]) {
  let previousAyat = 0;
  for (const line of lines) {
    if (line.cells || line.furniture) continue;
    let text = line.text.replace(GROUPED_NUMBER_RE, (token) =>
      /\d/.test(token.charAt(0)) ? token.replace(/[Oo]/g, "0") : token)
      // Inline references "ayat (ll, ayat (21, dan ayat (2al": a closing glyph read as l/1 right after "ayat (".
      .replace(/\bayat \((?:ll|(\d)1|(\d[a-z])l)(?=[\s,.;:]|$)/g, (_, digit?: string, lettered?: string) =>
        `ayat (${digit ?? lettered ?? "1"})`);
    // A printed marker "(2)" / "(l)" only advances the sequence; "(21", "l2l", "l2cl", "(2al" are rewritten when they fit.
    const printed = /^\s*\(([\dlI]{1,2})([a-z])?\)(?=\s)/.exec(text);
    // An ayat opens with a capitalised word; "(31 Desember 2024" is a wrapped date, never a damaged "(3)".
    const damaged = printed ? null :
      /^\s*(?:\((\d{1,2})1|[l(](\d{1,2})([a-z])?[l1)])(?=\s+(?!(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\b)[A-Z][a-z])/
        .exec(text);
    if (printed) previousAyat = Number(printed[1].replace(/[lI]/g, "1"));
    else if (damaged) {
      const number = Number(damaged[1] ?? damaged[2]);
      const letter = damaged[3] ?? "";
      if (letter ? number === previousAyat || number === previousAyat + 1 : number === previousAyat + 1) {
        text = text.replace(damaged[0], damaged[0].replace(/\S+$/, `(${number}${letter})`));
        previousAyat = number;
      }
    }
    line.text = text;
  }
}

export function isOfficialPdfArtifact(text: string) {
  // These fragments repeat at the same coordinate in the official Nunukan amendment.
  return /^(?:-\s*){10}ggfgfg$/.test(text.trim());
}

// OCR of the scanned "PRESIDEN REPUBLIK INDONESIA" letterhead (UU 1/2024): ":Ili iirl. IIIilNIinIiiEIA",
// "TI.I JTFIIIilNFIEFI;FIA". Mostly vertical strokes (I, l, i) with case flipping inside a word or bracket glyphs;
// Indonesian words and Roman headings ("BAB VIII", "LAMPIRAN III") never reach both.
function isVerticalStrokeNoise(text: string) {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length < 10) return false;
  const strokes = text.match(/[Iil]/g)?.length ?? 0;
  if (strokes < letters.length * 0.5) return false;
  const flips = text.match(/[a-z][A-Z]/g)?.length ?? 0;
  return flips >= 2 || /[{}[\];!|]/.test(text);
}

export function isGarbledTextLayerLine(text: string) {
  const trimmed = text.trim();
  // Keep malformed glyph noise distinct from a readable line containing a damaged word.
  if (/^(?:f,r\{rr:\S+|TIr:I\+Tf\.I\{Il|EITtrELItrEEIIEIn|rNIitr\[FEtA)$/i.test(trimmed)) return true;
  if (/^\S{8,}$/.test(trimmed) && /\p{L}/u.test(trimmed)) {
    const opening = trimmed.match(/\{/g)?.length ?? 0;
    const closing = trimmed.match(/\}/g)?.length ?? 0;
    if (opening + closing >= 2 && opening !== closing) return true;
  }
  if (isVerticalStrokeNoise(trimmed)) return true;
  const glyphs = text.replace(/\s/g, "");
  const unusualSymbols = glyphs.match(/[!"#$&'*<=>?@\\^_`{|}~]/g)?.length ?? 0;
  if (glyphs.length < 8 || unusualSymbols < 3 || /\p{L}{2}/u.test(text)) return false;
  if (/^([\p{P}\p{S}]{1,3})\1+$/u.test(glyphs) || /^[\d*•xX.,()/"“”'‘’:-]+$/u.test(glyphs)) return false;
  const punctuation = glyphs.match(/[\p{P}\p{S}]/gu)?.length ?? 0;
  return punctuation >= glyphs.length / 2;
}

export function garbledTextLayerLines(lines: OfficialLine[]): OfficialLine[] {
  const flagged = lines.map(({ text, cells }) => !cells && isGarbledTextLayerLine(text));
  // A short glyph sequence can resemble a table value in isolation.
  return lines.filter(({ text, page, cells }, index) => flagged[index] ||
    (!cells && flagged[index - 1] && flagged[index + 1] && lines[index - 1].page === page &&
      lines[index + 1].page === page && /^\d\s+\$\d$/.test(text.trim())));
}

export function textLayerCoverage(retained: number, source: number) {
  return source ? Math.min(retained / source, 1) : 0;
}

export interface RawPageData {
  viewportWidth: number;
  viewportHeight: number;
  fragments: Fragment[];
  sourceCharacters: number;
  rotated: boolean;
  hasOperators: boolean;
}

export async function extractPageRawData(page: PdfPage): Promise<RawPageData> {
  const viewport = page.getViewport({ scale: 1 });
  const { items, styles } = await page.getTextContent({ disableNormalization: true });
  let sourceCharacters = 0;
  let rotated = false;
  const fragments: Fragment[] = [];

  // PDF.js emits coordinates in PDF space. The viewport applies the page crop and rotation.
  for (const item of items) {
    if (!("str" in item)) continue;
    sourceCharacters += characterCount(item.str);
    if (!item.str.trim()) continue;
    const [a, b, , , tx, ty] = item.transform;
    const [x, y] = viewport.convertToViewportPoint(tx, ty);
    if (Math.abs(b) > Math.abs(a)) rotated = true;
    fragments.push({
      text: item.str, x, y, width: item.width, height: item.height || Math.hypot(a, b),
      font: item.fontName + " " + styles[item.fontName]?.fontFamily,
    });
  }

  let hasOperators = false;
  if (!sourceCharacters) {
    const operators = await page.getOperatorList();
    hasOperators = operators.fnArray.length > 0;
  }

  return {
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    fragments,
    sourceCharacters,
    rotated,
    hasOperators,
  };
}

export function buildPageLayout(raw: RawPageData, number: number, attachment: boolean) {
  const { viewportWidth, viewportHeight, fragments, sourceCharacters, rotated, hasOperators } = raw;
  const sortedFragments = [...fragments].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: Fragment[][] = [];
  for (const fragment of sortedFragments) {
    const row = rows.at(-1);
    const baseline = row?.[0];
    if (baseline && fragment.y - baseline.y <= Math.max(1.5, Math.min(fragment.height, baseline.height) * 0.27)) {
      row.push(fragment);
    } else rows.push([fragment]);
  }

  const margins = new Map<number, number>();
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    const start = Math.round(row[0].x / 4) * 4;
    const right = Math.max(...row.map(({ x, width }) => x + width));
    if (right - start > viewportWidth / 3 && Math.abs(start + right - viewportWidth) > 8) {
      margins.set(start, (margins.get(start) ?? 0) + 1);
    }
  }
  const margin = [...margins].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0]
    ?? Math.min(...rows.map((row) => row[0].x));
  const bodyRight = Math.max(viewportWidth - margin, 0);
  const lines: OfficialLine[] = [];
  const edges = new Map<OfficialLine, "top" | "bottom">();
  let inAttachment = attachment;
  let uncertainTable = false;

  for (const row of rows) {
    const first = row[0];
    let previous = first;
    let text = first.text;
    const cells = [text];
    const height = Math.max(first.height, 6);
    const right = Math.max(...row.map((fragment) => fragment.x + fragment.width));
    for (const fragment of row.slice(1)) {
      const gap = fragment.x - (previous.x + previous.width);
      const separator = gap > height * 2.2 ? "   " :
        gap > height * 0.15 && !/\s$/.test(text) && !/^\s/.test(fragment.text) ? " " : "";
      text += separator + fragment.text;
      if (separator === "   ") cells.push(fragment.text);
      else cells[cells.length - 1] += separator + fragment.text;
      previous = fragment;
    }
    const center = Math.abs(first.x + right - viewportWidth) <= 12 && right - first.x < viewportWidth * 0.7;
    const align = center ? "center" : Math.abs(right - bodyRight) < 10
      ? first.x - margin > 28 ? "right" : "justify" : "left";
    const font = row.reduce((longest, item) => item.text.length > longest.text.length ? item : longest).font;
    const line: OfficialLine = {
      text, align, page: number, indent: center ? 0 : Math.max(0, Math.round((first.x - margin) / height)),
    };
    if (/bold|black|demi/i.test(font)) line.emphasis = "bold";
    else if (/italic|oblique/i.test(font)) line.emphasis = "italic";
    if (/^LAMPIRAN(?:\s+[IVXLCDM]+|\s+\d+)?$/i.test(text.trim())) inAttachment = true;
    if (officialExplanationTitle.test(text.trim()) || /^DENGAN RAHMAT TUHAN YANG MAHA ESA$/i.test(text.trim())) inAttachment = false;
    if (inAttachment && cells.length > 1 && !center) {
      line.cells = cells;
      uncertainTable = true;
    }
    if (first.y < viewportHeight * 0.26) edges.set(line, "top");
    else if (first.y > viewportHeight * 0.82 ||
        (first.y > viewportHeight * 0.8 && /(?:\.\s*){3,}$|…$/.test(text.trim()))) edges.set(line, "bottom");
    lines.push(line);
  }

  return { lines, sourceCharacters, edges, inAttachment, uncertainTable, rotated, hasOperators };
}

export async function readLayout(page: PdfPage, number: number, attachment: boolean) {
  const raw = await extractPageRawData(page);
  return buildPageLayout(raw, number, attachment);
}
