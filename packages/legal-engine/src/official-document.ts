export interface LayoutLine {
  text: string;
  indent: number;
  align: "left" | "center" | "right" | "justify";
  page: number;
  cells?: string[];
  furniture?: "running-header" | "page-number" | "catchword" | "copy-mark";
}

type Kind = "title" | "considering" | "observing" | "approval" | "chapter" | "part" | "paragraph"
  | "article" | "amendment-item" | "closing" | "elucidation" | "elucidation-general" | "elucidation-article"
  | "attachment" | "text";

interface Node<Line> {
  id: string;
  kind: Kind;
  label: string | null;
  labelSource?: "normalized";
  heading: string | null;
  lines: Line[];
  pageStart: number;
  pageEnd: number;
  children: Node<Line>[];
}

const romanHeading = /^Pasal\s+([IVXLCDM]+)\.?$/i;
const exactHeading = /^Pasal\s*(\d(?:\s*\d){0,4})(?:\s*([A-Z]|El))?$/i;
const extractedHeading = /^[.'’\s]*(?:Pasal|PasaJ|PaseJ|Pasa[17iT\]]|Pasd|Pelsal)[\s-]*([0-9OLIT]+(?:\s+[0-9OLIT]+)*)([A-Z]|El)?[.'’\s]*$/i;
const digits = { O: "0", L: "1", I: "1", T: "7" };
const asDigits = (value: string) => value.toUpperCase().replace(/\s/g, "")
  .replace(/[OLIT]/g, (glyph) => digits[glyph as keyof typeof digits]);

function normalizeHeadingSuffix(rawSuffix?: string): string {
  if (!rawSuffix) return "";
  const upper = rawSuffix.toUpperCase();
  return upper === "EL" ? "B" : upper;
}

export function matchesOrdinalGlyphs(token: string, expected: number) {
  const glyphs = token.toUpperCase();
  const number = String(expected);
  return glyphs.length === number.length && Array.from(glyphs).every((glyph, index) =>
    glyph === number[index] || digits[glyph as keyof typeof digits] === number[index] ||
    (glyph === "T" && number[index] === "1") || (glyph === "G" && number[index] === "9"));
}

export function editDistance(a: string, b: string) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

const headingDigitGlyphs: Record<string, string> = {
  O: "0", o: "0", D: "0", I: "1", l: "1", L: "1", i: "1", "!": "1", "|": "1", J: "1", t: "17", T: "17",
  Z: "2", z: "2", S: "5", s: "5", B: "8", g: "9", q: "9",
};

// Scanned headings lose both the keyword and the digits ("Fa:.sal I57", "P;:sal 3(19", "Persai 3 t6"). Such a
// line is a heading only when it is a short centred line, the keyword is within two edits of "Pasal", and the
// number reads as the next expected article in every glyph but one; a reference in running text is never centred.
function damagedHeadingNumber(line: LayoutLine, expected: number) {
  const text = line.text.trim();
  if (line.align !== "center" || text.length > 16 || /(?:[.\s]){3,}$/.test(text)) return false;
  const parts = /^([^\s\d]{3,8})\s*(\S.*)$/.exec(text);
  if (!parts) return false;
  const keyword = parts[1].replace(/[^\p{L}]/gu, "").toLowerCase();
  if (!/^[pfi]/.test(keyword) || keyword.length < 4 || editDistance(keyword, "pasal") > 2) return false;
  const glyphs = parts[2].replace(/[\s.,:;'’"`(){}\[\]\\]/g, "");
  const target = String(expected);
  if (!/\d/.test(glyphs) || glyphs.length !== target.length) return false;
  let misses = 0;
  for (const [index, glyph] of Array.from(glyphs).entries()) {
    if (glyph === target[index] || headingDigitGlyphs[glyph]?.includes(target[index])) continue;
    // A glyph that reads as another digit ("Pasnl 90" when 91 is expected) contradicts the sequence.
    if (/\d/.test(glyph) || headingDigitGlyphs[glyph]) return false;
    misses++;
  }
  return misses <= (target.length > 1 ? 1 : 0);
}

function readHeading(line: LayoutLine, previousNumber?: number) {
  if (line.furniture || line.cells) return;
  const text = line.text.trim();
  // A bulleted "• Pasal 5" is a heading only where the article sequence expects it, not a bulleted reference.
  const bulletHeading = /^[•●]\s+Pasal\s+(\d+)([A-Z]?)$/i.exec(text);
  if (bulletHeading && (previousNumber === undefined || Number(bulletHeading[1]) === previousNumber + 1 ||
      (bulletHeading[2] && Number(bulletHeading[1]) === previousNumber))) {
    return (bulletHeading[1] + bulletHeading[2]).toUpperCase();
  }
  if (bulletHeading) return;
  if (previousNumber !== undefined) {
    const glyph = /^(?:Pasal|Pasai|Pasa[1I]|Ptrsal)\s*([0-9OLIT'’ ]+)$/i.exec(text)?.[1];
    if (glyph && (/[OLIT'’]/i.test(glyph) || /^Ptrsal/i.test(text)) &&
        asDigits(glyph.replace(/['’]/g, "")) === String(previousNumber + 1)) {
      return String(previousNumber + 1);
    }
  }
  // "Pasal i." with a period is a list item or sentence end; a Roman heading with a period is printed uppercase.
  const roman = romanHeading.exec(text)?.[1];
  if (roman && (!text.endsWith(".") || /^[IVXLCDM]+$/.test(roman))) return roman.toUpperCase();
  const exact = exactHeading.exec(text);
  if (exact) {
    const number = exact[1].replace(/\s/g, "");
    const suffix = normalizeHeadingSuffix(exact[2]);
    if (suffix && suffix in digits && line.align === "center" && previousNumber !== undefined &&
        Number(number) < previousNumber && Number(asDigits(number + suffix)) === previousNumber + 1) {
      return asDigits(number + suffix);
    }
    return number + suffix;
  }
  // Layout and a bounded glyph alphabet distinguish a damaged heading from a reference in running text.
  if (/(?:[.\s]){3,}$/.test(text)) return;
  const extracted = extractedHeading.exec(text);
  if (!extracted && previousNumber !== undefined && damagedHeadingNumber(line, previousNumber + 1)) return String(previousNumber + 1);
  if (!extracted || !/\d/.test(extracted[1])) return;
  if (line.align !== "center" && !/^(?:PasaJ|PaseJ)\s*\d+[A-Z]?$/i.test(text) &&
      !/^[.'’]\s+Pasal\s+\d+$/.test(text)) return;
  return asDigits(extracted[1]) + normalizeHeadingSuffix(extracted[2]);
}
const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// OCR glues "Pasal68" and "164dihapus" and reads "Pasa1"; the digit is still a word boundary there.
// OCR also damages the opening word ("Ketentatan", "Ket.r-n1otan Pasal", "Di ar:lara Pasal") and the verb
// before "sehingga" ("diubal:", "dlubah"); a following "Pasal <n>" keeps those readings to instructions.
const amendmentIntro = /^(?:(?:(?:Beberapa )?Ketentuan|Di antara|Setelah|Sebelum|Pasal|Ayat|Judul|BAB|Bagian|Paragraf|Dalam|Lampiran|Angka|Penjelasan)\b|Pasa[l1I](?=\s*\d)|(?:Ket\S{3,9}|Di\s+\S{4,8})(?=\s+Pasa[l1I]\s*[0-9OLIT]))/i;
const amendmentAction = /(?<![\p{L}])(?:diubah|dihapus|disisipkan|ditambah(?:kan)?|diganti|tetap dengan perubahan|d[il1]u[bh]a\S{1,2}(?=\s+(?:sehingga|sebagai)\b|\s*$))(?!\p{L})/iu;
export const officialExplanationTitle = /^PENJE[LI1T][.,]?ASAN$/i;
// "Undang-Undang Nomor 2 Tal:un 2OO2 ... diubal: sebagai berikut:" in OCR'd omnibus declarations.
const lawCitation = /Undang[-– ]\s?Undang\s+(?:Nomor\s+)?[0-9OLIT]+\s+T\S{2,4}n\b/i;
const amendsAs = /(?<!\p{L})d[il1]u[bh]a\S{0,2}?(?:\s+menjadi)?(?:\s+sehingga\s+berbunyi)?(?:\s+sebagai\s+berikut)?\s*:/iu;
const closingCall = /^Agar (?:supaya )?setiap orang mengetahui/i;
const closingSignature = /^(?:Disahkan|Ditetapkan|Diundangkan) di\b/i;

function readAmendment(line: LayoutLine, next?: LayoutLine) {
  if (line.furniture || line.cells) return;
  const text = line.text.trim().replace(/\s+/g, " ");
  if (/^(?:[IVXLCDM]+\.\s+)?(?:UMUM|PASAL DEMI PASAL)$/i.test(text)) return;
  const numbered = /^([0-9OLIT]{1,2}g?|[0-9OLIT]{3})(?:\s*\.\s*|\s+)(\S.*)$/i.exec(text);
  if (!numbered || !/^[A-Z]/.test(numbered[2]) || !amendmentIntro.test(numbered[2])) return;
  const continuation = next && !next.furniture && !readHeading(next) &&
    !/^\s*[0-9OLIT]{1,3}(?:\s*\.|\s+(?:Ketentuan|Di antara|Setelah|Sebelum|Pasal)\b)/i.test(next.text)
    ? next.text : "";
  if (amendmentAction.test(text + " " + continuation)) return numbered[1];
}

function readAnnexAmendment(lines: LayoutLine[], index: number) {
  const line = lines[index];
  if (line.furniture || line.cells) return;
  const ordinal = /^(\d{1,3})\.\s+Ketentuan\s+(?:huruf\s+[A-Z]\s+Bab\s+[IVXLCDM]+\b|angka\s+\d+[a-z]?,\s*angka\s+\d+)/i
    .exec(line.text.trim())?.[1];
  if (!ordinal) return;
  let text = line.text;
  for (const next of lines.slice(index + 1, index + 16)) {
    if (next.furniture) continue;
    if (next.cells || readHeading(next) || /^\s*\d{1,3}\.\s+(?:Ketentuan|Pasal)\b/i.test(next.text)) break;
    text += " " + next.text;
    if (/\bLampiran\s+(?:[IVXLCDM]+|\d+)\b/i.test(text) && amendmentAction.test(text)) return ordinal;
  }
}

export function findQuotedArticleInstruction<Line extends LayoutLine>(lines: Line[], number: number): Line | undefined {
  const instruction = new RegExp("^\\s*\\d+[.\\s]+Ketentuan\\s+Pasal\\s+" + number +
    "\\s+(?:diubah|ditambah|disisipkan|diganti)\\b", "i");
  return lines.find((line) => !line.furniture && instruction.test(line.text));
}

const OCR_GLYPH_PAIRS = new Set([
  "8:B", "B:8",
  "5:S", "S:5",
  "0:O", "O:0",
  "0:D", "D:0",
  "0:Q", "Q:0",
  "1:I", "I:1",
  "1:L", "L:1",
  "2:Z", "Z:2",
  "6:G", "G:6",
]);

function normalizeOcrComparisonToken(value: string): string {
  const upper = value.trim().toUpperCase().replace(/\s+/g, "");
  return upper.replace(/^(\d+)EL$/, "$1B");
}

export function isOcrGlyphSimilar(ocrNumber: string, officialNumber: string): boolean {
  const a = normalizeOcrComparisonToken(ocrNumber);
  const b = normalizeOcrComparisonToken(officialNumber);
  if (!a || !b || a === b || a.length !== b.length) return false;
  let diffCount = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (!OCR_GLYPH_PAIRS.has(`${a[i]}:${b[i]}`)) return false;
    diffCount++;
  }
  return diffCount > 0;
}

function normalizeInstructionArticleToken(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "").replace(/EL$/, "B");
  const split = /^([0-9OLIT]+)([A-Z]?)$/.exec(cleaned);
  if (!split) return cleaned;
  return asDigits(split[1]) + split[2];
}

function buildInsertedSequence(startRaw: string, endRaw: string, count: number): string[] {
  const startMatch = /^(\d+)([A-Z]?)$/.exec(startRaw.toUpperCase());
  const endMatch = /^(\d+)([A-Z]?)$/.exec(endRaw.toUpperCase());
  if (!startMatch || !endMatch) return [];
  const baseNum = Number(startMatch[1]);
  const endNum = Number(endMatch[1]);
  if (endNum !== baseNum + 1 && !(endNum === baseNum && endMatch[2] > startMatch[2])) {
    return [];
  }
  const startCode = startMatch[2] ? startMatch[2].charCodeAt(0) + 1 : "A".charCodeAt(0);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const code = startCode + i;
    if (code > "Z".charCodeAt(0)) return [];
    out.push(`${baseNum}${String.fromCharCode(code)}`);
  }
  return out;
}

export function extractInstructionTargetArticles(instruction: string): string[] {
  const clean = instruction.replace(/\s+/g, " ").trim();
  if (!clean) return [];

  const targets: string[] = [];
  const pushUnique = (token: string) => {
    if (token && !targets.includes(token)) targets.push(token);
  };

  const diAntaraMatch =
    /\bDi\s+antara\s+Pasal\s+(\d+[A-Za-z]?)\s+dan\s+Pasal\s+(\d+[A-Za-z]?)\s+disisipkan\b/i.exec(clean);
  const articleRef = "(?:Pasal|Pasil|PasaJ|PaseJ)\\s+([0-9OLIT](?:\\s*[0-9OLIT]){0,4}(?:\\s*(?:El|[A-Z]))?)\\b";
  const list = new RegExp("\\bya[kl]ni\\s+(" + articleRef +
    "(?:\\s*(?:,\\s*(?:dan\\s+)?|dan\\s+)" + articleRef + ")*)", "gi");
  const rawTokens = Array.from(clean.matchAll(list)).flatMap(([, refs]) =>
    Array.from(refs.matchAll(new RegExp(articleRef, "gi")), ([, token]) => normalizeInstructionArticleToken(token)));

  if (rawTokens.length) {
    const expectedSeq = diAntaraMatch
      ? buildInsertedSequence(
          normalizeInstructionArticleToken(diAntaraMatch[1]),
          normalizeInstructionArticleToken(diAntaraMatch[2]),
          rawTokens.length,
        )
      : [];

    rawTokens.forEach((tok, idx) => {
      const previous = /^([0-9]+)([A-Z])$/.exec(targets.at(-1) ?? "");
      const next = /^([0-9]+)([A-Z])$/.exec(rawTokens[idx + 1] ?? "");
      const betweenLetters = previous && next && previous[1] === next[1] &&
        next[2].charCodeAt(0) === previous[2].charCodeAt(0) + 2
        ? previous[1] + String.fromCharCode(previous[2].charCodeAt(0) + 1)
        : undefined;
      const expected = expectedSeq[idx] ?? betweenLetters;
      if (expected && tok !== expected && isOcrGlyphSimilar(tok, expected)) {
        pushUnique(expected);
      } else {
        pushUnique(tok);
      }
    });
    if (targets.length > 0) return targets;
  }

  const ketentuanMatches = clean.matchAll(
    /\b(?:Ketentuan\s+(?:ayat\s*\([^)]+\)\s*(?:dan\s+ayat\s*\([^)]+\)\s*)?)?|sehingga\s+)Pasal\s+([0-9OLIT]+[A-Za-z]?)\s+(?:diubah|ditambah|disisipkan|berbunyi)\b/gi,
  );
  for (const m of ketentuanMatches) {
    pushUnique(normalizeInstructionArticleToken(m[1]));
  }
  if (targets.length > 0) return targets;

  const directMatches = clean.matchAll(/\bPasal\s+([0-9OLIT]+[A-Za-z]?)\s+(?:diubah|ditambah)\b/gi);
  for (const m of directMatches) {
    pushUnique(normalizeInstructionArticleToken(m[1]));
  }
  return targets;
}

export function createOfficialParser<Line extends LayoutLine = LayoutLine>() {
  const roots: Node<Line>[] = [];
  const usedIds = new Set<string>();
  const issues: string[] = [];
  let stack: Node<Line>[] = [];
  let section: "body" | "elucidation" | "attachment" = "body";
  let roman: Node<Line> | undefined;
  let enclosure: Node<Line> | undefined;
  let numericCarrier: Node<Line> | undefined;
  let amendment: { indent: number; number: number } | undefined;
  let amendmentTargets: string[] | undefined;
  let nextAmendmentTarget = 0;
  let bodyClosed = false;
  let bodyStarted = false;
  let previousNumber: number | undefined;

  function start(kind: Kind, baseId: string, line: Line, label: string | null = null) {
    let id = baseId;
    for (let count = 2; usedIds.has(id); count++) id = baseId + "-" + count;
    usedIds.add(id);
    const node: Node<Line> = {
      id, kind, label, heading: null, lines: [line], pageStart: line.page, pageEnd: line.page, children: [],
    };
    if (label && (kind === "article" || kind === "elucidation-article") && /^Pasal\s/i.test(label) &&
        line.text.trim().replace(/\s+/g, " ").toLowerCase() !== label.toLowerCase()) {
      node.labelSource = "normalized";
      issues.push(`Normalisasi label hlm. ${line.page}: "${line.text}" → "${label}".`);
    }
    (stack.at(-1)?.children ?? roots).push(node);
    stack.push(node);
    return node;
  }

  function through(parent?: Node<Line>) {
    stack = parent ? stack.slice(0, stack.indexOf(parent) + 1) : [];
  }

function append(line: Line) {
    const current = stack.at(-1);
    if (!current) start(roots.length ? "text" : "title", roots.length ? "teks" : "judul", line);
    else if (current.children.length) start("text", current.id + "-teks", line);
    else {
      if (["chapter", "part", "paragraph"].includes(current.kind) && !current.heading && !line.furniture && !line.cells) {
        current.heading = line.text;
      }
      current.lines.push(line);
    }
  }

  function consume(lines: Line[], index: number, firstNumericArticle: LayoutLine | undefined, declaredCarrier: boolean,
    promulgation: boolean, ordinal?: string, nextOrdinal?: string, verifiedOrdinal?: number) {
    const line = lines[index];
    if (line.furniture) {
      append(line);
      return;
    }
    const text = line.text.trim().replace(/\s+/g, " ");
    let article = line === firstNumericArticle ? "1" : readHeading(line, previousNumber);
    if (!article && !bodyStarted && section === "body" && !line.cells && line.align === "center" &&
        /^Pasa[l1]\s*[Il]\.?$/i.test(text)) {
      const intro = lines.slice(index + 1, index + 5).find((candidate) => !candidate.furniture);
      if (intro && /^Beberapa ketentuan dalam\b/i.test(intro.text.trim())) article = "I";
    }
    const activeItem = section === "body" ? stack.find((node) => node.kind === "amendment-item") : undefined;
    const rawToken = activeItem && !line.cells &&
      /^(?:Pasal|Pasa[1lI\]])\s*([0-9A-Z](?:\s*[0-9A-Z]){0,5})([!])?$/i.exec(text);
    let matchedTargetIndex = -1;
    if (activeItem && rawToken) {
      amendmentTargets ??= extractInstructionTargetArticles(activeItem.lines.filter(({ furniture }) => !furniture)
        .map(({ text: content }) => content).join(" "));
      const raw = rawToken[1].replace(/\s/g, "").toUpperCase();
      const positionalTarget = amendmentTargets[nextAmendmentTarget];
      const followingTarget = amendmentTargets[nextAmendmentTarget + 1];
      const matchesTarget = (target: string) => raw === target || article === target ||
        isOcrGlyphSimilar(raw, target) || (!!article && isOcrGlyphSimilar(article, target));
      // UU 18/2025 prints 11B between 11A and 11C; the text layer reads the damaged heading as "11E!".
      const damagedSuffix = rawToken[2] && line.align === "center" && nextAmendmentTarget > 0 && followingTarget &&
        raw.endsWith("E") && positionalTarget?.endsWith("B") && raw.slice(0, -1) === positionalTarget.slice(0, -1);
      const nextHeading = damagedSuffix ? lines.slice(index + 1, index + 36).find((candidate) =>
        readHeading(candidate) || readAmendment(candidate)) : undefined;
      if (positionalTarget && (matchesTarget(positionalTarget) ||
          (nextHeading && readHeading(nextHeading) === followingTarget))) {
        matchedTargetIndex = nextAmendmentTarget;
      } else {
        matchedTargetIndex = amendmentTargets.findIndex((target, index) => index >= nextAmendmentTarget && matchesTarget(target));
      }
      // A genuine heading of the next body article after a numeric carrier ("Pasal 98" after carrier Pasal 97) is
      // not a damaged quote of an instruction target; only an exact target match may claim it.
      const nextBodyArticle = !!article && !!numericCarrier &&
        Number(article) === Number(numericCarrier.label?.match(/\d+$/)?.[0]) + 1;
      if (matchedTargetIndex !== -1 && nextBodyArticle && article !== amendmentTargets[matchedTargetIndex]) {
        matchedTargetIndex = -1;
      } else if (matchedTargetIndex !== -1) article = amendmentTargets[matchedTargetIndex];
      else if (line.align === "center" && /^\d+$/.test(article ?? "")) {
        const previous = [...stack].reverse().find((node) => node.kind === "article")?.label;
        const suffix = /^Pasal (\d+)([A-Y])$/.exec(previous ?? "");
        if (suffix) {
          const code = suffix[2].charCodeAt(0);
          const expected = suffix[1] + String.fromCharCode(code + 1);
          if (isOcrGlyphSimilar(raw, expected)) {
            const next = lines.slice(index + 1, index + 60).find((candidate) =>
              readHeading(candidate) || readAmendment(candidate));
            if (next && readHeading(next) === suffix[1] + String.fromCharCode(code + 2)) article = expected;
          }
        }
      }
    }
    // Inside an item of a numeric carrier the amended law is quoted with Arabic numbers, so "Pasal I"
    // there is the OCR glyph of "Pasal 1" ("1 Ketentuan Pasal I diubah"), not an amending roman Pasal.
    if (article && /^[IL]+$/.test(article) && !roman && numericCarrier && stack.some((node) => node.kind === "amendment-item")) {
      article = asDigits(article);
    }
    const attachmentTitle = /^LAMPIRAN(?:\s+[IVXLCDM]+|\s+\d+)?$/i.test(text);
    const explanationTitle = !line.cells && officialExplanationTitle.test(text);

    if (!line.cells && (attachmentTitle || (!stack.length && section === "attachment"))) {
      section = "attachment";
      through();
      enclosure = undefined;
      roman = undefined;
      numericCarrier = undefined;
      amendment = undefined;
      bodyClosed = false;
      bodyStarted = false;
      const suffix = attachmentTitle ? slug(text.replace(/^lampiran\s*/i, "")) : "";
      start("attachment", "lampiran-" + (suffix || "1"), line, attachmentTitle ? text : null);
    } else if (explanationTitle || (!stack.length && section === "elucidation")) {
      section = "elucidation";
      through(enclosure);
      start("elucidation", (enclosure ? enclosure.id + "-" : "") + "penjelasan", line, explanationTitle ? "PENJELASAN" : null);
    } else if (section === "attachment") {
      append(line);
      if (/^DENGAN RAHMAT TUHAN YANG MAHA ESA$/i.test(text) &&
          stack[0]?.lines.some(({ text: content }) => /^(?:UNDANG-UNDANG|PERATURAN)\b/i.test(content.trim())) &&
          !stack[0].lines.some(({ text: content }) => /^[A-Z]\.\s+(?:BENTUK|RANCANGAN)\b/u.test(content.trim()))) {
        enclosure = stack[0];
        previousNumber = undefined;
        section = "body";
      }
    } else if (section === "elucidation") {
      if (article || /^(?:[IVXLCDM]+[.\s]+)?(?:UMUM|PASAL DEMI PASAL)$/i.test(text)) {
        const explanation = stack.find((node) => node.kind === "elucidation");
        through(explanation);
        const general = !article && /UMUM$/i.test(text);
        const id = article ? "pasal-" + slug(article) : general ? "umum" : "pasal-demi-pasal";
        start(general ? "elucidation-general" : "elucidation-article", (explanation?.id ?? "penjelasan") + "-" + id, line,
          article ? "Pasal " + article : text);
        if (/^\d+$/.test(article ?? "")) previousNumber = Number(article);
      } else append(line);
    } else if (promulgation || closingSignature.test(text) ||
        /^(?:TAMBAHAN )?(?:LEMBARAN|BERITA) (?:NEGARA|DAERAH)\b[^()]+(?:TAHUN|NOMOR)\s+[A-Z0-9]+(?:\s+NOMOR\s+[A-Z0-9]+)?$/.test(text)) {
      if (!bodyClosed) {
        through(enclosure);
        start("closing", (enclosure ? enclosure.id + "-" : "") + "penutup", line);
        bodyClosed = true;
      } else append(line);
    } else if (bodyClosed) {
      append(line);
    } else if (/(?:[.\s]{3,}|…)$/u.test(text) && /^(?:Menimbang|Mengingat|Memutuskan|Menetapkan)\s*:?\s*(?:\.|…)/i.test(text)) {
      append(line);
    } else if (!bodyStarted && /^(?:Menimbang|Mengingat|Memperhatikan)(?:\s*[:：]|\s+(?:[a-z0-9][.)]?\s+)?(?:bahwa|Pasal|Undang-Undang)\b)/i.test(text)) {
      through(enclosure);
      const label = text.match(/^\w+/)?.[0] ?? text;
      start(/^Menimbang$/i.test(label) ? "considering" : "observing", (enclosure ? enclosure.id + "-" : "") + slug(label), line, label);
    } else if (!bodyStarted && /^(?:Dengan Persetujuan(?: Bersama)?\b|MEMUTUSKAN\s*[:：]?\s*$|Menetapkan(?:\s*[:：]|\s+(?:UNDANG-UNDANG|PERATURAN)\b))/i.test(text)) {
      if (stack.some((node) => node.kind === "approval")) append(line);
      else {
        through(enclosure);
        start("approval", (enclosure ? enclosure.id + "-" : "") + "persetujuan", line);
      }
    } else if (article && /^[IVXLCDM]+$/.test(article)) {
      bodyStarted = true;
      through(enclosure);
      roman = start("article", (enclosure ? enclosure.id + "-" : "") + "pasal-" + slug(article), line, "Pasal " + article);
      amendment = undefined;
      previousNumber = undefined;
    } else {
      const glyph = ordinal && !/^\d+$/.test(ordinal);
      // A damaged ordinal can only fill the single position between two witnessed numbers.
      const expected = (amendment?.number ?? 0) + 1;
      const witnessed = /^\d+$/.test(nextOrdinal ?? "") && Number(nextOrdinal) === expected + 1;
      // OCR can also drop a leading digit ("5. Ketentuan Pasal 88" between 14 and 16).
      const dropped = !glyph && ordinal && amendment && Number(ordinal) < expected && expected >= 10 &&
        String(expected).endsWith(ordinal) && witnessed;
      const number = verifiedOrdinal ?? (glyph
        ? witnessed && matchesOrdinalGlyphs(ordinal, expected) ? expected : undefined
        : dropped ? expected : ordinal && Number(ordinal));
      const item = stack.find((node) => node.kind === "amendment-item");
      const activeArticle = stack.find((node) => node.kind === "article");
      if (!roman && !numericCarrier && activeArticle && number === 1 &&
          activeArticle.lines.some(({ text: content, furniture }) => !furniture && amendmentAction.test(content))) {
        numericCarrier = activeArticle;
      }
      const carrier = roman ?? numericCarrier;
      const sourceInstruction = amendmentAction.test(text);
      if (carrier && typeof number === "number" && (!amendment || line.indent <= amendment.indent + 1 ||
          number === amendment.number + 1 || sourceInstruction)) {
        if (number > (amendment?.number ?? 0)) {
          through(carrier);
          const node = start("amendment-item", carrier.id + "-angka-" + number, line, "Angka " + number);
          amendment = { indent: line.indent, number };
          amendmentTargets = undefined;
          nextAmendmentTarget = 0;
          if (glyph || dropped || verifiedOrdinal !== undefined) {
            node.labelSource = "normalized";
            issues.push(`Normalisasi angka perubahan "${ordinal}" → ${number} pada ${carrier.label}, hlm. ${line.page}${verifiedOrdinal !== undefined ? " (cocok dengan gambar PDF)" : ""}.`);
          }
          return;
        }
      }
      const chapter = /^BAB\s+(?:[IVXLCDM]+[A-Z]?|\d+)$/i.test(text);
      const part = /^Bagian\s+(?:Ke\s*-?\s*[a-z]+(?:\s+[a-z]+)*|\d+)$/i.test(text);
      const paragraph = /^Paragraf\s+\d+[A-Z]?$/i.test(text);
      const carrierNumber = numericCarrier?.label?.match(/\d+$/)?.[0];
      const itemHasArticle = Boolean(article && item?.children.some((child) =>
        child.kind === "article" && child.label?.toLowerCase() === "pasal " + article.toLowerCase()));
      const namedInItem = !itemHasArticle && item?.lines.some(({ text: content }) =>
        [...content.matchAll(/\bPasal\s+(\d+[A-Z]?)\b/gi)].some((match) => match[1] === article));
      const pendingOrdinal = amendment && nextOrdinal && Number(asDigits(nextOrdinal)) > amendment.number;
      const chapterTag = chapter ? /^BAB\s+([IVXLCDM]+[A-Z]?|\d+)$/i.exec(text)?.[1] : undefined;
      const itemMentionsChapter = Boolean(chapterTag && item?.lines.some(({ text: content }) =>
        new RegExp("\\bBAB\\s+" + chapterTag + "\\b", "i").test(content)));
      const nextBodyArticle = declaredCarrier || (numericCarrier && article && (line.align === "center" || line.indent >= 3) && !namedInItem && !pendingOrdinal &&
        Number(article) === Number(carrierNumber) + 1);
      const nextBodyChapter = Boolean(chapter && numericCarrier && (!item || (!pendingOrdinal && !itemMentionsChapter)));
      if (nextBodyArticle || nextBodyChapter) {
        numericCarrier = undefined;
        amendment = undefined;
      }
      const exitCarrier = nextBodyArticle || nextBodyChapter;
      const base = exitCarrier ? enclosure : item ?? roman ?? numericCarrier ?? enclosure;
      const scope = exitCarrier ? carrier ?? enclosure : base;
      const boundary = scope ? stack.indexOf(scope) : -1;
      const structures = (exitCarrier && carrier ? stack.slice(0, boundary) : stack.slice(boundary + 1)).reverse();
      const activeChapter = structures.find((node) => node.kind === "chapter");
      const activePart = structures.find((node) => node.kind === "part");
      const activeParagraph = structures.find((node) => node.kind === "paragraph");
      if (chapter || part || paragraph) {
        bodyStarted = true;
        through(chapter ? base : part ? activeChapter ?? base : activePart ?? activeChapter ?? base);
        const parent = stack.at(-1);
        const kind = chapter ? "chapter" : part ? "part" : "paragraph";
        start(kind, slug(text) + (parent ? "-" + parent.id : ""), line, text);
      } else if (article) {
        bodyStarted = true;
        through(activeParagraph ?? activePart ?? activeChapter ?? base);
        if (!exitCarrier && matchedTargetIndex !== -1) nextAmendmentTarget = matchedTargetIndex + 1;
        const node = start("article", (base ? base.id + "-" : "") + "pasal-" + slug(article), line, "Pasal " + article);
        if (declaredCarrier) numericCarrier = node;
        if (/^\d+$/.test(article)) previousNumber = Number(article);
      } else append(line);
    }
  }

  return {
    push(lines: Line[], role: "body" | "elucidation" | "attachment" | "combined", newSource = true,
      verifiedOrdinals?: ReadonlyMap<Line, number>) {
      if (newSource) {
        through();
        roman = undefined;
        enclosure = undefined;
        numericCarrier = undefined;
        amendment = undefined;
        bodyClosed = false;
        bodyStarted = false;
        previousNumber = undefined;
        section = role === "elucidation" || role === "attachment" ? role : "body";
      }
      const firstIndex = newSource ? lines.findIndex((line) => !!readHeading(line)) : -1;
      const first = lines[firstIndex];
      const next = first && lines.slice(firstIndex + 1).find((line) => !!readHeading(line));
      const firstNumericArticle = first && next && readHeading(first) === "I" && readHeading(next) === "2" &&
        !lines.slice(firstIndex + 1, lines.indexOf(next)).some((line) => /^(?:\d+\.\s*)?(?:Ketentuan Pasal|Di antara Pasal)/i.test(line.text.trim()))
        ? first : undefined;
      const ordinals = lines.map((line, index) => readAmendment(line, lines[index + 1]) ?? readAnnexAmendment(lines, index));
      const promulgations = new Set<number>();
      let previousText = "";
      for (const [index, line] of lines.entries()) {
        if (line.furniture || line.cells) continue;
        const text = line.text.trim().replace(/\s+/g, " ");
        if (closingCall.test(text)) {
          const followingBody: string[] = [];
          let hasLaterArticle = false;
          let distance = 0;
          for (let cursor = index + 1; cursor < lines.length; cursor++) {
            const next = lines[cursor];
            if (next.furniture || next.cells) continue;
            const nextText = next.text.trim().replace(/\s+/g, " ");
            if (officialExplanationTitle.test(nextText) || /^LAMPIRAN\b/i.test(nextText)) break;
            if (readHeading(next)) {
              hasLaterArticle = true;
              break;
            }
            if (closingSignature.test(nextText)) {
              if (distance < 6) promulgations.add(index);
              break;
            }
            if (distance++ < 5) followingBody.push(nextText);
          }
          if (!hasLaterArticle && /\.\s*$/.test(previousText) &&
              /\bmemerintahkan\s+pengundangan\b/i.test([text, ...followingBody].join(" "))) {
            promulgations.add(index);
          }
        }
        previousText = text;
      }
      const declared = new Set<number>();
      // Omnibus Pasal name the other law and introduce a fresh numbered list in the source.
      for (let index = 0; index < lines.length; index++) {
        if (!/^\d+$/.test(readHeading(lines[index]) ?? "")) continue;
        const opening: string[] = [];
        for (let j = index + 1; j < Math.min(index + 24, lines.length); j++) {
          const candidate = lines[j];
          if (candidate.furniture) continue;
          if (ordinals[j]) {
            const declaration = opening.join(" ");
            if (asDigits(ordinals[j]!) === "1" && lawCitation.test(declaration) &&
                amendsAs.test(declaration)) declared.add(index);
            break;
          }
          const targetArticle = readHeading(candidate);
          if (targetArticle) {
            const declaration = opening.join(" ");
            if (lawCitation.test(declaration) &&
                amendsAs.test(declaration) &&
                new RegExp("\\bPasal\\s+" + targetArticle + "\\b", "i").test(declaration)) declared.add(index);
            break;
          }
          opening.push(candidate.text.trim());
        }
      }
      const following: (string | undefined)[] = [];
      let upcoming: string | undefined;
      for (let i = lines.length - 1; i >= 0; i--) {
        following[i] = upcoming;
        const text = lines[i].text.trim();
        if (declared.has(i) || promulgations.has(i) || officialExplanationTitle.test(text) || closingSignature.test(text)) {
          upcoming = undefined;
        } else if (ordinals[i]) upcoming = ordinals[i];
      }
      for (const [index, line] of lines.entries()) {
        consume(lines, index, firstNumericArticle, declared.has(index), promulgations.has(index), ordinals[index], following[index], verifiedOrdinals?.get(line));
        for (const node of stack) node.pageEnd = line.page;
      }
    },
    finish: () => roots,
    issues,
  };
}
