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

const romanHeading = /^Pasal\s+([IVXLCDM]+)$/i;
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
    (glyph === "T" && number[index] === "1"));
}

function readHeading(line: LayoutLine, previousNumber?: number) {
  if (line.furniture || line.cells) return;
  const text = line.text.trim();
  const roman = romanHeading.exec(text)?.[1];
  if (roman) return roman;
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
  if (!extracted || !/\d/.test(extracted[1])) return;
  if (line.align !== "center" && !/^(?:PasaJ|PaseJ)\s*\d+[A-Z]?$/i.test(text) &&
      !/^[.'’]\s+Pasal\s+\d+$/.test(text)) return;
  return asDigits(extracted[1]) + normalizeHeadingSuffix(extracted[2]);
}
const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const amendmentIntro = /^(?:(?:Beberapa )?Ketentuan|Di antara|Pasal|Ayat|Judul|BAB|Bagian|Paragraf|Dalam|Lampiran|Angka|Penjelasan)\b/i;
const amendmentAction = /\b(?:diubah|dihapus|disisipkan|ditambah|diganti|tetap dengan perubahan)\b/i;

function readAmendment(line: LayoutLine, next?: LayoutLine) {
  if (line.furniture || line.cells) return;
  const text = line.text.trim().replace(/\s+/g, " ");
  if (/^(?:[IVXLCDM]+\.\s+)?(?:UMUM|PASAL DEMI PASAL)$/i.test(text)) return;
  const punctuated = /^([0-9OLIT]{1,3})\.\s*(\S.*)$/i.exec(text);
  if (punctuated && amendmentIntro.test(punctuated[2]) &&
      (!/^(?:Dalam|Ayat|Angka|Ketentuan lebih lanjut)\b/i.test(punctuated[2]) || amendmentAction.test(text))) return punctuated[1];
  const markless = /^([0-9OLIT]{1,3})\s+((?:Ketentuan|Di antara|Pasal|Judul|BAB|Bagian|Paragraf|Lampiran|Penjelasan)\b.*)$/i.exec(text);
  const continuation = next && !next.furniture && !/^\s*\d+[.\s]+(?:Ketentuan|Di antara|Pasal)\b/i.test(next.text) ? next.text : "";
  if (markless && amendmentAction.test(text + " " + continuation)) return markless[1];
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
  const yakniListMatch =
    /\byakni\s+((?:(?:Pasal|Pasil|PasaJ|PaseJ)\s+[0-9OLIT]+[A-Za-z]?(?:\s*(?:,|dan)\s*)?)+)/i.exec(clean);

  if (yakniListMatch) {
    const rawTokens = Array.from(
      yakniListMatch[1].matchAll(/\b(?:Pasal|Pasil|PasaJ|PaseJ)\s+([0-9OLIT]+[A-Za-z]?)\b/gi),
    ).map((m) => normalizeInstructionArticleToken(m[1]));

    const expectedSeq = diAntaraMatch
      ? buildInsertedSequence(
          normalizeInstructionArticleToken(diAntaraMatch[1]),
          normalizeInstructionArticleToken(diAntaraMatch[2]),
          rawTokens.length,
        )
      : [];

    rawTokens.forEach((tok, idx) => {
      const expected = expectedSeq[idx];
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

  function consume(line: Line, firstNumericArticle: LayoutLine | undefined, declaredCarrier: boolean,
    ordinal?: string, nextOrdinal?: string, verifiedOrdinal?: number) {
    if (line.furniture) {
      append(line);
      return;
    }
    const text = line.text.trim().replace(/\s+/g, " ");
    const article = line === firstNumericArticle ? "1" : readHeading(line, previousNumber);
    const attachmentTitle = /^LAMPIRAN(?:\s+[IVXLCDM]+|\s+\d+)?$/i.test(text);
    const explanationTitle = /^PENJELASAN$/i.test(text);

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
      start("elucidation", (enclosure ? enclosure.id + "-" : "") + "penjelasan", line, explanationTitle ? text : null);
    } else if (section === "attachment") {
      append(line);
      if (/^DENGAN RAHMAT TUHAN YANG MAHA ESA$/i.test(text) && stack[0]?.lines.some(({ text: content }) => /^(?:UNDANG-UNDANG|PERATURAN)\b/i.test(content.trim()))) {
        enclosure = stack[0];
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
    } else if (/^(?:Agar (?:supaya )?setiap orang mengetahui|Disahkan di\b|Ditetapkan di\b|Diundangkan di\b)/i.test(text) ||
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
      roman = start("article", (enclosure ? enclosure.id + "-" : "") + "pasal-" + slug(article), line, text);
      amendment = undefined;
      previousNumber = undefined;
    } else {
      const glyph = ordinal && !/^\d+$/.test(ordinal);
      // A damaged ordinal can only fill the single position between two witnessed numbers.
      const expected = (amendment?.number ?? 0) + 1;
      const number = verifiedOrdinal ?? (glyph
        ? /^\d+$/.test(nextOrdinal ?? "") && Number(nextOrdinal) === expected + 1 &&
          matchesOrdinalGlyphs(ordinal, expected) ? expected : undefined
        : ordinal && Number(ordinal));
      const item = stack.find((node) => node.kind === "amendment-item");
      const activeArticle = stack.find((node) => node.kind === "article");
      if (!roman && !numericCarrier && activeArticle && number === 1 &&
          activeArticle.lines.some(({ text: content }) => /\b(?:diubah|dihapus|disisipkan|ketentuan)\b/i.test(content))) {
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
          if (glyph || verifiedOrdinal !== undefined) {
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
        let resolvedArticle = article;
        let resolvedLabel = "Pasal " + article;
        let normalizedFromOcr = false;
        if (!exitCarrier && item) {
          const instructionText = item.lines.map((itemLine) => itemLine.text.trim()).join(" ");
          const targets = extractInstructionTargetArticles(instructionText);
          const childIndex = item.children.filter((child) => child.kind === "article").length;
          const positionalTarget = targets[childIndex];
          const matchedTarget =
            (positionalTarget && isOcrGlyphSimilar(article, positionalTarget) ? positionalTarget : undefined) ??
            targets.find((t) => isOcrGlyphSimilar(article, t));
          if (matchedTarget) {
            resolvedArticle = matchedTarget;
            resolvedLabel = "Pasal " + matchedTarget;
            normalizedFromOcr = true;
          }
        }
        const node = start("article", (base ? base.id + "-" : "") + "pasal-" + slug(resolvedArticle), line, resolvedLabel);
        if (normalizedFromOcr) {
          node.labelSource = "normalized";
          issues.push(`Normalisasi nomor pasal OCR "Pasal ${article}" → "${resolvedLabel}" pada ${item?.label ?? item?.id}, hlm. ${line.page}.`);
        }
        if (declaredCarrier) numericCarrier = node;
        if (/^\d+$/.test(resolvedArticle)) previousNumber = Number(resolvedArticle);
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
      const ordinals = lines.map((line, index) => readAmendment(line, lines[index + 1]));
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
            if (asDigits(ordinals[j]!) === "1" && /Undang[-– ]Undang\s+(?:Nomor\s+)?[0-9OLIT]+\s+Tahun\b/i.test(declaration) &&
                /diubah(?:\s+menjadi)?(?:\s+sebagai\s+berikut)?\s*:/i.test(declaration)) declared.add(index);
            break;
          }
          const targetArticle = readHeading(candidate);
          if (targetArticle) {
            const declaration = opening.join(" ");
            if (/Undang[-– ]Undang\s+(?:Nomor\s+)?[0-9OLIT]+\s+Tahun\b/i.test(declaration) &&
                /diubah(?:\s+menjadi)?(?:\s+sehingga\s+berbunyi)?(?:\s+sebagai\s+berikut)?\s*:/i.test(declaration) &&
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
        if (declared.has(i) || /^(?:PENJELASAN|Agar (?:supaya )?setiap orang mengetahui|Disahkan di\b|Ditetapkan di\b)$/i.test(lines[i].text.trim())) {
          upcoming = undefined;
        } else if (ordinals[i]) upcoming = ordinals[i];
      }
      for (const [index, line] of lines.entries()) {
        consume(line, firstNumericArticle, declared.has(index), ordinals[index], following[index], verifiedOrdinals?.get(line));
        for (const node of stack) node.pageEnd = line.page;
      }
    },
    finish: () => roots,
    issues,
  };
}
