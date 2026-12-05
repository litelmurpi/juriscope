import { getDocumentProxy } from "unpdf";
import { analyzeComparison } from "@/lib/workspace/analysis";
import {
  MAX_PDF_BYTES, MAX_TEXT_LENGTH, sandboxAnalyzeRequestSchema, sandboxMultipartRequestSchema,
  type WorkspaceErrorCode,
} from "@/lib/workspace/contract";
import { workspaceError, workspaceJson } from "@/lib/workspace/http";

export const runtime = "nodejs";

type SideResult = { text: string } | { code: WorkspaceErrorCode; status: number };

function validateText(text: string | undefined): SideResult {
  if (text && text.length > MAX_TEXT_LENGTH) return { code: "text_too_long", status: 422 };
  if (!text?.trim()) return { code: "empty_input", status: 422 };
  return { text };
}

async function readSide(text: string | undefined, file?: File): Promise<SideResult> {
  if (!file) return validateText(text);
  if (file.size > MAX_PDF_BYTES) return { code: "file_too_large", status: 413 };

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
    return { code: "unsupported_format", status: 415 };
  }

  try {
    const pdf = await getDocumentProxy(bytes, { isEvalSupported: false, stopAtErrors: true });
    try {
      // shortcut: cap PDF page work in a public request, upgrade to background extraction for larger documents.
      if (pdf.numPages > 500) return { code: "unsupported_format", status: 415 };
      const pages: string[] = [];
      let length = 0;
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const { items } = await page.getTextContent();
        const pageText = items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim();
        page.cleanup();
        if (!pageText) continue;
        length += pageText.length + (pages.length ? 2 : 0);
        if (length > MAX_TEXT_LENGTH) return { code: "text_too_long", status: 422 };
        pages.push(pageText);
      }
      if (pages.length) return { text: pages.join("\n\n") };
    } finally {
      await pdf.destroy();
    }
  } catch {
    // PDF.js reports locked and unreadable PDFs here.
  }
  return { code: "scanned_or_empty_pdf", status: 422 };
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  const mime = contentType.split(";")[0].trim().toLowerCase();
  const multipart = mime === "multipart/form-data";
  if (!multipart && mime !== "application/json") return workspaceError("unsupported_format", 415);

  const sizeLimit = multipart ? 2 * MAX_PDF_BYTES + 512 * 1024 : 12 * MAX_TEXT_LENGTH + 4096;
  const oversized = multipart ? workspaceError("file_too_large", 413) : workspaceError("text_too_long", 422);
  let length = 0;
  let overLimit = Number(request.headers.get("content-length")) > sizeLimit;
  if (overLimit) return oversized;
  const stream = request.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      length += chunk.byteLength;
      if (length > sizeLimit) {
        overLimit = true;
        controller.error(new Error("Input exceeds size limit"));
      } else {
        controller.enqueue(chunk);
      }
    },
  }));
  const body = new Response(stream, { headers: { "Content-Type": contentType } });

  try {
    let parsed;
    if (multipart) {
      const entries = [...(await body.formData()).entries()];
      if (new Set(entries.map(([key]) => key)).size !== entries.length) {
        return workspaceError("invalid_request", 400);
      }
      parsed = sandboxMultipartRequestSchema.safeParse(Object.fromEntries(entries));
    } else {
      const payload: unknown = await body.json();
      parsed = sandboxAnalyzeRequestSchema.safeParse(payload);
    }
    if (!parsed.success) return workspaceError("invalid_request", 400);

    const data = parsed.data;
    const [old, next] = await Promise.all([
      readSide(data.oldText, "oldFile" in data ? data.oldFile : undefined),
      readSide(data.newText, "newFile" in data ? data.newFile : undefined),
    ]);
    if ("text" in old && "text" in next) return workspaceJson(analyzeComparison(old.text, next.text));

    if ("code" in next && (!("code" in old) || (old.code === "empty_input" && next.code !== "empty_input"))) {
      return workspaceError(next.code, next.status, { side: "new", oldText: "text" in old ? old.text : undefined });
    }
    if ("code" in old) {
      return workspaceError(old.code, old.status, { side: "old", newText: "text" in next ? next.text : undefined });
    }
  } catch {
    return overLimit ? oversized : workspaceError("invalid_request", 400);
  }
  return workspaceError("internal_error", 500);
}
