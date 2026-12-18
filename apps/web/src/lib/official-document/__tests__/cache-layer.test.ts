import { beforeEach, describe, expect, it, vi } from "vitest";
import { gzipSync } from "node:zlib";
import { PgDialect } from "drizzle-orm/pg-core";

vi.mock("server-only", () => ({}));

const { getDbMock } = vi.hoisted(() => ({
  getDbMock: vi.fn(),
}));

vi.mock("@/db/index", () => ({
  getDb: getDbMock,
}));

vi.mock("../../../db/index", () => ({
  getDb: getDbMock,
}));

import {
  peekMemoryCachedDocument,
  readCachedDiff,
  readCachedDocument,
  readCachedMetadata,
  readCachedPairing,
  rememberCachedDocument,
  resetOfficialCachesForTest,
  writeCachedDiff,
  writeCachedDocument,
  writeCachedMetadata,
  writeCachedPairing,
} from "../cache";
import { parserVersion } from "../extract";
import type { OfficialDiffApiResponse } from "../diff-types";
import type { OfficialDocumentResult } from "../types";
import { getRegulation, resetPasalIdCacheForTest, searchRegulations } from "../../pasal-id";

function makeReadyDoc(frbr: string): Extract<OfficialDocumentResult, { state: "ready" }> {
  return {
    state: "ready",
    outline: [
      {
        id: "pasal-1",
        kind: "article",
        label: "Pasal 1",
        heading: null,
        depth: 0,
        pageStart: 1,
      },
    ],
    document: {
      frbr,
      sources: [{ url: "https://peraturan.go.id/doc.pdf", role: "combined", pages: 1 }],
      pageCount: 1,
      extraction: {
        method: "text-layer",
        parserVersion,
        extractedAt: "2026-12-13T00:00:00.000Z",
        coverage: 1,
        issues: [],
      },
      nodes: [
        {
          id: "pasal-1",
          kind: "article",
          label: "Pasal 1",
          heading: null,
          lines: [
            { text: "Pasal 1", indent: 0, align: "center", page: 1 },
            { text: "Ketentuan umum.", indent: 0, align: "left", page: 1 },
          ],
          pageStart: 1,
          pageEnd: 1,
          children: [],
        },
      ],
    },
  };
}

describe("multi-tier official document, metadata, pairing, and diff caches", () => {
  beforeEach(() => {
    getDbMock.mockReset();
    getDbMock.mockReturnValue(undefined);
    resetOfficialCachesForTest();
    resetPasalIdCacheForTest(false);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("populates L1 memory immediately on writeCachedDocument (no recent.delete bug)", async () => {
    const doc = makeReadyDoc("akn/id/act/uu/2024/1");
    expect(peekMemoryCachedDocument("akn/id/act/uu/2024/1")).toBeUndefined();

    await writeCachedDocument(doc);
    const hit = peekMemoryCachedDocument("akn/id/act/uu/2024/1");
    expect(hit).toBeDefined();
    expect(hit?.document.frbr).toBe("akn/id/act/uu/2024/1");

    const readHit = await readCachedDocument("akn/id/act/uu/2024/1");
    expect(readHit).toBe(hit);
  });

  it("keeps a partial document briefly in memory and rejects durable partial rows and writes", async () => {
    const partial = makeReadyDoc("akn/id/act/uu/2024/97");
    partial.document.extraction.issues.push("Berkas PDF dari katalog tidak dapat dimuat: https://peraturan.go.id/lampiran.pdf");
    const execute = vi.fn().mockResolvedValue([{
      payload: gzipSync(JSON.stringify(partial.document)).toString("base64"),
      outline: partial.outline,
    }]);
    getDbMock.mockReturnValue({ execute });

    expect(await writeCachedDocument(partial, true)).toBe(false);
    expect(execute).not.toHaveBeenCalled();
    vi.useFakeTimers();
    try {
      rememberCachedDocument(partial);
      expect(await readCachedDocument(partial.document.frbr)).toBe(partial);
      vi.advanceTimersByTime(15_001);
      expect(await readCachedDocument(partial.document.frbr)).toBeUndefined();
      expect(execute).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces L1 LRU capacity of 24 documents", () => {
    for (let i = 1; i <= 26; i++) {
      rememberCachedDocument(makeReadyDoc(`akn/id/act/uu/2024/${i}`));
    }
    expect(peekMemoryCachedDocument("akn/id/act/uu/2024/1")).toBeUndefined();
    expect(peekMemoryCachedDocument("akn/id/act/uu/2024/2")).toBeUndefined();
    expect(peekMemoryCachedDocument("akn/id/act/uu/2024/3")).toBeDefined();
    expect(peekMemoryCachedDocument("akn/id/act/uu/2024/26")).toBeDefined();
  });

  it.each(["official-layout-5", "official-layout-6"])("serves fallback %s without promoting it to the current version", async (version) => {
    const frbr = "akn/id/act/perda-kab-barito-kuala/2026/3";
    const legacy = makeReadyDoc(frbr);
    legacy.document.extraction.parserVersion = version;
    legacy.document.extraction.method = "ocr";
    rememberCachedDocument(legacy);

    expect(await readCachedDocument(frbr)).toBe(legacy);
    expect(await readCachedDocument(frbr, "legacy-offline")).toBe(legacy);
    expect(peekMemoryCachedDocument(frbr)).toBeUndefined();
  });

  it("hides corrupt segments in persisted documents without discarding readable lines", async () => {
    const ready = makeReadyDoc("akn/id/act/perda-kab-nunukan/2024/1");
    ready.document.nodes[0].lines.push({
      text: "0 ! 2 23 4 $' ) ) ! 3 ) $", page: 1, indent: 0, align: "left",
    }, {
      text: "f,r{rr:rftxlTrffif{Tff,", page: 17, indent: 0, align: "left",
    });
    getDbMock.mockReturnValue({ execute: vi.fn().mockResolvedValue([{
      payload: gzipSync(JSON.stringify(ready.document)).toString("base64"),
      outline: ready.outline,
    }]) });

    const cached = await readCachedDocument(ready.document.frbr);
    expect(cached?.document.nodes[0].lines.map(({ text }) => text))
      .toEqual(["Pasal 1", "Ketentuan umum."]);
    expect(cached?.document.extraction.issues[0]).toContain("halaman 1, 17");
    expect(cached?.document.extraction.coverage).toBeLessThan(1);
  });

  it("normalizes existing official-document rows before exposing official legal text", async () => {
    const ready = makeReadyDoc("akn/id/act/perda-kab-nunukan/2024/1");
    const footer = "Dokumen ini telah ditandatangani secara elektronik yang diterbitkan oleh Balai Sertifikasi Elektronik (BSrE), BSSN";
    ready.document.nodes[0].lines.push(
      { text: "----------ggfgfg", page: 1, indent: 0, align: "left" },
      { text: footer, page: 1, indent: 0, align: "center" },
    );
    getDbMock.mockReturnValue({ execute: vi.fn().mockResolvedValue([{
      payload: gzipSync(JSON.stringify(ready.document)).toString("base64"),
      outline: ready.outline,
    }]) });

    const cached = await readCachedDocument(ready.document.frbr);
    const lines = cached?.document.nodes[0].lines ?? [];
    expect(lines.filter((line) => !line.furniture).map(({ text }) => text)).toEqual(["Pasal 1", "Ketentuan umum."]);
    expect(lines.at(-1)).toMatchObject({ text: footer, furniture: "copy-mark" });
  });

  it("stores and retrieves metadata, pairing, and diff payloads in L1 cache", async () => {
    await writeCachedMetadata("akn/id/act/uu/2024/1", {
      work: {
        frbr_uri: "akn/id/act/uu/2024/1",
        title: "UU No. 1 Tahun 2024",
        type: "uu",
        number: "1",
        year: 2024,
        status: "berlaku",
      },
      sourceUrl: "https://peraturan.go.id/files/uu-1-2024.pdf",
      sourceCandidates: ["https://peraturan.go.id/files/uu-1-2024.pdf"],
    });

    const meta = await readCachedMetadata("akn/id/act/uu/2024/1");
    expect(meta?.work.title).toBe("UU No. 1 Tahun 2024");

    await writeCachedPairing("akn/id/act/uu/2024/1", {
      status: "paired",
      beforeFrbr: "akn/id/act/uu/2016/19",
      afterFrbr: "akn/id/act/uu/2024/1",
      candidates: [],
      chainFrbrs: ["akn/id/act/uu/2008/11", "akn/id/act/uu/2016/19", "akn/id/act/uu/2024/1"],
      chainStatus: "complete",
      chainWarning: null,
      pairingReason: "Paired",
      currentWork: null,
    });
    const pairing = await readCachedPairing("akn/id/act/uu/2024/1");
    expect(pairing?.status).toBe("paired");
    expect(pairing?.chainFrbrs).toHaveLength(3);

    const diffPayload: Extract<OfficialDiffApiResponse, { state: "ready" }> = {
      state: "ready",
      mode: "auto",
      pairingReason: "Paired",
      candidates: [],
      beforeFrbr: "akn/id/act/uu/2016/19",
      afterFrbr: "akn/id/act/uu/2024/1",
      beforeWork: {
        frbr: "akn/id/act/uu/2016/19",
        title: "UU 19/2016",
        shortCode: "UU No. 19/2016",
        type: "uu",
      },
      afterWork: {
        frbr: "akn/id/act/uu/2024/1",
        title: "UU 1/2024",
        shortCode: "UU No. 1/2024",
        type: "uu",
      },
      comparisonMode: "amendment",
      summary: {
        modifiedCount: 1,
        addedCount: 0,
        deletedCount: 0,
        unchangedCount: 10,
        addedLines: 2,
        removedLines: 1,
        riskyUnitCount: 0,
        totalRiskFlags: 0,
      },
      units: [],
    };
    await writeCachedDiff("akn/id/act/uu/2016/19", "akn/id/act/uu/2024/1", diffPayload);
    const diffHit = await readCachedDiff("akn/id/act/uu/2016/19", "akn/id/act/uu/2024/1");
    expect(diffHit).toEqual(diffPayload);
  });

  it("caches getRegulation and searchRegulations in L1 and deduplicates concurrent requests", async () => {
    resetPasalIdCacheForTest(true);
    vi.stubEnv("PASAL_ID_TOKEN", "test-token");

    const fetchMock = vi.fn().mockImplementation(async (input: string | URL) => {
      const url = String(input);
      if (url.includes("laws/")) {
        return new Response(
          JSON.stringify({
            work: {
              frbr_uri: "/akn/id/act/uu/2024/1",
              title: "Undang-Undang Nomor 1 Tahun 2024",
              type: "uu",
              number: "1",
              year: 2024,
              status: "berlaku",
              source_url: "https://peraturan.go.id/files/uu-1-2024.pdf",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          results: [
            {
              work: {
                frbr_uri: "/akn/id/act/uu/2024/1",
                title: "Undang-Undang Nomor 1 Tahun 2024",
                type: "uu",
                number: "1",
                year: 2024,
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const [reg1, reg2] = await Promise.all([
      getRegulation("akn/id/act/uu/2024/1"),
      getRegulation("akn/id/act/uu/2024/1"),
    ]);
    expect(reg1.state).toBe("ready");
    expect(reg2.state).toBe("ready");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [search1, search2] = await Promise.all([
      searchRegulations("ITE", 5),
      searchRegulations("ITE", 5),
    ]);
    expect(search1.state).toBe("ready");
    expect(search2.state).toBe("ready");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("emits a parser-version guard that never lets an older parser overwrite a newer row", async () => {
    const execute = vi.fn().mockResolvedValue({ rows: [] });
    getDbMock.mockReturnValue({ execute });
    await writeCachedDocument(makeReadyDoc("akn/id/act/uu/2024/1"));
    const { sql: text, params } = new PgDialect().sqlToQuery(execute.mock.calls[0]![0]);
    // A JS template literal turns "\\d" into "d"; the emitted SQL must carry a real digit class.
    const pattern = /substring\(official_documents\.parser_version from '([^']+)'\)::int, 0\) < \$(\d+)/.exec(text);
    expect(pattern?.[1]).toBe("([0-9]+)$");
    const current = Number(params[Number(pattern![2]) - 1]);
    expect(current).toBe(Number(/([0-9]+)$/.exec(parserVersion)![1]));
    // Postgres substring(... from regex) returns the first capture group; mirror the predicate.
    const storedNumber = (stored: string) => Number(new RegExp(pattern![1]).exec(stored)?.[1] ?? 0);
    expect(storedNumber(`official-layout-${current - 1}`) < current).toBe(true);
    expect(storedNumber(`official-layout-${current + 1}`) < current).toBe(false);
    expect(storedNumber(parserVersion) < current).toBe(false);
    expect(text).toContain("official_documents.extracted_at <= excluded.extracted_at");
    getDbMock.mockReset();
  });
});
