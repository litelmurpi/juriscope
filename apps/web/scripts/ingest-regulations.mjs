import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire, registerHooks } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const fromWeb = createRequire(new URL("../package.json", import.meta.url));
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return next(pathToFileURL(fromWeb.resolve("next/dist/compiled/server-only/empty")).href, context);
    if (specifier.startsWith(".") && !/\.[mc]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith(".ts")) {
      const ts = new URL(specifier + ".ts", context.parentURL);
      if (existsSync(fileURLToPath(ts))) return next(ts.href, context);
      const index = new URL(specifier + "/index.ts", context.parentURL);
      if (existsSync(fileURLToPath(index))) return next(index.href, context);
    }
    return next(specifier, context);
  },
});

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  "dry-run": { type: "boolean" }, local: { type: "boolean" }, pin: { type: "boolean" },
  "no-ocr": { type: "boolean" }, output: { type: "string" },
} });
const { getRegulation, regulationPath } = await import("../src/lib/pasal-id.ts");
const { extractOfficialDocument } = await import("../src/lib/official-document/extract.ts");
const { writeCachedDocument, writeLocalDocument } = await import("../src/lib/official-document/cache.ts");
const { missingCatalogPdfs } = await import("../src/lib/official-document/types.ts");

if (!positionals.length) {
  console.error("Usage: pnpm --filter web ingest:regulations [--local] [--pin] [--dry-run] [--no-ocr] [--output directory] <frbr...>");
  process.exitCode = 1;
}

if (values.output) await mkdir(values.output, { recursive: true });
let worker;
const ocrModule = values["no-ocr"] ? undefined : await import("./official-document-ocr.mjs");
try {
  for (const input of positionals) {
    const start = performance.now();
    const frbr = regulationPath(input)?.toLowerCase();
    if (!frbr) {
      console.error("FRBR tidak valid:", input);
      process.exitCode = 1;
      continue;
    }
    const metadata = await getRegulation(frbr);
    const ocr = ocrModule && {
      canvasFactory: new ocrModule.CanvasFactory(),
      async recognize(page, number, attachment) {
        if (!worker) worker = await ocrModule.createPageOcr();
        return worker.recognize(page, number, attachment);
      },
    };
    const result = metadata.state === "ready" && metadata.sourceUrl
      ? await extractOfficialDocument(frbr, metadata.sourceUrl, ocr)
      : { state: "failed", reason: metadata.reason ?? "no-source", sourceUrl: null };
    const filename = frbr.split("/").slice(-3).join("-") + ".json";
    if (values.output) await writeFile(resolve(values.output, filename), JSON.stringify(result));
    const elapsedMs = Math.round(performance.now() - start);
    if (result.state === "failed") {
      console.log(JSON.stringify({ frbr, elapsedMs, ...result }));
      process.exitCode = 1;
      continue;
    }
    const failedParts = missingCatalogPdfs(result.document);
    if (failedParts.length) {
      console.log(JSON.stringify({ frbr, status: "partial", pages: result.document.pageCount, failedParts, elapsedMs }));
      process.exitCode = 1;
      continue;
    }
    const counts = {};
    for (const { kind } of result.outline) counts[kind] = (counts[kind] ?? 0) + 1;
    let cache = "dry-run";
    if (!values["dry-run"]) {
      if (values.local) {
        await writeLocalDocument(result);
        cache = "local";
      } else {
        try {
          if (!(await writeCachedDocument(result, values.pin))) throw new Error("DATABASE_URL tidak tersedia");
          cache = "neon";
        } catch (error) {
          await writeLocalDocument(result);
          cache = "local";
          console.error(frbr, "Neon gagal menyimpan. Cache dev ditulis lokal.", error.cause?.code ?? error.message);
        }
      }
    }
    console.log(JSON.stringify({ frbr, elapsedMs, cache, pages: result.document.pageCount,
      sources: result.document.sources, counts, ...result.document.extraction }));
  }
} finally { await worker?.terminate(); }
