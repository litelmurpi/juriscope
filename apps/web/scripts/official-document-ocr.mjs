import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { createCanvas, DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas";
import { createWorker } from "tesseract.js";

globalThis.DOMMatrix ??= DOMMatrix;
globalThis.ImageData ??= ImageData;
globalThis.Path2D ??= Path2D;

export class CanvasFactory {
  create(width, height) {
    const canvas = createCanvas(width, height);
    return { canvas, context: canvas.getContext("2d") };
  }

  reset({ canvas }, width, height) {
    canvas.width = width;
    canvas.height = height;
  }

  destroy(target) {
    target.canvas.width = 0;
    target.canvas.height = 0;
    target.canvas = null;
    target.context = null;
  }
}

export async function createPageOcr() {
  const require = createRequire(import.meta.url);
  const langPath = dirname(require.resolve("@tesseract.js-data/ind/4.0.0_best_int/ind.traineddata.gz"));
  const cachePath = resolve(".cache", "tesseract");
  await mkdir(cachePath, { recursive: true });
  const worker = await createWorker("ind", 1, { langPath, cachePath });
  return {
    terminate: () => worker.terminate(),
    async recognize(page, number, attachment) {
      const viewport = page.getViewport({ scale: 2.5 });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const canvasContext = canvas.getContext("2d");
      await page.render({ canvasContext, viewport }).promise;
      const { data } = await worker.recognize(canvas.toBuffer("image/png"), {}, { blocks: true });
      const rows = (data.blocks ?? []).flatMap((block) =>
        block.paragraphs.flatMap((paragraph) => paragraph.lines)).filter((line) => line.text.trim())
        .sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);
      const margin = Math.min(...rows.filter(({ bbox }) => bbox.x1 - bbox.x0 > viewport.width / 3)
        .map(({ bbox }) => bbox.x0), viewport.width * 0.2);
      const edges = new Map();
      const lines = rows.map((row) => {
        const { x0, x1, y0, y1 } = row.bbox;
        const height = Math.max(10, y1 - y0);
        const center = Math.abs(x0 + x1 - viewport.width) < height;
        const text = row.text.replace(/[\r\n]+$/, "");
        if (/^LAMPIRAN(?:\s+[IVXLCDM]+|\s+\d+)?$/i.test(text.trim())) attachment = true;
        if (/^PENJELASAN$/i.test(text.trim())) attachment = false;
        const line = { text, indent: center ? 0 : Math.max(0, Math.round((x0 - margin) / height)),
          align: center ? "center" : x0 > viewport.width * 0.55 ? "right" : "left", page: number };
        if (y0 < viewport.height * 0.26) edges.set(line, "top");
        else if (y0 > viewport.height * 0.82) edges.set(line, "bottom");
        if (attachment) {
          const cells = [];
          let previous;
          for (const word of row.words) {
            if (!previous || word.bbox.x0 - previous.bbox.x1 > height * 1.2) cells.push(word.text);
            else cells[cells.length - 1] += " " + word.text;
            previous = word;
          }
          if (cells.length > 1) line.cells = cells;
        }
        return line;
      });
      return { lines, edges, confidence: data.confidence };
    },
  };
}
