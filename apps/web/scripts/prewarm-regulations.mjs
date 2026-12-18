import { existsSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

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

const DEFAULT_PREWARM_FRBRS = [
  "akn/id/act/uu/2008/11",
  "akn/id/act/uu/2016/19",
  "akn/id/act/uu/2024/1",
  "akn/id/act/pp/2013/99",
  "akn/id/act/pp/2015/55",
  "akn/id/act/pp/2026/27",
  "akn/id/act/uu/2022/27",
  "akn/id/act/uu/2003/13",
  "akn/id/act/uu/2023/17",
  "akn/id/act/uu/2023/1",
  "akn/id/act/uu/2023/6",
  "akn/id/act/uu/2023/4",
  "akn/id/act/uu/2021/7",
  "akn/id/act/pp/2025/28",
  "akn/id/act/pp/2021/5",
  "akn/id/act/uu/2020/11",
  "akn/id/act/pp/2021/35",
  "akn/id/act/pp/2021/36",
  "akn/id/act/uu/2003/20",
  "akn/id/act/uu/2011/12",
  "akn/id/act/perwali/kota-salatiga/2026/11",
  "akn/id/act/perwali/kota-salatiga/2026/12",
];

const DEFAULT_DIFF_PAIRS = [
  {
    before: "akn/id/act/uu/2008/11",
    after: "akn/id/act/uu/2016/19",
    chain: ["akn/id/act/uu/2008/11", "akn/id/act/uu/2016/19"],
  },
  {
    before: "akn/id/act/uu/2016/19",
    after: "akn/id/act/uu/2024/1",
    chain: ["akn/id/act/uu/2008/11", "akn/id/act/uu/2016/19", "akn/id/act/uu/2024/1"],
  },
  {
    before: "akn/id/act/uu/2008/11",
    after: "akn/id/act/uu/2024/1",
    chain: ["akn/id/act/uu/2008/11", "akn/id/act/uu/2016/19", "akn/id/act/uu/2024/1"],
  },
  {
    before: "akn/id/act/pp/2013/99",
    after: "akn/id/act/pp/2015/55",
    chain: ["akn/id/act/pp/2013/99", "akn/id/act/pp/2015/55"],
  },
  {
    before: "akn/id/act/pp/2015/55",
    after: "akn/id/act/pp/2026/27",
    chain: ["akn/id/act/pp/2013/99", "akn/id/act/pp/2015/55", "akn/id/act/pp/2026/27"],
  },
  {
    before: "akn/id/act/pp/2013/99",
    after: "akn/id/act/pp/2026/27",
    chain: ["akn/id/act/pp/2013/99", "akn/id/act/pp/2015/55", "akn/id/act/pp/2026/27"],
  },
];

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    force: { type: "boolean" },
    "no-ocr": { type: "boolean" },
    "no-diff": { type: "boolean" },
  },
});

const { getRegulation, regulationPath } = await import("../src/lib/pasal-id.ts");
const { extractOfficialDocument, parserVersion } = await import("../src/lib/official-document/extract.ts");
const { missingCatalogPdfs } = await import("../src/lib/official-document/types.ts");
const { getDb } = await import("../src/db/index.ts");
const { sql } = await import("drizzle-orm");
const {
  readCachedDiff,
  readCachedDocument,
  writeCachedDiff,
  writeCachedDocument,
} = await import("../src/lib/official-document/cache.ts");
const { discoverVersionPair, formatVersionShortCode, parseFrbrParts } = await import(
  "../src/lib/official-document/version-pairing.ts"
);
const { diffOfficialDocumentChain, diffOfficialDocuments } = await import(
  "../src/lib/official-document/version-diff.ts"
);
const { fitDiffPayloadWithinBudget } = await import(
  "../src/lib/official-document/diff-route-helpers.ts"
);

const targets = positionals.length ? positionals : DEFAULT_PREWARM_FRBRS;
const db = getDb();
if (!db) throw new Error("DATABASE_URL is required to prewarm the shared cache.");
const ocrModule = values["no-ocr"] ? undefined : await import("./official-document-ocr.mjs");
let worker;
const readyDocs = new Map();
const readyWorks = new Map();

try {
  for (const input of targets) {
    const frbr = regulationPath(input)?.toLowerCase();
    if (!frbr) {
      console.error("Skip invalid FRBR:", input);
      process.exitCode = 1;
      continue;
    }

    const start = performance.now();
    let docResult = values.force ? undefined : await readCachedDocument(frbr);
    const meta = !docResult || !values["no-diff"] ? await getRegulation(frbr) : null;
    if (meta?.state === "ready") readyWorks.set(frbr, meta);
    let docAction = "cached";
    if (!docResult) {
      if (meta?.state !== "ready") {
        console.error(JSON.stringify({ frbr, step: "metadata", status: meta?.state, reason: meta?.reason }));
        process.exitCode = 1;
        continue;
      }
      docAction = "extracted";
      const candidates = meta.sourceCandidates.length
        ? meta.sourceCandidates
        : meta.sourceUrl
          ? [meta.sourceUrl]
          : [];
      const ocr = ocrModule && {
        canvasFactory: new ocrModule.CanvasFactory(),
        async recognize(page, number, attachment) {
          if (!worker) worker = await ocrModule.createPageOcr();
          return worker.recognize(page, number, attachment);
        },
      };
      const failures = [];
      for (const candidateUrl of candidates) {
        const res = await extractOfficialDocument(frbr, candidateUrl, ocr);
        if (res.state === "ready") {
          if (!missingCatalogPdfs(res.document).length) {
            docResult = res;
            break;
          }
          docResult ??= res;
          continue;
        }
        failures.push({ reason: res.reason, source: res.sourceUrl, detail: res.detail });
      }
      if (!docResult) {
        console.error(JSON.stringify({ frbr, step: "extract", status: "failed", reason: failures.length ? "extraction-failed" : "no-source", failures }));
        process.exitCode = 1;
        continue;
      }
    }

    const failedParts = missingCatalogPdfs(docResult.document);
    if (failedParts.length) {
      console.error(JSON.stringify({ frbr, step: "extract", status: "partial", pages: docResult.document.pageCount, failedParts }));
      process.exitCode = 1;
      continue;
    }

    const version = docResult.document.extraction.parserVersion;
    if (docAction === "extracted" || version === parserVersion) await writeCachedDocument(docResult, true);
    let pinned;
    try {
      const data = await db.execute(sql`
        update official_documents set pinned = true
        where frbr = ${frbr} and parser_version = ${version}
        returning page_count
      `);
      [pinned] = "rows" in data ? data.rows : data;
    } catch (error) {
      console.error(JSON.stringify({ frbr, step: "neon", status: "failed", reason: error.cause?.code ?? error.name }));
      process.exitCode = 1;
      continue;
    }
    if (!pinned) {
      console.error(JSON.stringify({ frbr, step: "neon", status: "failed", reason: "cache-row-missing", pages: docResult.document.pageCount }));
      process.exitCode = 1;
      continue;
    }
    readyDocs.set(frbr, docResult.document);
    if (!values["no-diff"] && meta?.state === "ready") {
      await discoverVersionPair(frbr, meta.work).catch(() => undefined);
    }

    const elapsedMs = Math.round(performance.now() - start);
    console.log(
      JSON.stringify({
        frbr,
        docAction,
        pages: pinned.page_count,
        parserVersion: version,
        elapsedMs,
      }),
    );
  }

  if (!values["no-diff"]) {
    for (const pair of DEFAULT_DIFF_PAIRS) {
      const existing = values.force ? undefined : await readCachedDiff(pair.before, pair.after);
      if (existing) {
        console.log(JSON.stringify({ diff: `${pair.before} -> ${pair.after}`, action: "cached" }));
        continue;
      }

      const beforeDoc = readyDocs.get(pair.before);
      const afterDoc = readyDocs.get(pair.after);
      if (!beforeDoc || !afterDoc) continue;

      const chainDocs = pair.chain.map((f) => readyDocs.get(f)).filter(Boolean);
      const bIdx = pair.chain.indexOf(pair.before);
      const aIdx = pair.chain.indexOf(pair.after);
      const useChain = chainDocs.length === pair.chain.length && pair.chain.length > 2 && bIdx !== -1 && aIdx !== -1;

      const diff = useChain
        ? diffOfficialDocumentChain({
            beforeFrbr: pair.before,
            afterFrbr: pair.after,
            beforeChainDocs: pair.chain.slice(0, bIdx + 1).map((f) => readyDocs.get(f)),
            afterChainDocs: pair.chain.slice(0, aIdx + 1).map((f) => readyDocs.get(f)),
            comparisonStrategy: "amendment",
          })
        : diffOfficialDocuments(beforeDoc, afterDoc, { comparisonStrategy: "auto" });

      const buildSummary = (frbr, doc) => {
        const reg = readyWorks.get(frbr);
        const parts = parseFrbrParts(frbr);
        const type = (reg?.work.type ?? parts.type).toLowerCase();
        const number = reg?.work.number ?? parts.number;
        const year = reg?.work.year ?? parts.year;
        return {
          frbr,
          title: reg?.work.title ?? frbr,
          shortCode: formatVersionShortCode(type, number, year, frbr),
          type,
          type_name: reg?.work.type_name ?? null,
          number,
          year,
          status: reg?.work.status ?? null,
          sourceUrl: reg?.sourceUrl ?? doc.sources[0]?.url ?? null,
          pageCount: doc.pageCount,
          extractionMethod: doc.extraction.method,
        };
      };

      const payload = fitDiffPayloadWithinBudget(
        (units, { truncated, truncationNotice }) => ({
          state: "ready",
          mode: "auto",
          pairingReason: "Pre-warmed official diff cache.",
          chainStatus: "complete",
          chainWarning: null,
          chainFrbrs: pair.chain,
          candidates: [],
          beforeFrbr: pair.before,
          afterFrbr: pair.after,
          beforeWork: buildSummary(pair.before, beforeDoc),
          afterWork: buildSummary(pair.after, afterDoc),
          comparisonMode: diff.comparisonMode,
          summary: diff.summary,
          units,
          ...(truncated
            ? {
                truncated: true,
                totalUnitsCount: diff.units.length,
                truncationNotice,
              }
            : {}),
        }),
        diff.units,
        3_500_000,
      );

      await writeCachedDiff(pair.before, pair.after, payload);
      console.log(
        JSON.stringify({
          diff: `${pair.before} -> ${pair.after}`,
          action: "written",
          units: payload.units.length,
        }),
      );
    }
  }
} finally {
  await worker?.terminate();
}
