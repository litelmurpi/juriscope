import { createWriteStream } from "node:fs";
import { mkdtemp, open, readFile, rm } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createOfficialParser, findQuotedArticleInstruction, markOfficialFurniture } from "@juriscope/legal-engine";
import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
import { resolveVerifiedOrdinals } from "./corrections";
import { characterCount, readLayout, textLayerCoverage } from "./layout";
import { openOfficial, pdfLinks, SourceFailure, validateSource } from "./source";
import type { OfficialDocument, OfficialDocumentResult, OfficialLine, OfficialNode } from "./types";

export const parserVersion = "official-layout-4";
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

function walk(nodes: OfficialNode[], visitor: (node: OfficialNode) => void) {
  for (const node of nodes) {
    visitor(node);
    walk(node.children, visitor);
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
  const filepath = join(directory, "source");
  let source = sourceUrl;
  const stage: { step: "download" | "parse" } = { step: "download" };
  try {
    const parser = createOfficialParser<OfficialLine>();
    const sources: OfficialDocument["sources"] = [];
    const issues: string[] = [];
    const scanned: number[] = [];
    const lowConfidence: string[] = [];
    const ocrConfidence: number[] = [];
    const empty: number[] = [];
    const rotated: number[] = [];
    let tableLayoutEstimated = false;
    let pageCount = 0;
    let sourceCharacters = 0;
    let pagesRead = 0;

    async function download(response: IncomingMessage, signal: AbortSignal) {
      if (onDemand) {
        let bytes = 0;
        const exceeded = () => new SourceFailure("needs-ingestion", source, "Unduhan melebihi batas publik 60 MiB dan perlu ingestion.");
        if (Number(response.headers["content-length"]) > 60 * 1024 ** 2) {
          response.destroy();
          throw exceeded();
        }
        const limit = new Transform({
          transform(chunk: Buffer, _encoding, callback) {
            bytes += chunk.length;
            if (bytes > 60 * 1024 ** 2) callback(exceeded());
            else callback(null, chunk);
          },
        });
        await pipeline(response, limit, createWriteStream(filepath), { signal });
      } else {
        await pipeline(response, createWriteStream(filepath), { signal });
      }
      const file = await open(filepath);
      try {
        const prefix = Buffer.alloc(1024);
        await file.read(prefix);
        return { pdf: hasPdfHeader(prefix), bytes: (await file.stat()).size };
      } finally { await file.close(); }
    }

    async function parse(url: URL, role: Role) {
      source = url.href;
      stage.step = "parse";
      onDemand?.throwIfAborted();
      const { getDocument, PDFDataRangeTransport } = await getResolvedPDFJS();
      const file = await open(filepath);
      let rangeFailed: unknown;
      class LocalRange extends PDFDataRangeTransport {
        private active = true;

        requestDataRange(begin: number, end: number) {
          const chunk = new Uint8Array(end - begin);
          void file.read(chunk, 0, chunk.length, begin).then(({ bytesRead }) => {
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
      const task = getDocument({
        range: new LocalRange((await file.stat()).size, null),
        disableAutoFetch: true, disableStream: true, disableFontFace: true, isEvalSupported: false,
        ...(ocr ? { canvasFactory: ocr.canvasFactory } : {}),
      });
      let closing: Promise<void> | undefined;
      const close = () => closing ??= task.destroy();
      const cancel = () => { void close().catch(() => undefined); };
      onDemand?.addEventListener("abort", cancel, { once: true });
      if (onDemand?.aborted) cancel();
      let attachment = role === "attachment";
      let pagesWithText = 0;
      const noText: number[] = [];
      const sourceLines: OfficialLine[] = [];
      const edges = new Map<OfficialLine, "top" | "bottom">();
      try {
        const pdf = await task.promise;
        if (onDemand && pageCount + pdf.numPages > 2500) {
          throw new SourceFailure("needs-ingestion", source, "Dokumen melebihi batas publik 2.500 halaman dan perlu ingestion.");
        }
        for (let index = 1; index <= pdf.numPages; index++) {
          onDemand?.throwIfAborted();
          const page = await pdf.getPage(index);
          const number = pageCount + index;
          try {
            const result = await readLayout(page, number, attachment);
            if (result.rotated) rotated.push(number);
            attachment = result.inAttachment;
            tableLayoutEstimated ||= result.uncertainTable;
            sourceCharacters += result.sourceCharacters;
            let lines = result.lines;
            let pageEdges = result.edges;
            if (result.sourceCharacters) pagesWithText++;
            else {
              const operators = await page.getOperatorList();
              if (operators.fnArray.length) noText.push(number);
              else empty.push(number);
              if (ocr && operators.fnArray.length) {
                const recognized = await ocr.recognize(page, number, attachment);
                lines = recognized.lines;
                pageEdges = recognized.edges;
                ocrConfidence.push(recognized.confidence);
                if (recognized.confidence < 80) lowConfidence.push(`${number} (${recognized.confidence.toFixed(1)}%)`);
                if (!lines.length) empty.push(number);
              }
            }
            sourceLines.push(...lines);
            pageEdges.forEach((edge, line) => edges.set(line, edge));
            pagesRead++;
          } finally { page.cleanup(); }
        }
        scanned.push(...noText);
        markOfficialFurniture(sourceLines, edges);
        const verifiedOrdinals = resolveVerifiedOrdinals(frbr, url.href, sourceLines);
        parser.push(sourceLines, role, true, verifiedOrdinals);
        if (!pagesWithText && !noText.length) throw new SourceFailure("scanned-needs-ocr", source, "PDF tidak memiliki lapisan teks yang dapat dibaca.");
        sources.push({ url: url.href, role, pages: pdf.numPages });
        pageCount += pdf.numPages;
      } catch (error) {
        throw rangeFailed ?? error;
      } finally {
        onDemand?.removeEventListener("abort", cancel);
        try { await close(); }
        finally { await file.close(); }
      }
    }

    const sourceSignal = onDemand ?? AbortSignal.timeout(60_000);
    const initial = await openOfficial(validateSource(sourceUrl), sourceSignal);
    source = initial.url.href;
    const first = await download(initial.response, sourceSignal);
    if (first.pdf) await parse(initial.url, "combined");
    else {
      if (/\.pdf$/i.test(initial.url.pathname) || !/html/i.test(initial.response.headers["content-type"] ?? "")) {
        throw new SourceFailure("not-pdf", source, "Respons sumber tidak berisi PDF.");
      }
      if (first.bytes > 8_000_000) throw new SourceFailure("not-pdf", source, "Halaman katalog terlalu besar untuk diperiksa.");
      const candidates = pdfLinks(await readFile(filepath, "utf8"), initial.url, frbr);
      if (!candidates.length) throw new SourceFailure("not-pdf", source, "Tidak ada tautan PDF resmi di halaman katalog.");
      if (onDemand && candidates.length > 8) {
        throw new SourceFailure("needs-ingestion", source, "Katalog memiliki lebih dari 8 PDF dan perlu ingestion.");
      }
      for (const candidate of candidates) {
        stage.step = "download";
        source = candidate.url.href;
        const signal = onDemand ?? AbortSignal.timeout(90_000);
        const part = await openOfficial(candidate.url, signal);
        source = part.url.href;
        if (!(await download(part.response, signal)).pdf) throw new SourceFailure("not-pdf", source, "Tautan berkas tidak mengembalikan PDF.");
        await parse(part.url, candidate.role);
      }
    }

    if (scanned.length && !ocr) {
      throw new SourceFailure("scanned-needs-ocr", source, `Diperiksa ${pagesRead}/${pageCount} halaman. Tanpa text layer: ${scanned.join(", ")}.`);
    }

    const nodes: OfficialNode[] = parser.finish();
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
    const coverage = textLayerCoverage(retained, sourceCharacters);
    if (retained < sourceCharacters) issues.push(`${sourceCharacters - retained} karakter nonspasi text layer tidak masuk dalam node.`);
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
      extraction: { method: ocrConfidence.length ? "ocr" : "text-layer", parserVersion, extractedAt: new Date().toISOString(), coverage, issues },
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
  } finally { await rm(directory, { force: true, recursive: true }); }
}

function makeOutline(nodes: OfficialNode[], depth = 0): Extract<OfficialDocumentResult, { state: "ready" }>["outline"] {
  return nodes.flatMap(({ id, kind, label, labelSource, heading, pageStart, children }) => [
    { id, kind, label, labelSource, heading, depth, pageStart },
    ...makeOutline(children, depth + 1),
  ]);
}
