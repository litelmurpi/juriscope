import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdtemp, open, readFile, rm } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { Agent } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createOfficialParser, findQuotedArticleInstruction, markOfficialFurniture } from "@juriscope/legal-engine";
import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
import { resolveVerifiedOrdinals } from "./corrections";
import {
  buildPageLayout,
  characterCount,
  extractPageRawData,
  garbledTextLayerLines,
  isOfficialPdfArtifact,
  textLayerCoverage,
} from "./layout";
import { openOfficial, pdfLinks, SourceFailure, validateSource } from "./source";
import { MISSING_CATALOG_PDF_PREFIX, type OfficialDocument, type OfficialDocumentResult, type OfficialLine, type OfficialNode } from "./types";

export const parserVersion = "official-layout-7";
export const MAX_ON_DEMAND_PAGES = 2500;
const IN_MEMORY_PDF_LIMIT = 25 * 1024 * 1024;
const PUBLIC_PDF_LIMIT = 60 * 1024 * 1024;
const PAGE_EXTRACT_BATCH_SIZE = 8;
const MULTI_PDF_DOWNLOAD_CONCURRENCY = 3;
const ON_DEMAND_CATALOG_DOWNLOAD_MS = 60_000;
const ON_DEMAND_EXTRA_DOWNLOAD_MS = 10_000;
type Pdf = Awaited<ReturnType<typeof getDocumentProxy>>;
type Page = Awaited<ReturnType<Pdf["getPage"]>>;
type Role = OfficialDocument["sources"][number]["role"];
export type OfficialOcr = {
  recognize: (page: Page, pageNumber: number, attachment: boolean) =>
    Promise<{ lines: OfficialLine[]; edges: Map<OfficialLine, "top" | "bottom">; confidence: number }>;
  canvasFactory: NonNullable<Parameters<typeof getDocumentProxy>[1]>["canvasFactory"];
};

function hasPdfHeader(buffer: Uint8Array) {
  return Buffer.from(buffer.subarray(0, 1024)).includes("%PDF-");
}

// Glyph confusions that do not occur in correctly typeset Indonesian legal text: a 0/1 inside a word
// ("Da1am", "Pasa1"), a word starting with "ln" ("lndonesia"), "€" glued to letters, damaged running headers.
const OCR_GLYPH_RE = /\p{L}[01]\p{Ll}|\bln\p{Ll}{2,}|\p{L}€|€\p{L}|\b(?:FRESIDEN|PRESTDEN|PRESlDEN|REPUEL\S*|REFUEL\S*)/gu;
const LOW_TEXT_QUALITY_GLYPHS = 10;

export function findOcrGlyphs(nodes: OfficialNode[]) {
  const found: string[] = [];
  walk(nodes, (node) => {
    for (const line of node.lines) {
      if (line.furniture || line.cells) continue;
      found.push(...(line.text.match(OCR_GLYPH_RE) ?? []));
    }
  });
  return found;
}

function walk(nodes: OfficialNode[], visitor: (node: OfficialNode) => void) {
  for (const node of nodes) {
    visitor(node);
    walk(node.children, visitor);
  }
}

function normalizeAyatMarkers(node: OfficialNode) {
  if (node.kind !== "article") return;
  const markers = node.lines.flatMap((line) => {
    if (line.furniture || line.cells) return [];
    const marker = /^\s*(\((?:\d{1,2}\)|[lIsS]\)|[2-9][1lI]))(?=\s+\S)/.exec(line.text)?.[1];
    if (!marker) return [];
    const number = Number(marker.slice(1, -1).replace(/^[lI]$/, "1").replace(/^[sS]$/, "5"));
    return [{ line, marker, number, clean: /^\(\d+\)$/.test(marker) }];
  });
  for (const [index, { line, marker, number, clean }] of markers.entries()) {
    const previous = markers[index - 1];
    const next = markers[index + 1];
    const startsArticle = index === 0 && number === 1 &&
      node.lines.slice(1, node.lines.indexOf(line)).every((row) => row.furniture);
    if (!clean && (startsArticle || (previous?.clean && previous.number + 1 === number)) &&
        next?.clean && next.number === number + 1) {
      line.text = line.text.replace(marker, "(" + number + ")");
    }
  }
}

export async function extractOfficialDocument(frbr: string, sourceUrl: string, ocr?: OfficialOcr, onDemand?: AbortSignal): Promise<OfficialDocumentResult> {
  // BPK catalog 175832 records the same regulation as the failing JDIHN catalog entry.
  const lampungMirror = frbr === "akn/id/act/perda/prov-lampung/2021/5" &&
    sourceUrl === "https://jdihn.go.id/pencarian/detail/1305497";
  if (lampungMirror) {
    sourceUrl = "https://peraturan.bpk.go.id/Download/278759/Peraturan%20Daerah%20%28PERDA%29%20Provinsi%20Lampung%20No%205%20Tahun%202021.pdf";
  }
  const directory = await mkdtemp(join(tmpdir(), "juriscope-official-"));
  const keepAliveAgent = new Agent({ keepAlive: true, maxSockets: 4 });
  let fileSequence = 0;
  let source = sourceUrl;
  let extraDownloadTimer: ReturnType<typeof setTimeout> | undefined;
  const stage: { step: "download" | "parse" } = { step: "download" };
  try {
    const parser = createOfficialParser<OfficialLine>();
    const sources: OfficialDocument["sources"] = [];
    const issues: string[] = [];
    const scanned: number[] = [];
    const garbled: number[] = [];
    const lowConfidence: string[] = [];
    const ocrConfidence: number[] = [];
    const empty: number[] = [];
    const rotated: number[] = [];
    let tableLayoutEstimated = false;
    let pageCount = 0;
    let sourceCharacters = 0;
    let pagesRead = 0;
    let pagesWithText = 0;

    type DownloadedSource = {
      pdf: boolean;
      bytes: number;
      digest: string;
      buffer?: Buffer;
      filepath?: string;
    };

    async function download(response: IncomingMessage, signal: AbortSignal): Promise<DownloadedSource> {
      const exceeded = () => new SourceFailure("needs-ingestion", source, "Unduhan melebihi batas publik 60 MiB dan perlu ingestion.");
      if (onDemand && Number(response.headers["content-length"]) > PUBLIC_PDF_LIMIT) {
        response.destroy();
        throw exceeded();
      }

      const chunks: Buffer[] = [];
      const hash = createHash("sha256");
      let bytes = 0;
      let diskPath: string | undefined;
      let diskStream: ReturnType<typeof createWriteStream> | undefined;

      const writeChunk = (stream: ReturnType<typeof createWriteStream>, chunk: Buffer) =>
        new Promise<void>((resolve, reject) => {
          stream.write(chunk, (err) => (err ? reject(err) : resolve()));
        });

      const onAbort = () => {
        response.destroy(signal.reason instanceof Error ? signal.reason : new Error("AbortError"));
      };
      signal.addEventListener("abort", onAbort, { once: true });

      try {
        signal.throwIfAborted();
        for await (const rawChunk of response) {
          signal.throwIfAborted();
          const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
          bytes += chunk.length;
          hash.update(chunk);
          if (onDemand && bytes > PUBLIC_PDF_LIMIT) {
            throw exceeded();
          }

          if (!diskStream && bytes <= IN_MEMORY_PDF_LIMIT) {
            chunks.push(chunk);
          } else {
            if (!diskStream) {
              diskPath = join(directory, `source-${++fileSequence}`);
              diskStream = createWriteStream(diskPath);
              for (const prev of chunks) {
                await writeChunk(diskStream, prev);
              }
              chunks.length = 0;
            }
            await writeChunk(diskStream, chunk);
          }
        }
        signal.throwIfAborted();
        if (diskStream) {
          await new Promise<void>((resolve, reject) => {
            diskStream!.end((err?: Error | null) => (err ? reject(err) : resolve()));
          });
          const file = await open(diskPath!);
          try {
            const prefix = Buffer.alloc(1024);
            await file.read(prefix);
            signal.throwIfAborted();
            return { pdf: hasPdfHeader(prefix), bytes, digest: hash.digest("hex"), filepath: diskPath };
          } finally {
            await file.close();
          }
        }
        const buffer = Buffer.concat(chunks, bytes);
        return {
          pdf: hasPdfHeader(buffer.subarray(0, 1024)),
          bytes,
          digest: hash.digest("hex"),
          buffer,
        };
      } catch (err) {
        response.destroy();
        diskStream?.destroy();
        signal.throwIfAborted();
        throw err;
      } finally {
        signal.removeEventListener("abort", onAbort);
      }
    }

    async function parse(url: URL, role: Role, downloaded: DownloadedSource) {
      source = url.href;
      stage.step = "parse";
      onDemand?.throwIfAborted();
      const { getDocument, PDFDataRangeTransport } = await getResolvedPDFJS();
      let file: Awaited<ReturnType<typeof open>> | undefined;
      let rangeFailed: unknown;
      let task: ReturnType<typeof getDocument>;

      if (downloaded.buffer) {
        task = getDocument({
          data: new Uint8Array(downloaded.buffer),
          disableAutoFetch: true,
          disableStream: true,
          disableFontFace: true,
          isEvalSupported: false,
          verbosity: 0,
          ...(ocr ? { canvasFactory: ocr.canvasFactory } : {}),
        });
      } else {
        file = await open(downloaded.filepath!);
        const openedFile = file;
        class LocalRange extends PDFDataRangeTransport {
          private active = true;

          requestDataRange(begin: number, end: number) {
            const chunk = new Uint8Array(end - begin);
            void openedFile.read(chunk, 0, chunk.length, begin).then(({ bytesRead }) => {
              if (!this.active) return;
              if (bytesRead !== chunk.length) throw new Error("Berkas PDF lokal tidak lengkap.");
              this.onDataRange(begin, chunk);
            }).catch((error: unknown) => {
              if (!this.active) return;
              rangeFailed = error;
              void close().catch(() => undefined);
            });
          }

          abort() { this.active = false; }
        }
        task = getDocument({
          range: new LocalRange((await openedFile.stat()).size, null),
          disableAutoFetch: true,
          disableStream: true,
          disableFontFace: true,
          isEvalSupported: false,
          verbosity: 0,
          ...(ocr ? { canvasFactory: ocr.canvasFactory } : {}),
        });
      }

      let closing: Promise<void> | undefined;
      const close = () => closing ??= task.destroy();
      const cancel = () => { void close().catch(() => undefined); };
      onDemand?.addEventListener("abort", cancel, { once: true });
      if (onDemand?.aborted) cancel();
      let attachment = role === "attachment";
      const sourceLines: OfficialLine[] = [];
      const edges = new Map<OfficialLine, "top" | "bottom">();
      try {
        const pdf = await task.promise;
        if (onDemand && pageCount + pdf.numPages > MAX_ON_DEMAND_PAGES) {
          throw new SourceFailure("needs-ingestion", source, "Dokumen melebihi batas publik 2.500 halaman dan perlu ingestion.");
        }

        for (let batchStart = 1; batchStart <= pdf.numPages; batchStart += PAGE_EXTRACT_BATCH_SIZE) {
          const batchIndices: number[] = [];
          const batchEnd = Math.min(batchStart + PAGE_EXTRACT_BATCH_SIZE - 1, pdf.numPages);
          for (let index = batchStart; index <= batchEnd; index++) {
            batchIndices.push(index);
          }

          const rawBatch = await Promise.all(
            batchIndices.map(async (index) => {
              onDemand?.throwIfAborted();
              const page = await pdf.getPage(index);
              try {
                const raw = await extractPageRawData(page);
                if (!ocr || (!raw.sourceCharacters && !raw.hasOperators)) {
                  page.cleanup();
                  return { index, raw, page: null as Page | null };
                }
                return { index, raw, page };
              } catch (err) {
                page.cleanup();
                throw err;
              }
            }),
          );

          try {
            for (const entry of rawBatch) {
              const number = pageCount + entry.index;
              const result = buildPageLayout(entry.raw, number, attachment);
              if (result.rotated) rotated.push(number);
              attachment = result.inAttachment;
              tableLayoutEstimated ||= result.uncertainTable;
              sourceCharacters += result.sourceCharacters;
              let lines = result.lines;
              let pageEdges = result.edges;
              const badLines = garbledTextLayerLines(lines);
              if (badLines.length) {
                garbled.push(number);
                const rejected = new Set(badLines);
                lines = lines.filter((line) => !rejected.has(line));
                badLines.forEach((line) => pageEdges.delete(line));
              }
              if (ocr && entry.page && (badLines.length || !result.sourceCharacters)) {
                const recognized = await ocr.recognize(entry.page, number, attachment);
                if (recognized.lines.length) {
                  lines = recognized.lines;
                  pageEdges = recognized.edges;
                  sourceCharacters -= result.sourceCharacters;
                  scanned.push(number);
                }
                ocrConfidence.push(recognized.confidence);
                if (recognized.confidence < 80) lowConfidence.push(`${number} (${recognized.confidence.toFixed(1)}%)`);
              }
              if (lines.length) {
                pagesWithText++;
              } else if (!ocr && result.hasOperators) {
                scanned.push(number);
              } else if (!badLines.length) {
                empty.push(number);
              }
              sourceLines.push(...lines);
              pageEdges.forEach((edge, line) => edges.set(line, edge));
              pagesRead++;
            }
          } finally {
            for (const entry of rawBatch) {
              if (entry.page) entry.page.cleanup();
            }
          }
        }

        const legalLines = sourceLines.filter((line) => {
          if (!isOfficialPdfArtifact(line.text)) return true;
          if (!scanned.includes(line.page)) sourceCharacters -= characterCount(line.text);
          return false;
        });
        markOfficialFurniture(legalLines, edges);
        const verifiedOrdinals = resolveVerifiedOrdinals(frbr, url.href, legalLines);
        parser.push(legalLines, role, true, verifiedOrdinals);
        sources.push({ url: url.href, role, pages: pdf.numPages });
        pageCount += pdf.numPages;
      } catch (error) {
        throw rangeFailed ?? error;
      } finally {
        onDemand?.removeEventListener("abort", cancel);
        try { await close(); }
        finally { if (file) await file.close(); }
      }
    }

    const sourceSignal = onDemand ?? AbortSignal.timeout(60_000);
    const initial = await openOfficial(validateSource(sourceUrl), sourceSignal, keepAliveAgent);
    source = initial.url.href;
    const first = await download(initial.response, sourceSignal);
    if (first.pdf) await parse(initial.url, "combined", first);
    else {
      if (/\.pdf$/i.test(initial.url.pathname) || !/html/i.test(initial.response.headers["content-type"] ?? "")) {
        throw new SourceFailure("not-pdf", source, "Respons sumber tidak berisi PDF.");
      }
      if (first.bytes > 8_000_000) throw new SourceFailure("not-pdf", source, "Halaman katalog terlalu besar untuk diperiksa.");
      const html = first.buffer
        ? first.buffer.toString("utf8")
        : await readFile(first.filepath!, "utf8");
      const candidates = pdfLinks(html, initial.url, frbr);
      if (!candidates.length) throw new SourceFailure("not-pdf", source, "Tidak ada tautan PDF resmi di halaman katalog.");
      if (onDemand && candidates.length > 8) {
        throw new SourceFailure("needs-ingestion", source, "Katalog memiliki lebih dari 8 PDF dan perlu ingestion.");
      }

      const downloadedParts: Array<{ url: URL; role: Role; downloaded: DownloadedSource }> = [];
      const failedParts: Array<{ url: URL; role: Role; error: unknown }> = [];
      const isMain = ({ role }: { role: Role }) => role === "body" || role === "combined";
      // A body PDF can include "lampiran" in its filename.
      const isOptional = (candidate: (typeof candidates)[number]) => !isMain(candidate) &&
        /^(?:lampiran|lmp|lamp|penjelasan|pjl)(?=[\W_\d]|$)/i.test(candidate.filename.trim());
      const extraDownloads = new AbortController();
      const catalogSignal = onDemand && candidates.length > 1
        ? AbortSignal.any([onDemand, AbortSignal.timeout(ON_DEMAND_CATALOG_DOWNLOAD_MS)])
        : onDemand;
      const optionalSignal = catalogSignal && candidates.some(isOptional)
        ? AbortSignal.any([catalogSignal, extraDownloads.signal])
        : undefined;
      for (let i = 0; i < candidates.length; i += MULTI_PDF_DOWNLOAD_CONCURRENCY) {
        const batch = candidates.slice(i, i + MULTI_PDF_DOWNLOAD_CONCURRENCY);
        const results = await Promise.allSettled(
          batch.map(async (candidate) => {
            const signal = (isOptional(candidate) ? optionalSignal : catalogSignal) ?? AbortSignal.timeout(90_000);
            const part = await openOfficial(candidate.url, signal, keepAliveAgent);
            const downloaded = await download(part.response, signal);
            if (!downloaded.pdf) {
              throw new SourceFailure("not-pdf", part.url.href, "Tautan berkas tidak mengembalikan PDF.");
            }
            if (optionalSignal && isMain(candidate) && !extraDownloadTimer) {
              extraDownloadTimer = setTimeout(
                () => extraDownloads.abort(new DOMException("Waktu unduh berkas tambahan habis.", "TimeoutError")),
                ON_DEMAND_EXTRA_DOWNLOAD_MS,
              ).unref();
            }
            return { url: part.url, role: candidate.role, downloaded };
          }),
        );
        onDemand?.throwIfAborted();
        for (const [index, result] of results.entries()) {
          if (result.status === "fulfilled") downloadedParts.push(result.value);
          else failedParts.push({ ...batch[index]!, error: result.reason });
        }
      }

      const missingMain = failedParts.find(isMain);
      if (missingMain && !downloadedParts.some(isMain)) {
        source = missingMain.url.href;
        throw missingMain.error;
      }
      if (!downloadedParts.length) {
        source = candidates[0]!.url.href;
        throw failedParts[0]!.error;
      }
      for (const { url } of failedParts) {
        issues.push(MISSING_CATALOG_PDF_PREFIX + url.href);
      }

      const parsedDigests = new Set<string>();
      for (const part of downloadedParts) {
        if (parsedDigests.has(part.downloaded.digest)) continue;
        await parse(part.url, part.role, part.downloaded);
        parsedDigests.add(part.downloaded.digest);
      }
    }

    if (!ocr && scanned.length && pagesWithText * 2 <= pageCount) {
      throw new SourceFailure("scanned-needs-ocr", source, `Diperiksa ${pagesRead}/${pageCount} halaman. Tanpa text layer: ${scanned.join(", ")}.`);
    }
    if (!pagesWithText) {
      throw new SourceFailure("scanned-needs-ocr", source, "PDF tidak memiliki lapisan teks yang dapat dibaca.");
    }

    const nodes: OfficialNode[] = parser.finish();
    if (!ocrConfidence.length) walk(nodes, normalizeAyatMarkers);
    issues.push(...parser.issues);
    if (lampungMirror) issues.push("Sumber resmi alternatif JDIH BPK digunakan untuk Perda Lampung 5/2021 karena katalog JDIHN tidak stabil.");
    if (!nodes.length) throw new SourceFailure("parse-error", source, "Tidak ada teks yang bisa ditampilkan.");
    let retained = 0;
    const scannedPages = new Set(scanned);
    let lastArticle: { number: number; scope: string } | undefined;
    let sinceLastArticle: OfficialLine[] = [];
    const gaps: string[] = [];
    walk(nodes, (node) => {
      for (const line of node.lines) if (!scannedPages.has(line.page)) retained += characterCount(line.text);
      const number = node.kind === "article" && !/(?:-angka-|(?:^|-)pasal-[a-z0-9]+-pasal-)/i.test(node.id) &&
        /^Pasal\s+(\d+)$/i.exec(node.label ?? "");
      if (number) {
        const current = { number: Number(number[1]), scope: node.id.split(/pasal-\d/).slice(0, -1).join("pasal-") };
        if (lastArticle?.scope === current.scope && current.number > lastArticle.number + 1 &&
            !findQuotedArticleInstruction(sinceLastArticle, current.number)) {
          gaps.push(`${lastArticle.number}→${current.number} (hlm. ${node.pageStart})`);
        }
        lastArticle = current;
        sinceLastArticle = [];
      }
      for (const line of node.lines) sinceLastArticle.push(line);
    });
    // Coverage can only be measured against a text layer; OCR pages count as unverified instead of complete.
    const textLayerPages = pageCount - scannedPages.size;
    const coverage = textLayerCoverage(retained, sourceCharacters) * (pageCount ? textLayerPages / pageCount : 0);
    if (scannedPages.size) {
      issues.push(ocr
        ? `Kelengkapan hanya dapat diukur pada ${textLayerPages}/${pageCount} halaman yang memiliki text layer; halaman hasil OCR tidak terukur otomatis.`
        : `Halaman pindaian tanpa lapisan teks dilewati: ${scanned.join(", ")}. Buka PDF resmi untuk membaca halaman tersebut.`);
    }
    const ocrGlyphs = ocrConfidence.length ? [] : findOcrGlyphs(nodes);
    const lowTextQuality = ocrGlyphs.length >= LOW_TEXT_QUALITY_GLYPHS;
    if (lowTextQuality) {
      const examples = [...new Set(ocrGlyphs)].slice(0, 4).map((glyph) => `"${glyph}"`).join(", ");
      issues.push(`Text layer PDF tampaknya hasil OCR penerbit: ${ocrGlyphs.length} potongan kata dengan huruf/angka tertukar, misalnya ${examples}.`);
    }
    if (retained < sourceCharacters) issues.push(`${sourceCharacters - retained} karakter nonspasi text layer tidak masuk dalam node.`);
    if (garbled.length) issues.push(`Lapisan teks PDF rusak pada halaman ${garbled.join(", ")}. Bagian tersebut hanya ditampilkan jika dapat dibaca.`);
    if (empty.length) issues.push(`Halaman tanpa teks yang terbaca: ${empty.join(", ")}.`);
    if (rotated.length) issues.push(`Teks berotasi, urutan visual perlu diperiksa pada halaman ${rotated.join(", ")}.`);
    if (tableLayoutEstimated) issues.push("Kolom lampiran diperkirakan dari jarak horizontal antar teks.");
    if (gaps.length) issues.push(`Urutan nomor pasal perlu diperiksa (${gaps.length} lompatan): ${gaps.slice(0, 12).join(", ")}${gaps.length > 12 ? ", dan berikutnya" : ""}.`);
    if (ocrConfidence.length) {
      issues.push(`OCR ${ocrConfidence.length}/${pageCount} halaman. Confidence rata-rata per halaman ${(ocrConfidence.reduce((sum, value) => sum + value, 0) / ocrConfidence.length).toFixed(1)}%. Ambang 80%.`);
      if (lowConfidence.length) issues.push("Confidence OCR di bawah 80% pada halaman " + lowConfidence.join(", ") + ".");
      if (!sourceCharacters) issues.push("Coverage text layer bernilai 0 karena sumber tidak memiliki text layer.");
    }
    if (pagesRead !== pageCount) throw new SourceFailure("parse-error", source, `Jumlah halaman dibaca ${pagesRead}/${pageCount}.`);
    const document: OfficialDocument = {
      frbr, sources, pageCount,
      extraction: { method: ocrConfidence.length ? "ocr" : "text-layer", parserVersion, extractedAt: new Date().toISOString(), coverage, issues, ...(lowTextQuality ? { lowTextQuality } : {}) },
      nodes,
    };
    return { state: "ready", document, outline: makeOutline(nodes) };
  } catch (error) {
    if (error instanceof SourceFailure) {
      const reason = lampungMirror && error.reason === "timeout" ? "source-unreachable" : error.reason;
      return { state: "failed", reason, sourceUrl: error.url,
        detail: lampungMirror && reason === "source-unreachable"
          ? `Sumber JDIHN bermasalah dan salinan JDIH BPK tidak dapat dijangkau: ${error.message}`
          : error.message };
    }
    const timeout = onDemand?.aborted || error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
    return { state: "failed", reason: timeout ? (lampungMirror && stage.step === "download" ? "source-unreachable" : "timeout") : stage.step === "parse" ? "parse-error" : "source-unreachable",
      sourceUrl: source, detail: error instanceof Error ? error.message : undefined };
  } finally {
    clearTimeout(extraDownloadTimer);
    keepAliveAgent.destroy();
    await rm(directory, { force: true, recursive: true });
  }
}

function makeOutline(nodes: OfficialNode[], depth = 0): Extract<OfficialDocumentResult, { state: "ready" }>["outline"] {
  return nodes.flatMap(({ id, kind, label, labelSource, heading, pageStart, children }) => [
    { id, kind, label, labelSource, heading, depth, pageStart },
    ...makeOutline(children, depth + 1),
  ]);
}
