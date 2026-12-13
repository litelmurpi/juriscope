import type { getDocumentProxy } from "unpdf";
import type { OfficialLine } from "./types";

type PdfPage = Awaited<ReturnType<Awaited<ReturnType<typeof getDocumentProxy>>["getPage"]>>;
type Fragment = { text: string; x: number; y: number; width: number; height: number; font: string };

export function characterCount(text: string) {
  return text.replace(/\s/g, "").length;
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
    if (/^(?:PENJELASAN|DENGAN RAHMAT TUHAN YANG MAHA ESA)$/i.test(text.trim())) inAttachment = false;
    if (inAttachment && cells.length > 1 && !center) {
      line.cells = cells;
      uncertainTable = true;
    }
    if (first.y < viewportHeight * 0.26) edges.set(line, "top");
    else if (first.y > viewportHeight * 0.82) edges.set(line, "bottom");
    lines.push(line);
  }

  return { lines, sourceCharacters, edges, inAttachment, uncertainTable, rotated, hasOperators };
}

export async function readLayout(page: PdfPage, number: number, attachment: boolean) {
  const raw = await extractPageRawData(page);
  return buildPageLayout(raw, number, attachment);
}
