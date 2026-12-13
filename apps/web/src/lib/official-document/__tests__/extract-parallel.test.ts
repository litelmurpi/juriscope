import { describe, expect, it } from "vitest";
import { buildPageLayout, extractPageRawData, readLayout } from "../layout";

function makeMockPdfPage(options: {
  width?: number;
  height?: number;
  items: Array<{ str: string; x: number; y: number; width?: number; height?: number; bold?: boolean }>;
}) {
  const width = options.width ?? 600;
  const height = options.height ?? 800;
  return {
    getViewport: () => ({
      width,
      height,
      convertToViewportPoint: (tx: number, ty: number) => [tx, height - ty] as [number, number],
    }),
    getTextContent: async () => ({
      items: options.items.map((item) => ({
        str: item.str,
        transform: [10, 0, 0, 10, item.x, height - item.y],
        width: item.width ?? item.str.length * 5,
        height: item.height ?? 10,
        fontName: item.bold ? "F1-Bold" : "F0-Regular",
      })),
      styles: {
        "F1-Bold": { fontFamily: "Times-Bold" },
        "F0-Regular": { fontFamily: "Times-Roman" },
      },
    }),
    getOperatorList: async () => ({ fnArray: [1] }),
  } as unknown as Parameters<typeof readLayout>[0];
}

describe("parallel raw extraction + sequential buildPageLayout equivalence", () => {
  it("produces identical layout output and inAttachment state transitions as sequential readLayout", async () => {
    const pages = [
      makeMockPdfPage({
        items: [
          { str: "Pasal 1", x: 260, y: 200, bold: true },
          { str: "Ketentuan umum berlaku.", x: 72, y: 240 },
        ],
      }),
      makeMockPdfPage({
        items: [
          { str: "LAMPIRAN I", x: 260, y: 120, bold: true },
          { str: "Kolom A", x: 72, y: 200 },
          { str: "Kolom B", x: 300, y: 200 },
        ],
      }),
      makeMockPdfPage({
        items: [
          { str: "PENJELASAN", x: 260, y: 120, bold: true },
          { str: "Penjelasan umum peraturan.", x: 72, y: 220 },
        ],
      }),
    ];

    // Sequential reference run
    let seqAttachment = false;
    const sequentialResults = [];
    for (let i = 0; i < pages.length; i++) {
      const res = await readLayout(pages[i]!, i + 1, seqAttachment);
      seqAttachment = res.inAttachment;
      sequentialResults.push({
        lines: res.lines,
        sourceCharacters: res.sourceCharacters,
        inAttachment: res.inAttachment,
        uncertainTable: res.uncertainTable,
        rotated: res.rotated,
      });
    }

    // Parallel raw extraction + sequential buildPageLayout
    const rawBatch = await Promise.all(pages.map((p) => extractPageRawData(p)));
    let parAttachment = false;
    const parallelResults = rawBatch.map((raw, idx) => {
      const res = buildPageLayout(raw, idx + 1, parAttachment);
      parAttachment = res.inAttachment;
      return {
        lines: res.lines,
        sourceCharacters: res.sourceCharacters,
        inAttachment: res.inAttachment,
        uncertainTable: res.uncertainTable,
        rotated: res.rotated,
      };
    });

    expect(parallelResults).toEqual(sequentialResults);
    expect(parallelResults[1]?.inAttachment).toBe(true);
    expect(parallelResults[1]?.lines[1]?.cells).toEqual(["Kolom A", "Kolom B"]);
    expect(parallelResults[2]?.inAttachment).toBe(false);
  });
});
