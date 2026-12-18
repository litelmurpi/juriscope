// Read-only audit of extraction and diff quality for every regulation cached in Neon.
// Usage: node --disable-warning=ExperimentalWarning --env-file-if-exists=.env.local \
//          scripts/audit-extraction-quality.mjs [--out audit.json] [--samples 3] [--no-recompute]
// Only SELECTs are issued. Nothing is written to the database (readCachedDocument is NOT used
// because it touches last_read_at); the read-time cleaning from cache.ts is mirrored below.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { gunzip } from "node:zlib";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const srcRoot = join(webRoot, "src");
const fromWeb = createRequire(new URL("../package.json", import.meta.url));

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") {
      return next(pathToFileURL(fromWeb.resolve("next/dist/compiled/server-only/empty")).href, context);
    }
    if (specifier.startsWith("@/")) {
      const base = join(srcRoot, specifier.slice(2));
      for (const candidate of [base + ".ts", base + ".tsx", join(base, "index.ts")]) {
        if (existsSync(candidate)) return next(pathToFileURL(candidate).href, context);
      }
    }
    if (specifier.startsWith(".") && !/\.[mc]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith(".ts")) {
      const ts = new URL(specifier + ".ts", context.parentURL);
      if (existsSync(fileURLToPath(ts))) return next(ts.href, context);
      const index = new URL(specifier + "/index.ts", context.parentURL);
      if (existsSync(fileURLToPath(index))) return next(index.href, context);
    }
    return next(specifier, context);
  },
});

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    samples: { type: "string", default: "3" },
    "no-recompute": { type: "boolean" },
    // Audit ingest --dry-run --output JSON in place of the stored row for the same FRBR (repeatable).
    "docs-dir": { type: "string", multiple: true },
  },
});
const SAMPLES = Number(values.samples) || 3;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set (expected in apps/web/.env.local).");
  process.exit(1);
}

const { neon } = await import("@neondatabase/serverless");
const { isOfficialSignatureFooter } = await import("@juriscope/legal-engine");
const { characterCount, garbledTextLayerLines, isGarbledTextLayerLine, isOfficialPdfArtifact, repairOcrLines } =
  await import("../src/lib/official-document/layout.ts");
const { parserVersion } = await import("../src/lib/official-document/extract.ts");
const { DIFF_CACHE_VERSION, legacyParserVersions } = await import("../src/lib/official-document/cache.ts");
const { diffOfficialDocumentChain, diffOfficialDocuments, extractArticleLogicalLines } = await import(
  "../src/lib/official-document/version-diff.ts"
);

const sql = neon(process.env.DATABASE_URL);
const decompress = promisify(gunzip);

// ponytail: mirrors cleanCachedDocument (cache.ts) because it is not exported; keep in sync.
function cleanCachedDocument(result) {
  const pages = new Set();
  let removed = 0;
  let retained = 0;
  const ocr = result.document.extraction.method === "ocr";
  const visit = (nodes) => {
    for (const node of nodes) {
      node.lines = node.lines.filter((line) => !isOfficialPdfArtifact(line.text));
      if (ocr) repairOcrLines(node.lines);
      const badLines = garbledTextLayerLines(node.lines);
      if (badLines.length) {
        const rejected = new Set(badLines);
        node.lines = node.lines.filter((line) => !rejected.has(line));
        for (const { page, text } of badLines) {
          pages.add(page);
          removed += characterCount(text);
        }
      }
      for (const line of node.lines) {
        if (!line.cells && isOfficialSignatureFooter(line.text)) line.furniture = "copy-mark";
        retained += characterCount(line.text);
      }
      if (node.heading && isGarbledTextLayerLine(node.heading)) node.heading = null;
      visit(node.children);
    }
  };
  visit(result.document.nodes);
  if (removed) {
    const { extraction } = result.document;
    if (extraction.method === "text-layer") extraction.coverage *= retained / (retained + removed);
    extraction.issues.push(`Bagian teks yang rusak tidak ditampilkan pada halaman ${[...pages].sort((a, b) => a - b).join(", ")}.`);
  }
  return { result, cleanedLines: removed };
}

// ---------- load ----------
const docRows = await sql`
  select frbr, parser_version, method, page_count, encode(bytes_compressed, 'base64') as payload
  from official_documents order by frbr`;
const diffRows = await sql`
  select cache_key, before_frbr, after_frbr, parser_version, diff_version, expires_at > now() as live,
    encode(bytes_compressed, 'base64') as payload
  from official_diff_cache order by before_frbr, after_frbr, diff_version`;

const docs = new Map();
for (const row of docRows) {
  const document = JSON.parse((await decompress(Buffer.from(row.payload, "base64"))).toString("utf8"));
  const { result } = cleanCachedDocument({ state: "ready", document, outline: [] });
  docs.set(row.frbr, { row, document: result.document, served: [parserVersion, ...legacyParserVersions].includes(row.parser_version) });
}
for (const dir of values["docs-dir"] ?? []) {
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".json"))) {
    const result = JSON.parse(readFileSync(join(dir, file), "utf8"));
    if (result.state !== "ready") continue;
    const { document } = cleanCachedDocument(result).result;
    const row = { ...docs.get(document.frbr)?.row, frbr: document.frbr, parser_version: `${document.extraction.parserVersion} (dry-run)` };
    docs.set(document.frbr, { row, document, served: true });
  }
}

// ---------- helpers ----------
const walk = (nodes, visit, ctx = { section: "body", inItem: false, chapterOpen: null }) => {
  for (const node of nodes) {
    const section = node.kind === "elucidation" || node.kind.startsWith("elucidation") ? "elucidation"
      : node.kind === "attachment" ? "attachment" : ctx.section;
    const next = { section, inItem: ctx.inItem || node.kind === "amendment-item" };
    visit(node, ctx);
    walk(node.children, visit, next);
  }
};
const words = (text) => text.toLowerCase().match(/\p{L}+/gu) ?? [];
const norm = (text) => text.replace(/\s+/g, " ").trim();

// Vocabulary from every cached document, used to recognise split words and glyph typos.
const vocab = new Map();
for (const { document } of docs.values()) {
  walk(document.nodes, (node) => {
    for (const line of node.lines) {
      if (line.furniture) continue;
      for (const w of words(line.text)) vocab.set(w, (vocab.get(w) ?? 0) + 1);
    }
  });
}
const freq = (w) => vocab.get(w) ?? 0;
const SHORT_WORDS = new Set(["di", "ke", "dan", "ini", "itu", "dari", "yang", "atau", "pada", "oleh", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z", "se", "tak", "per", "pun", "nya", "lah", "kah", "tah"]);

// Class 1: garbage / non-text
const GARBAGE = [
  [/[\uE000-\uF8FF]/u, "private-use glyph"],
  [/\uFFFD/u, "replacement char"],
  [/Ã.|â€|Â[\s\u00a0]/u, "mojibake"],
  [/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u, "control char"],
  [/[~^`|\\{}<>]{3,}/u, "symbol run"],
];
function garbageReason(text) {
  if (isGarbledTextLayerLine(text)) return "non-text glyph line";
  // A damaged glyph inside readable text remains part of the source transcript.
  if (/\p{L}{2}/u.test(text) && /\s/.test(text)) return null;
  for (const [re, why] of GARBAGE) if (re.test(text)) return why;
  const glyphs = text.replace(/\s/g, "");
  if (glyphs.length >= 6 && !/\p{L}{2}/u.test(text) && !/^[\d\s.,()/:%;\-–—*•"“”'‘’]+$/u.test(text) &&
      (glyphs.match(/[\p{P}\p{S}]/gu)?.length ?? 0) >= glyphs.length * 0.4) return "symbol-heavy line";
  return null;
}

// Class 2: page furniture that is NOT flagged as furniture (so it renders as article text)
const FURNITURE = [
  [/^[-–—]\s*[0-9OlItTL]{1,4}\s*[-–—]$/, "dashed page number"],
  [/^(?:hal\.?|halaman|hlm\.?)\s*\d+(?:\s*(?:dari|\/)\s*\d+)?$/i, "labelled page number"],
  [/^(?:(?:https?:\/\/|www\.)[^\s]+|www\.djpp\.depkumham\.go\.id\S*\s+.*file:\/\/\/.*)$/i, "URL"],
  [/salinan sesuai dengan aslinya|^SALINAN PERATURAN\b|^SESUAI DENGAN ASLINYA$|^DAERAH SESUAI DENGAN ASLINYA$/i, "Salinan sesuai aslinya"],
  [/^\d{4},\s*No\.\s*\d+/, "LN/BN running header (YYYY, No.N)"],
  [/^jdih\b/i, "JDIH stamp"],
  [/^SK\s+No\.?\s*\d/i, "SK No stamp"],
  [/^PRESIDEN$/, "running header PRESIDEN"],
  [/^(?:REPUBLIK INDONESIA|REPUBLIK\s+INDONESIA)$/, "running header REPUBLIK INDONESIA"],
  [/^(?:BUPATI|GUBERNUR|WALI\s*KOTA|WALIKOTA)\s+[A-Z][A-Z ]+$/, "regional running header"],
  [/^(?:KEPALA BIRO HUKUM|Kepala Biro Hukum|Deputi Bidang|Asisten Deputi)/, "certification block"],
  [/^(?:Pasal\s*\d+[A-Z]?|BAB\s+[IVXLCDM]+|Bagian)\s*(?:(?:\.\s*){3,}|…)$/i, "structural catchword"],
];
function furnitureReason(text) {
  if (isOfficialSignatureFooter(text)) return "e-signature footer";
  for (const [re, why] of FURNITURE) {
    if (!re.test(text)) continue;
    return why;
  }
  return null;
}

// Class 3: OCR word breaks and glyph typos
const KNOWN_TYPOS = /\b(?:Pasai|Pasa1|PasaI|PasaJ|PaseJ|lndonesia|Pemerin\s+tah|d\s+engan|ayat\s*\(\s*l\s*\))\b/;
const GLYPH_SWAPS = [[/1/g, "l"], [/1/g, "i"], [/l/g, "i"], [/0/g, "o"], [/rn/g, "m"], [/cl/g, "d"], [/ii/g, "u"], [/I/g, "l"], [/j/g, "i"]];
function splitWords(text) {
  const out = [];
  const toks = text.split(/\s+/).filter(Boolean);
  for (let i = 0; i + 1 < toks.length; i++) {
    const a = toks[i], b = toks[i + 1];
    if (!/^\p{Ll}+$/u.test(b) || !/^\p{L}+$/u.test(a)) continue;
    const la = a.toLowerCase(), lb = b.toLowerCase();
    const joined = la + lb;
    if (freq(joined) < 10) continue;
    const aRare = freq(la) <= 1 && !SHORT_WORDS.has(la);
    const bRare = freq(lb) <= 1 && !SHORT_WORDS.has(lb);
    if (aRare || bRare) out.push(`${a} ${b}→${joined}`);
  }
  return out;
}
function glyphTypos(text) {
  const out = [];
  for (const raw of text.split(/\s+/)) {
    const tok = raw.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "");
    if (tok.length < 4 || !/\p{L}/u.test(tok)) continue;
    const lower = tok.toLowerCase();
    const mixedDigit = /\p{L}\d|\d\p{L}/u.test(tok) && !/^\d+[a-z]$/i.test(tok) && !/^[a-z]\d+$/i.test(tok);
    if (freq(lower) > 2 && !mixedDigit) continue;
    for (const [re, rep] of GLYPH_SWAPS) {
      const fixed = (re.source === "I" ? tok : lower).replace(re, rep).toLowerCase();
      if (fixed !== lower && freq(fixed) >= 10) { out.push(`${tok}→${fixed}`); break; }
    }
  }
  return out;
}

// Class 4 helpers
const STRUCT_SWALLOWED = /^(?:BAB\s+[IVXLCDM]+[A-Z]?|Bagian\s+Ke\w+|Paragraf\s*(?:\d+[A-Z]?|Ke\w+))(?:$|\s+\p{Lu})/u;
const ELUCIDATION_MERGED = /^(?:PENJELASAN\b|ATAS\s*$|I\.\s*UMUM$|UMUM$|II\.\s*PASAL DEMI PASAL$|PASAL DEMI PASAL$|Cukup jelas\.?$)/;
const ATTACHMENT_MERGED = /^LAMPIRAN\b/;
const CLOSING_MERGED = /^(?:Agar (?:supaya )?setiap orang mengetahuinya,?\s+memerintahkan\b|Ditetapkan di\b|Diundangkan di\b|Disahkan di\b)/;
const unhyphenated = (text) => [...text.matchAll(/(\p{L}{2,})-\s+(\p{Ll}{2,})/gu)]
  .filter((m) => freq((m[1] + m[2]).toLowerCase()) >= 3 && !/^(?:undang|perundang|sehari|masing|kanak|anak|sebaik|setinggi|serendah|selambat|sekurang|sedikit|sebanyak|seluas|berturut|turut|ganti|kira)$/i.test(m[1]))
  .map((m) => m[0]);

function push(bucket, sample) {
  bucket.count++;
  if (bucket.samples.length < SAMPLES) bucket.samples.push(sample);
}
const bucket = () => ({ count: 0, samples: [] });

// ---------- per document ----------
const docReports = [];
for (const [frbr, { row, document, served }] of docs) {
  const r = {
    frbr, served, parserVersion: row.parser_version, method: document.extraction.method, pageCount: document.pageCount,
    coverage: Number(document.extraction.coverage.toFixed(4)), issues: document.extraction.issues.length,
    articleCount: 0, bodyArticleCount: 0, bodyMaxNumber: 0, elucidationMaxNumber: 0,
    garbage: bucket(), furniture: bucket(), ocrSplit: bucket(), ocrTypo: bucket(),
    gaps: bucket(), duplicates: bucket(), ayatBreak: bucket(), headingSwallowed: bucket(),
    elucidationMerged: bucket(), attachmentMerged: bucket(), closingMerged: bucket(),
    unterminated: bucket(), hyphenation: bucket(), empty: bucket(), long: bucket(), logicalSplit: bucket(), angkaGaps: bucket(), falseAmendment: bucket(), swallowedByClosing: bucket(),
    nonArticleGarbage: 0, nonArticleFurniture: 0,
  };
  const bodyNumbersByScope = new Map();
  const sample = (node, line, text) => ({ pasal: node.label ?? node.id, page: line?.page ?? node.pageStart, text: text.slice(0, 220) });

  walk(document.nodes, (node, ctx) => {
    const isArticle = node.kind === "article" && !node.children.some((c) => c.kind === "amendment-item");
    // Lines outside articles still render; count garbage/furniture there separately.
    if (!isArticle) {
      for (const line of node.lines) {
        if (line.furniture || line.cells) continue;
        const t = norm(line.text);
        if (garbageReason(t)) r.nonArticleGarbage++;
        if (node.kind !== "closing" && node.kind !== "title" && furnitureReason(t, line.page, document.pageCount)) r.nonArticleFurniture++;
      }
    }
    if (node.kind === "closing") {
      for (const line of node.lines) {
        if (!line.furniture && /^Pasal\s+\d+[A-Z]?$/.test(norm(line.text))) push(r.swallowedByClosing, sample(node, line, norm(line.text) + " (di dalam node penutup)"));
      }
    }
    if (node.kind === "elucidation-article") {
      const n = /^Pasal\s+(\d+)$/i.exec(node.label ?? "")?.[1];
      if (n) r.elucidationMaxNumber = Math.max(r.elucidationMaxNumber, Number(n));
    }
    const items = node.children.filter((c) => c.kind === "amendment-item");
    for (let i = 1; i < items.length; i++) {
      const prev = Number(/\d+$/.exec(items[i - 1].label ?? "")?.[0]), cur = Number(/\d+$/.exec(items[i].label ?? "")?.[0]);
      if (cur > prev + 1) push(r.angkaGaps, { pasal: `${node.label} Angka ${prev} → ${cur}`, page: items[i].pageStart, text: `${cur - prev - 1} angka perubahan hilang (tertelan ke node sebelumnya)` });
    }
    if (node.kind === "amendment-item") {
      const instruction = node.lines.filter((l) => !l.furniture).slice(0, 4).map((l) => l.text).join(" ");
      const nested = [];
      walk(node.children, (child) => { if (child.kind === "article") nested.push(child); });
      // Real instructions start with a capital ("1. Ketentuan Pasal ..."); a lowercase start is a plain list item.
      if (/^\s*[0-9OLIT]{1,3}\s*\.\s*\p{Ll}/u.test(instruction) || node.pageEnd - node.pageStart > 15) {
        push(r.falseAmendment, { pasal: node.id, page: node.pageStart, text: `p${node.pageStart}-${node.pageEnd}, ${nested.length} pasal tertelan: ${norm(instruction).slice(0, 120)}` });
      }
    }
    // Carrier articles (Pasal 17 of an omnibus that holds amendment items) still occupy a body number.
    if (node.kind === "article" && !isArticle && ctx.section === "body" && !ctx.inItem) {
      const carrierNumber = /^Pasal\s+(\d+)$/i.exec(node.label ?? "")?.[1];
      if (carrierNumber) {
        const scope = node.id.replace(/pasal-[^-]+(?:-\d+)?$/, "").replace(/(?:bab|bagian|paragraf)-[a-z0-9-]*$/, "") || "root";
        const list = bodyNumbersByScope.get(scope) ?? [];
        list.push({ n: Number(carrierNumber), node });
        bodyNumbersByScope.set(scope, list);
      }
    }
    if (!isArticle) return;
    r.articleCount++;
    const scopeKey = ctx.section !== "body" ? null : node.id.replace(/pasal-[^-]+(?:-\d+)?$/, "").replace(/(?:bab|bagian|paragraf)-[a-z0-9-]*$/, "") || "root";
    const n = /^Pasal\s+(\d+)$/i.exec(node.label ?? "")?.[1];
    if (ctx.section === "body" && !ctx.inItem) {
      r.bodyArticleCount++;
      if (n) {
        r.bodyMaxNumber = Math.max(r.bodyMaxNumber, Number(n));
        const list = bodyNumbersByScope.get(scopeKey) ?? [];
        list.push({ n: Number(n), node });
        bodyNumbersByScope.set(scopeKey, list);
      }
    }

    const content = node.lines.filter((l) => !l.furniture);
    for (const line of content) {
      const t = norm(line.cells ? line.cells.join(" ") : line.text);
      if (!t || t.toLowerCase() === (node.label ?? "").toLowerCase()) continue;
      const g = garbageReason(t);
      if (g) push(r.garbage, { ...sample(node, line, t), why: g });
      const f = furnitureReason(t, line.page, document.pageCount);
      if (f) push(r.furniture, { ...sample(node, line, t), why: f });
      if (STRUCT_SWALLOWED.test(t)) push(r.headingSwallowed, sample(node, line, t));
      if (ELUCIDATION_MERGED.test(t)) push(r.elucidationMerged, sample(node, line, t));
      if (ATTACHMENT_MERGED.test(t)) push(r.attachmentMerged, sample(node, line, t));
      if (CLOSING_MERGED.test(t)) push(r.closingMerged, sample(node, line, t));
      for (const s of splitWords(t)) push(r.ocrSplit, { ...sample(node, line, t), why: s });
      for (const s of glyphTypos(t)) push(r.ocrTypo, { ...sample(node, line, t), why: s });
      if (KNOWN_TYPOS.test(t)) push(r.ocrTypo, { ...sample(node, line, t), why: "known typo pattern" });
      if (!g && /[€{}�]/u.test(t) && /\s/.test(t) && /\p{L}{2}/u.test(t)) {
        push(r.ocrTypo, { ...sample(node, line, t), why: "glyph damage inside retained text" });
      }
    }

    const logical = extractArticleLogicalLines(node);
    const text = logical.join("\n");
    for (const h of unhyphenated(text)) push(r.hyphenation, { ...sample(node, null, h), why: "hyphen not rejoined" });
    const chars = characterCount(text);
    if (chars < 15 && !/dihapus/i.test(text)) push(r.empty, sample(node, null, text || "(kosong)"));
    if (chars > 8000 || node.pageEnd - node.pageStart > 4) push(r.long, { ...sample(node, null, `${chars} chars, pages ${node.pageStart}-${node.pageEnd}`) });
    const last = logical.at(-1) ?? "";
    if (chars >= 15 && !/[.;:!?)"”]$/.test(last) && !/dihapus/i.test(last)) push(r.unterminated, sample(node, null, "…" + last.slice(-160)));

    // ayat sequence (1),(2),(3) at the start of logical lines
    // A logical line that starts with "(7)" right after "...dalam Pasal 7 ayat" is a cross-reference the
    // line segmenter split off (diff shows a fake new ayat), not a real ayat.
    const ayat = [];
    logical.forEach((l, i) => {
      const m = /^\((\d{1,2})\)/.exec(l);
      if (!m) return;
      if (i > 0 && /\b(?:ayat|ayat\s*\(\d+\)\s*(?:dan|atau|sampai dengan))$/i.test(logical[i - 1])) {
        push(r.logicalSplit, sample(node, null, logical[i - 1].slice(-80) + " ⏎ " + l.slice(0, 80)));
      } else ayat.push(Number(m[1]));
    });
    for (let i = 0; i < ayat.length; i++) {
      // A reset to (1) is a nested numbered list, not a broken ayat sequence.
      if (i > 0 && ayat[i] === 1) continue;
      const expected = i === 0 ? 1 : ayat[i - 1] + 1;
      if (ayat[i] !== expected) { push(r.ayatBreak, sample(node, null, `ayat ${ayat.slice(0, 12).join(",")}`)); break; }
    }
  });

  for (const list of bodyNumbersByScope.values()) {
    const seen = new Map();
    for (const { n, node } of list) {
      if (seen.has(n)) push(r.duplicates, { pasal: node.label, page: node.pageStart, text: `again after page ${seen.get(n)}` });
      else seen.set(n, node.pageStart);
    }
    const nums = [...seen.keys()].sort((a, b) => a - b);
    for (let i = 1; i < nums.length; i++) {
      if (nums[i] - nums[i - 1] > 1) push(r.gaps, { pasal: `Pasal ${nums[i - 1]} → ${nums[i]}`, page: seen.get(nums[i]), text: `${nums[i] - nums[i - 1] - 1} missing` });
    }
  }
  r.countMismatch = r.elucidationMaxNumber > 0 && r.bodyMaxNumber > 0 && r.elucidationMaxNumber !== r.bodyMaxNumber
    ? `body max ${r.bodyMaxNumber} vs penjelasan max ${r.elucidationMaxNumber}` : null;

  const perArticle = (x) => (r.articleCount ? x / r.articleCount : 0);
  const ocrRate = perArticle(r.ocrSplit.count + r.ocrTypo.count);
  const broken = r.garbage.count > 0 || r.furniture.count >= 3 || (r.ocrSplit.count + r.ocrTypo.count >= 5 && (ocrRate >= 0.1 || r.ocrSplit.count + r.ocrTypo.count >= 10)) || r.gaps.count > 2 ||
    r.duplicates.count > 0 || r.angkaGaps.count > 0 || r.falseAmendment.count > 0 || r.swallowedByClosing.count > 0 || r.elucidationMerged.count > 0 || r.closingMerged.count > 0 ||
    (r.articleCount === 0 && document.pageCount > 2) || r.empty.count > Math.max(2, r.articleCount * 0.05);
  const minor = r.furniture.count + r.ocrSplit.count + r.ocrTypo.count + r.gaps.count + r.ayatBreak.count +
    r.headingSwallowed.count + r.hyphenation.count + r.empty.count + r.long.count + r.unterminated.count +
    r.attachmentMerged.count + r.nonArticleGarbage > 0;
  r.severity = broken ? "user-visible broken" : minor ? "minor" : "clean";
  r.coverageMisleading = r.severity === "user-visible broken" && r.coverage >= 0.99;
  docReports.push(r);
}

// ---------- diffs ----------
const GLYPH_NORMAL = (s) => s.toLowerCase().replace(/rn/g, "m").replace(/[1il|!]/g, "l").replace(/0/g, "o").replace(/[^\p{L}\d]+/gu, "");
const FURNITURE_TOKENS = new Set(["presiden", "republik", "indonesia", "salinan", "sesuai", "dengan", "aslinya", "jdih", "www", "http", "https", "go", "id", "halaman", "hal", "dari"]);
function tokenBag(text) {
  const m = new Map();
  for (const t of text.toLowerCase().match(/[\p{L}\d]+/gu) ?? []) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}
function bagDelta(a, b) {
  const removed = [], added = [];
  const A = tokenBag(a), B = tokenBag(b);
  for (const [t, c] of A) for (let i = (B.get(t) ?? 0); i < c; i++) removed.push(t);
  for (const [t, c] of B) for (let i = (A.get(t) ?? 0); i < c; i++) added.push(t);
  return { removed, added };
}
function jaccard(a, b) {
  const A = new Set(words(a)), B = new Set(words(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}
function classifyUnit(u) {
  if (u.status !== "modified") return "structural";
  if (GLYPH_NORMAL(u.oldText) === GLYPH_NORMAL(u.newText)) {
    return u.oldText.replace(/\s+/g, "") === u.newText.replace(/\s+/g, "") ? "noise-whitespace" : "noise-punct-ocr";
  }
  const { removed, added } = bagDelta(u.oldText, u.newText);
  const delta = [...removed, ...added];
  if (delta.length && delta.every((t) => FURNITURE_TOKENS.has(t) || /^\d{1,4}$/.test(t))) return "noise-furniture";
  if (delta.length && delta.every((t) => {
    const other = removed.includes(t) ? added : removed;
    return other.some((o) => GLYPH_NORMAL(o) === GLYPH_NORMAL(t) || (t.length > 3 && (o.startsWith(t) || t.startsWith(o))));
  })) return "noise-ocr-split";
  return jaccard(u.oldText, u.newText) < 0.2 ? "low-similarity (check alignment)" : "real";
}
// Line level: a del row and an add row of the same unit that differ only by whitespace, case,
// punctuation or OCR glyphs show up red/green to the user although the wording did not change.
const SPACE_NORMAL = (s) => s.replace(/\s+/g, "");
const PUNCT_NORMAL = (s) => s.replace(/[^\p{L}\d]+/gu, "");
function lineNoise(u) {
  const out = { changedRows: 0, whitespace: 0, punct: 0, caseOnly: 0, ocrGlyph: 0, headingLeak: 0, samples: [] };
  const dels = u.lines.filter((l) => l.type === "del"), adds = u.lines.filter((l) => l.type === "add");
  out.changedRows = dels.length + adds.length;
  const used = new Set();
  for (const d of dels) {
    const idx = adds.findIndex((a, i) => !used.has(i) && GLYPH_NORMAL(a.text) === GLYPH_NORMAL(d.text));
    if (idx === -1) continue;
    used.add(idx);
    const a = adds[idx].text;
    const kind = SPACE_NORMAL(a) === SPACE_NORMAL(d.text) ? "whitespace"
      : PUNCT_NORMAL(a) === PUNCT_NORMAL(d.text) ? "punct"
      : PUNCT_NORMAL(a).toLowerCase() === PUNCT_NORMAL(d.text).toLowerCase() ? "caseOnly" : "ocrGlyph";
    out[kind] += 2;
    if (out.samples.length < 2) out.samples.push(`${u.label} [${kind}] "${d.text.slice(0, 90)}" → "${a.slice(0, 90)}"`);
  }
  for (const row of [...dels, ...adds]) {
    if (/^Pasal\s*\d+[A-Z]?$/i.test(row.text.trim())) {
      out.headingLeak++;
      if (out.samples.length < 3) out.samples.push(`${u.label} [headingLeak] "${row.text}"`);
    }
  }
  return out;
}
function analyzeUnits(units) {
  const counts = { total: units.length };
  const samples = {};
  for (const u of units) {
    const c = classifyUnit(u);
    counts[c] = (counts[c] ?? 0) + 1;
    if (u.status === "modified") {
      const n = lineNoise(u);
      for (const k of ["changedRows", "whitespace", "punct", "caseOnly", "ocrGlyph", "headingLeak"]) counts["rows_" + k] = (counts["rows_" + k] ?? 0) + n[k];
      if (n.whitespace + n.punct + n.ocrGlyph + n.headingLeak) counts.unitsWithLineNoise = (counts.unitsWithLineNoise ?? 0) + 1;
      for (const x of n.samples) (samples.lineNoise ??= []).length < SAMPLES * 2 && samples.lineNoise.push(x);
    }
    (samples[c] ??= []).length < SAMPLES && samples[c].push({ label: u.label, beforePage: u.beforePage, afterPage: u.afterPage, old: u.oldText.slice(0, 160), new: u.newText.slice(0, 160) });
  }
  // Added/deleted pairs that are really the same article under another number.
  const deleted = units.filter((u) => u.status === "deleted");
  const renumbered = [];
  for (const add of units.filter((u) => u.status === "added")) {
    const match = deleted.find((d) => characterCount(d.oldText) > 40 && jaccard(d.oldText, add.newText) >= 0.8);
    if (match) renumbered.push(`${match.label} (deleted) ≈ ${add.label} (added)`);
  }
  counts.renumberedAddDelete = renumbered.length;
  if (renumbered.length) samples.renumberedAddDelete = renumbered.slice(0, SAMPLES);
  const noise = (counts["noise-whitespace"] ?? 0) + (counts["noise-punct-ocr"] ?? 0) + (counts["noise-furniture"] ?? 0) + (counts["noise-ocr-split"] ?? 0);
  const modified = units.filter((u) => u.status === "modified").length;
  counts.noiseShareOfModified = modified ? Number((noise / modified).toFixed(3)) : 0;
  const noiseRows = (counts.rows_whitespace ?? 0) + (counts.rows_punct ?? 0) + (counts.rows_ocrGlyph ?? 0) + (counts.rows_headingLeak ?? 0);
  counts.noiseRowShare = counts.rows_changedRows ? Number((noiseRows / counts.rows_changedRows).toFixed(3)) : 0;
  return { counts, samples };
}

const pairs = new Map();
for (const row of diffRows) {
  const key = row.before_frbr + "|" + row.after_frbr;
  const payload = JSON.parse((await decompress(Buffer.from(row.payload, "base64"))).toString("utf8"));
  const entry = pairs.get(key) ?? { before: row.before_frbr, after: row.after_frbr, versions: [] };
  entry.versions.push({ diffVersion: row.diff_version, served: row.parser_version === parserVersion && row.diff_version === DIFF_CACHE_VERSION && row.live, payload });
  pairs.set(key, entry);
}
const diffReports = [];
for (const { before, after, versions } of pairs.values()) {
  const latest = versions.sort((a, b) => a.diffVersion.localeCompare(b.diffVersion)).at(-1);
  const stored = analyzeUnits(latest.payload.units);
  const report = {
    before, after, storedVersion: latest.diffVersion, storedServed: latest.served,
    comparisonMode: latest.payload.comparisonMode, mode: latest.payload.mode, summary: latest.payload.summary,
    stored,
  };
  const b = docs.get(before)?.document, a = docs.get(after)?.document;
  if (!values["no-recompute"] && b && a) {
    // Mirror route.ts: chain for 3+ stage amendments, invert when the user picked newer -> older.
    const chain = latest.payload.chainFrbrs ?? [];
    const year = (f) => Number(f.split("/").at(-2));
    const reverse = chain.includes(after) && chain.includes(before)
      ? chain.indexOf(before) > chain.indexOf(after)
      : latest.payload.comparisonMode === "amendment" && year(before) > year(after);
    const [lo, hi] = reverse ? [after, before] : [before, after];
    const loIdx = chain.indexOf(lo), hiIdx = chain.indexOf(hi);
    const chainDocs = chain.map((f) => docs.get(f)?.document);
    const amendmentPair = latest.payload.comparisonMode === "amendment";
    const diff = amendmentPair && hiIdx > 1 && loIdx !== -1 && chainDocs.slice(0, hiIdx + 1).every(Boolean)
      ? diffOfficialDocumentChain({
          beforeFrbr: lo, afterFrbr: hi, comparisonStrategy: "amendment", invertResult: reverse,
          beforeChainDocs: chainDocs.slice(0, loIdx + 1).map((d) => structuredClone(d)),
          afterChainDocs: chainDocs.slice(0, hiIdx + 1).map((d) => structuredClone(d)),
        })
      : diffOfficialDocuments(structuredClone(docs.get(lo).document), structuredClone(docs.get(hi).document),
          { comparisonStrategy: amendmentPair ? "auto" : "consolidated", invertResult: reverse });
    report.recomputed = { comparisonMode: diff.comparisonMode, summary: diff.summary, ...analyzeUnits(diff.units) };
  }
  diffReports.push(report);
}

// ---------- output ----------
const totals = {
  documents: docReports.length,
  served: docReports.filter((d) => d.served).length,
  current: docReports.filter((d) => d.parserVersion === parserVersion).length,
  clean: docReports.filter((d) => d.severity === "clean").length,
  minor: docReports.filter((d) => d.severity === "minor").length,
  broken: docReports.filter((d) => d.severity === "user-visible broken").length,
  coverageMisleading: docReports.filter((d) => d.coverageMisleading).length,
  diffPairs: diffReports.length,
  diffPairsWithNoise: diffReports.filter((d) => (d.recomputed ?? d.stored).counts.noiseRowShare > 0).length,
};
const result = { generatedAt: new Date().toISOString(), parserVersion, diffCacheVersion: DIFF_CACHE_VERSION, totals, docReports, diffReports };
if (values.out) writeFileSync(values.out, JSON.stringify(result, null, 2));

const cols = ["garbage", "furniture", "ocrSplit", "ocrTypo", "gaps", "duplicates", "ayatBreak", "logicalSplit", "angkaGaps", "falseAmendment", "swallowedByClosing", "headingSwallowed", "elucidationMerged", "attachmentMerged", "closingMerged", "unterminated", "hyphenation", "empty", "long"];
console.log("| document | pages | pasal | method | cov | " + cols.join(" | ") + " | severity |");
console.log("|" + " --- |".repeat(cols.length + 6));
for (const d of docReports) {
  console.log(`| ${d.frbr} | ${d.pageCount} | ${d.articleCount} | ${d.method} | ${d.coverage} | ` + cols.map((c) => d[c].count).join(" | ") + ` | ${d.severity} |`);
}
console.log("\nDiffs (stored → recomputed noise share of modified units):");
for (const d of diffReports) {
  const rc = d.recomputed?.counts;
  console.log(`${d.before} -> ${d.after} [${d.storedVersion}${d.storedServed ? ", served" : ", stale key"}] stored ${JSON.stringify(d.stored.counts)}${rc ? " | now " + JSON.stringify(rc) : ""}`);
}
console.log("\nTotals:", JSON.stringify(totals));
