import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { extractOfficialDocument } from "../extract";
import { buildPageLayout, extractPageRawData, readLayout } from "../layout";

const { getDocument, sourceResponses } = vi.hoisted(() => ({
  getDocument: vi.fn(),
  sourceResponses: new Map<string, { body: string; type: string; delayMs?: number } | "hang" | "tls">(),
}));
vi.mock("unpdf", () => ({ getResolvedPDFJS: async () => ({ getDocument }) }));
vi.mock("../source", async (importOriginal) => ({
  ...await importOriginal<typeof import("../source")>(),
  openOfficial: async (url: URL) => {
    const source = sourceResponses.get(url.pathname);
    if (source === "tls") throw new Error("unable to verify the first certificate");
    if (source === "hang") {
      return { url, response: Object.assign(new Readable({ read() {} }), {
        headers: { "content-type": "application/pdf" },
      }) };
    }
    const response = Readable.from((async function* () {
      if (source?.delayMs) await new Promise((resolve) => setTimeout(resolve, source.delayMs));
      yield Buffer.from(source?.body ?? "%PDF-1.7");
    })());
    return { url, response: Object.assign(response,
      { headers: source ? { "content-type": source.type } : {} }) };
  },
}));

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
    cleanup: () => undefined,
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

describe("official PDF extraction without OCR", () => {
  const garbled = "0 ! 2 23 4 $' ) ) ! 3 ) $";
  const source = "https://peraturan.go.id/files/example.pdf";
  const frbr = "akn/id/act/uu/2024/1";
  const setPages = (pages: string[][]) => {
    getDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: pages.length,
        getPage: async (number: number) => makeMockPdfPage({
          items: pages[number - 1].map((str, index) => ({ str, x: 72, y: 180 + 30 * index })),
        }),
      }),
      destroy: async () => undefined,
    });
  };
  const readPages = (pages: string[][]) => {
    setPages(pages);
    return extractOfficialDocument(frbr, source, undefined, new AbortController().signal);
  };

  it("omits a fully corrupt page and preserves readable pages and decoration", async () => {
    const result = await readPages([["Pasal 1", "Ketentuan pertama.", "______________"], [garbled], ["Pasal 2", "Ketentuan kedua."]]);
    expect(result.state).toBe("ready");
    if (result.state !== "ready") return;
    expect(result.document.pageCount).toBe(3);
    expect(result.outline.map(({ label }) => label)).toEqual(["Pasal 1", "Pasal 2"]);
    expect(result.document.nodes.flatMap(({ lines }) => lines.map(({ text }) => text))).toContain("______________");
    expect(result.document.extraction.issues).toContainEqual(expect.stringContaining("rusak pada halaman 2."));
    expect(result.document.extraction.coverage).toBeLessThan(1);
  });

  it.each([[[]], [[garbled]]])("requires OCR when the document has no readable text", async (page) => {
    const result = await readPages([page]);
    expect(result).toMatchObject({ state: "failed", reason: "scanned-needs-ocr" });
  });

  it("serves a majority-text PDF like Karimun with an explicit omitted page and reduced coverage", async () => {
    const result = await readPages([["Pasal 1", "Ketentuan pertama."], [], ["Pasal 2", "Ketentuan kedua."]]);
    expect(result).toMatchObject({ state: "ready", document: { pageCount: 3, extraction: {
      method: "text-layer", coverage: 2 / 3, issues: [expect.stringContaining("dilewati: 2.")],
    } } });
    if (result.state !== "ready") return;
    expect(result.outline.map(({ pageStart }) => pageStart)).toEqual([1, 3]);
    await expect(readPages([[], ["Pasal 1"], []])).resolves.toMatchObject({ state: "failed", reason: "scanned-needs-ocr" });
  });

  it("assembles identical Kediri PDF bytes once and keeps a distinct catalogue download", async () => {
    const name = "/produk-hukum/kediri";
    sourceResponses.set(name, {
      body: '<a href="/storage/2024pw3530013.pdf">PDF</a><a href="/produk-hukum/download/1446">Unduh</a>' +
        '<a href="/storage/lampiran.pdf">Lampiran</a>',
      type: "text/html",
    });
    sourceResponses.set("/storage/lampiran.pdf", { body: "%PDF-1.7 different", type: "application/pdf" });
    setPages([["Pasal 1", "Ketentuan pertama."]]);
    getDocument.mockClear();
    try {
      const result = await extractOfficialDocument("akn/id/act/perwali/kota-kediri/2024/13", "https://jdih.kedirikota.go.id" + name);
      expect(result).toMatchObject({ state: "ready", document: { pageCount: 2, sources: [
        { url: "https://jdih.kedirikota.go.id/storage/2024pw3530013.pdf" },
        { url: "https://jdih.kedirikota.go.id/storage/lampiran.pdf" },
      ] } });
      expect(getDocument).toHaveBeenCalledTimes(2);
    } finally {
      sourceResponses.clear();
    }
  });

  it.each(["hang", "tls"] as const)("reads the main PDF when a catalogue download fails (%s)", async (failure) => {
    const setTimer = globalThis.setTimeout;
    const timeout = vi.spyOn(globalThis, "setTimeout").mockImplementation((callback, ms) => setTimer(callback, ms === 10_000 ? 15 : ms));
    sourceResponses.set("/catalogue", {
      body: '<a href="/main.pdf">PDF</a><a href="/lampiran.pdf">Lampiran</a>',
      type: "text/html",
    });
    sourceResponses.set("/lampiran.pdf", failure);
    setPages([["Pasal 1", "Ketentuan pertama."]]);
    try {
      const result = await extractOfficialDocument(frbr, "https://peraturan.go.id/catalogue", undefined, AbortSignal.timeout(1000));
      expect(result).toMatchObject({
        state: "ready",
        document: { pageCount: 1, extraction: { issues: [expect.stringContaining("/lampiran.pdf")] } },
        outline: [expect.objectContaining({ label: "Pasal 1" })],
      });
    } finally {
      timeout.mockRestore();
      sourceResponses.clear();
    }
  });

  it.each(["batang%20tubuh%202.pdf", "part-2.pdf", "part-2%20dan%20lampiran.pdf"])("lets a slow required PDF finish after optional links time out (%s)", async (filename) => {
    const setTimer = globalThis.setTimeout;
    const timeout = vi.spyOn(globalThis, "setTimeout").mockImplementation((callback, ms) => setTimer(callback, ms === 10_000 ? 15 : ms));
    sourceResponses.set("/catalogue", {
      body: `<a href="/main.pdf">PDF</a><a href="/${filename}">Part 2</a><a href="/lampiran.pdf">Lampiran</a>`,
      type: "text/html",
    });
    sourceResponses.set("/" + filename, { body: "%PDF-1.7 distinct part", type: "application/pdf", delayMs: 50 });
    sourceResponses.set("/lampiran.pdf", "hang");
    setPages([["Pasal 1", "Ketentuan pertama."]]);
    try {
      const result = await extractOfficialDocument(frbr, "https://peraturan.go.id/catalogue", undefined, AbortSignal.timeout(1000));
      expect(result).toMatchObject({ state: "ready", document: {
        pageCount: 2,
        sources: [{ url: "https://peraturan.go.id/main.pdf" }, { url: "https://peraturan.go.id/" + filename }],
        extraction: { issues: [expect.stringContaining("/lampiran.pdf")] },
      } });
    } finally {
      timeout.mockRestore();
      sourceResponses.clear();
    }
  });

  it("normalizes confirmed ayat markers and preserves legitimate numbers and ordinary text", async () => {
    const result = await readPages([
      ["Pasal 19D", "(1) Direktorat Jenderal Pesantren", "(21 Sekretariat Direktorat Jenderal",
        "(3) Dalam hal tugas dan fungsi", "(41 Bagian sebagaimana dimaksud", "(5) Dalam hal tugas",
        "(21) Ayat yang bernomor dua puluh satu.", "(s) Simbol yang tidak berurutan."],
      ["Pasal 39", "(l) Pengusaha wajib", "(2) Dalam hal BPJS", "(3) Pengusaha yang menunggak",
        "(4) Dalam hal Pengusaha", "(s) Pengusaha mengajukan", "(6) BPJS membayar."],
    ]);
    expect(result.state).toBe("ready");
    if (result.state !== "ready") return;
    expect(result.document.nodes[0].lines.map(({ text }) => text)).toEqual([
      "Pasal 19D", "(1) Direktorat Jenderal Pesantren", "(2) Sekretariat Direktorat Jenderal",
      "(3) Dalam hal tugas dan fungsi", "(4) Bagian sebagaimana dimaksud", "(5) Dalam hal tugas",
      "(21) Ayat yang bernomor dua puluh satu.", "(s) Simbol yang tidak berurutan.",
    ]);
    expect(result.document.nodes[1].lines.map(({ text }) => text)).toEqual([
      "Pasal 39", "(1) Pengusaha wajib", "(2) Dalam hal BPJS", "(3) Pengusaha yang menunggak",
      "(4) Dalam hal Pengusaha", "(5) Pengusaha mengajukan", "(6) BPJS membayar.",
    ]);
  });

  it("removes the exact Nunukan PDF artifact before assembling article text", async () => {
    const result = await readPages([
      ["Pasal 1", "Negara Kesatuan", "----------ggfgfg"],
      ["Republik Indonesia.", "Kode ggfgfg dicatat dalam lampiran.", "----------ggfgfg"],
    ]);
    expect(result.state).toBe("ready");
    if (result.state !== "ready") return;
    expect(result.document.nodes[0].lines.map(({ text }) => text)).toEqual([
      "Pasal 1", "Negara Kesatuan", "Republik Indonesia.", "Kode ggfgfg dicatat dalam lampiran.",
    ]);
    expect(result.document.extraction.coverage).toBe(1);
  });
});
