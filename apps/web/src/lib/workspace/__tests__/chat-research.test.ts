import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

const {
  generateWithGeminiDetailedMock,
  getOfficialDocumentMock,
  flattenArticlesMock,
  readCachedDocumentMock,
} = vi.hoisted(() => ({
  generateWithGeminiDetailedMock: vi.fn(),
  getOfficialDocumentMock: vi.fn(),
  flattenArticlesMock: vi.fn(),
  readCachedDocumentMock: vi.fn(),
}));

vi.mock("../../ai", async () => {
  const actual = await vi.importActual<typeof import("../../ai")>("../../ai");
  return {
    ...actual,
    generateWithGeminiDetailed: generateWithGeminiDetailedMock,
  };
});

vi.mock("../../official-document", () => ({
  getOfficialDocument: getOfficialDocumentMock,
  flattenArticles: flattenArticlesMock,
}));

vi.mock("../../official-document/cache", () => ({ readCachedDocument: readCachedDocumentMock }));

import {
  buildDeterministicQueries, isDeterministicOffTopic, researchChat, researchStateMessage, resolveResearchQuestion,
} from "../chat-research";
import { chatMessageResponseSchema } from "../contract";

function mcpResponse(result: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function mcpToolResult(payload: unknown) {
  return {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    structuredContent: payload,
  };
}

describe("researchChat & researchStateMessage", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    generateWithGeminiDetailedMock.mockReset();
    getOfficialDocumentMock.mockReset();
    flattenArticlesMock.mockReset();
    readCachedDocumentMock.mockReset().mockResolvedValue(undefined);
    process.env.PASAL_MCP_TOKEN = "test-mcp-token";
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-gemini-key";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it.each([
    { ok: false, reason: "ai-unavailable" },
    { ok: true, data: { scope: "legal", queries: [] } },
    { ok: true, data: { scope: "legal", queries: ['"perampasan aset"'] } },
  ])("actually searches the catalog for an asset-seizure topic when planning is unusable: %j", async (plan) => {
    generateWithGeminiDetailedMock.mockResolvedValue(plan);
    const sent: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      sent.push(body.params.arguments.query);
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: mcpToolResult({ results: [] }) }), { headers: { "Content-Type": "application/json" } });
    }));
    const result = await researchChat("pasal mana yang membahas perampasan aset?", [], new AbortController().signal);
    expect(sent).toEqual(["perampasan aset", "penyitaan barang bukti"]);
    expect(result.state).toBe("no-source");
  });

  it("reports a planning failure rather than claiming a search found nothing", async () => {
    generateWithGeminiDetailedMock.mockResolvedValue({ ok: false, reason: "ai-unavailable" });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await researchChat("Apa ketentuan xyzabc?", [], new AbortController().signal);
    expect(result.state).toBe("ai-unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("inherits only public citations on a linked follow-up and honors topic changes", () => {
    const history = ["Nama saya Budi, NIK 3201123456789001. UU 6/2023 untuk pekerja digital?"];
    const inherited = resolveResearchQuestion("Kalau saya mitra, bagaimana dengan upah?", history);
    expect(inherited).toContain("uu 6 tahun 2023");
    expect(inherited).not.toContain("Budi");
    expect(inherited).not.toContain("3201123456789001");
    for (const question of ["Kalau PPN bagaimana?", "Kalau buatkan kode React?", "Bagaimana Pasal 27 UU 11/2008?", "Ganti topik, aturan lain apa?"]) {
      expect(resolveResearchQuestion(question, history)).toBe(question);
    }
  });

  it("keeps the most recent citation and never reaches past an explicit topic reset", () => {
    expect(resolveResearchQuestion("Lalu upahnya?", ["UU 13/2003 untuk pekerja", "UU 6/2023 untuk pekerja"]))
      .toContain("uu 6 tahun 2023");
    expect(resolveResearchQuestion("Lalu upahnya?", ["UU 6/2023", "Ganti topik dulu"]))
      .toBe("Lalu upahnya?");
  });

  it("can retrieve a cached law on follow-up without MCP or Gemini planning", async () => {
    readCachedDocumentMock.mockResolvedValue({ state: "ready", document: { nodes: [] } });
    flattenArticlesMock.mockReturnValue([{ number: "88A", anchor: "pasal-88a", text: "Hak pekerja atas upah timbul pada saat terjadi hubungan kerja." }]);
    const result = await researchChat("Kalau gaji saya bagaimana?", ["UU 6/2023 tentang pekerja digital"], new AbortController().signal);
    expect(result.state).toBe("ready");
    expect(result.sources[0].unitId).toBe("akn/id/act/uu/2023/6#pasal-88a");
    expect(generateWithGeminiDetailedMock).not.toHaveBeenCalled();
  });

  it("balances cached sources across two explicitly requested regulations", async () => {
    readCachedDocumentMock.mockResolvedValue({ state: "ready", document: { nodes: [] } });
    flattenArticlesMock.mockReturnValue([{ number: "1", anchor: "pasal-1", text: "Ketentuan upah pekerja." }]);
    const result = await researchChat("Bandingkan upah dalam UU 13/2003 dan UU 6/2023", [], new AbortController().signal);
    expect(new Set(result.sources.map((source) => source.unitId.split("#")[0]))).toEqual(new Set(["akn/id/act/uu/2003/13", "akn/id/act/uu/2023/6"]));
  });

  it("answers an explicit cached citation without MCP, a token, or Gemini planning", async () => {
    delete process.env.PASAL_MCP_TOKEN;
    delete process.env.PASAL_ID_TOKEN;
    readCachedDocumentMock.mockResolvedValue({ state: "ready", document: { nodes: [] } });
    flattenArticlesMock.mockReturnValue([
      { number: "I", anchor: "pasal-i", text: "Ketentuan pembentukan peraturan diubah." },
      { number: "II", anchor: "pasal-ii", text: "Mulai berlaku pada tanggal diundangkan." },
    ]);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await researchChat("UU No. 15 Tahun 2019 isinya apa?", [], new AbortController().signal);
    expect(result.state).toBe("ready");
    expect(result.sources[0].unitId).toBe("akn/id/act/uu/2019/15#pasal-i");
    expect(result.sources[0].context).toContain("bukan keseluruhan peraturan");
    expect(generateWithGeminiDetailedMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not substitute other cached articles when the requested article is missing", async () => {
    delete process.env.PASAL_MCP_TOKEN;
    delete process.env.PASAL_ID_TOKEN;
    readCachedDocumentMock.mockResolvedValue({ state: "ready", document: { nodes: [] } });
    flattenArticlesMock.mockReturnValue([{ number: "I", anchor: "pasal-i", text: "Teks sumber." }]);
    const result = await researchChat("Apa isi Pasal 99 UU 15/2019?", [], new AbortController().signal);
    expect(result.sources).toEqual([]);
    expect(result.state).toBe("unavailable");
  });

  it("returns out-of-scope without calling MCP for off-topic questions", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "off-topic", queries: [] },
    });

    const result = await researchChat("Buatin kode React", [], new AbortController().signal);

    expect(result).toEqual({ sources: [], state: "out-of-scope" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(generateWithGeminiDetailedMock).toHaveBeenCalledTimes(1);
  });

  it("skips Gemini document selection for pure officeholder queries, uses WIB year queries, and keeps only newest closing source", async () => {
    const fixedNow = new Date("2026-12-09T00:00:00Z");
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["presiden republik indonesia"] },
    });

    const searchedQueries: string[] = [];
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        id?: number;
        method?: string;
        params?: { name?: string; arguments?: { query?: string; law?: number } };
      };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        searchedQueries.push(String(body.params.arguments?.query ?? ""));
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [
              { law_id: 672014, citation: "PP 67/2014", law_title: "PP Lama", status: "diubah" },
              { law_id: 52025, citation: "PP 5/2025", law_title: "PP Terbaru", status: "berlaku" },
            ],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        if (body.params.arguments?.law === 52025) {
          return new Response(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: mcpToolResult({
              law: {
                law_id: 52025,
                citation: "PP 5/2025",
                frbr_uri: "/akn/id/act/pp/2025/5",
                status: "berlaku",
                year: 2025,
                source: { pdf_url: "https://peraturan.go.id/files/pp5-2025.pdf" },
              },
            }),
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: {
              law_id: 672014,
              citation: "PP 67/2014",
              frbr_uri: "/akn/id/act/pp/2014/67",
              status: "diubah",
              year: 2014,
              source: { pdf_url: "https://peraturan.go.id/files/pp67-2014.pdf" },
            },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error("Unexpected MCP call: " + body.params?.name);
    });
    vi.stubGlobal("fetch", fetchMock);
    getOfficialDocumentMock.mockImplementation(async (frbr: string) => {
      if (frbr.includes("2025")) {
        return {
          state: "ready",
          document: {
            sources: [{ url: "https://peraturan.go.id/files/pp5-2025.pdf", pages: 10 }],
            nodes: [{
              id: "penutup",
              kind: "closing",
              label: null,
              heading: null,
              pageStart: 10,
              pageEnd: 10,
              children: [],
              lines: [
                { text: "Ditetapkan di Jakarta pada tanggal 3 Februari 2025", indent: 0, align: "left", page: 10 },
                { text: "PRESIDEN REPUBLIK INDONESIA, ttd. PRABOWO SUBIANTO", indent: 0, align: "center", page: 10 },
              ],
            }],
          },
        };
      }
      return {
        state: "ready",
        document: {
          sources: [{ url: "https://peraturan.go.id/files/pp67-2014.pdf", pages: 8 }],
          nodes: [{
            id: "penutup",
            kind: "closing",
            label: null,
            heading: null,
            pageStart: 8,
            pageEnd: 8,
            children: [],
            lines: [
              { text: "Ditetapkan di Jakarta pada tanggal 10 Agustus 2014", indent: 0, align: "left", page: 8 },
              { text: "PRESIDEN REPUBLIK INDONESIA, ttd. SUSILO BAMBANG YUDHOYONO", indent: 0, align: "center", page: 8 },
            ],
          }],
        },
      };
    });

    const result = await researchChat("Siapa presiden Indonesia sekarang?", [], new AbortController().signal, { now: fixedNow });

    expect(searchedQueries).toContain("presiden republik indonesia 2026");
    expect(searchedQueries).toContain("presiden republik indonesia 2025");
    // Pure officeholder query skips Gemini selectionPlan (only 1 Gemini call for queryPlan)
    expect(generateWithGeminiDetailedMock).toHaveBeenCalledTimes(1);
    expect(result.state).toBe("ready");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].label).toBe("Pengesahan PP 5/2025");
    expect(result.sources[0].text).toContain("PRABOWO SUBIANTO");
    expect(result.sources[0].context).toContain("Tanggal penetapan tercatat: 3 Februari 2025");
  });

  it("returns no-source (not out-of-scope) when current officeholder regulation data is not found", async () => {
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["presiden republik indonesia"] },
    });
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: mcpToolResult({ results: [] }),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await researchChat("Siapa presiden Indonesia sekarang?", [], new AbortController().signal);

    expect(result).toEqual({ sources: [], state: "no-source" });
  });

  it("answers mixed officeholder and powers questions with both closing block and substantive articles", async () => {
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({
        ok: true,
        data: { scope: "legal", queries: ["peraturan pemerintah terbaru", "kewenangan presiden"] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          readings: [
            { lawId: 52025, articles: [], includeClosing: true },
            { lawId: 1945, articles: ["4"], includeClosing: false },
          ],
        },
      });

    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string; arguments?: Record<string, unknown> } };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [
              { law_id: 52025, citation: "PP 5/2025", law_title: "Peraturan Pemerintah" },
              { law_id: 1945, citation: "UUD 1945", law_title: "Undang-Undang Dasar 1945" },
            ],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        const lawId = body.params.arguments?.law;
        if (lawId === 52025) {
          return new Response(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: mcpToolResult({
              law: {
                law_id: 52025,
                citation: "PP 5/2025",
                frbr_uri: "/akn/id/act/pp/2025/5",
                status: "berlaku",
                promulgation: { tanggal_berlaku: "2025-02-03" },
                source: { pdf_url: "https://peraturan.go.id/files/pp5-2025.pdf" },
              },
            }),
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: {
              law_id: 1945,
              citation: "UUD 1945",
              frbr_uri: "/akn/id/act/uud/1945/0",
              status: "berlaku",
              source: { pdf_url: "https://peraturan.go.id/files/uud1945.pdf" },
            },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "read_law") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { citation: "UUD 1945", frbr_uri: "/akn/id/act/uud/1945/0" },
            sections: [{ pasal_number: "4", content_text: "(1) Presiden memegang kekuasaan pemerintahan." }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error("Unexpected MCP tool");
    }));

    getOfficialDocumentMock
      .mockResolvedValueOnce({
        state: "ready",
        document: {
          sources: [{ url: "https://peraturan.go.id/files/pp5-2025.pdf", pages: 12 }],
          nodes: [{
            id: "penutup",
            kind: "closing",
            label: null,
            heading: null,
            pageStart: 10,
            pageEnd: 10,
            children: [],
            lines: [
              { text: "Ditetapkan di Jakarta pada tanggal 3 Februari 2025", indent: 0, align: "left", page: 10 },
              { text: "PRESIDEN REPUBLIK INDONESIA, ttd. PRABOWO SUBIANTO", indent: 0, align: "center", page: 10 },
            ],
          }],
        },
      })
      .mockResolvedValueOnce({
        state: "ready",
        document: {
          sources: [{ url: "https://peraturan.go.id/files/uud1945.pdf", pages: 20 }],
          nodes: [{
            id: "penutup",
            kind: "closing",
            label: null,
            heading: null,
            pageStart: 19,
            pageEnd: 19,
            children: [],
            lines: [{ text: "Disahkan di Jakarta", indent: 0, align: "left", page: 19 }],
          }],
        },
      });
    flattenArticlesMock.mockReturnValueOnce([
      { number: "4", anchor: "pasal-4", page: 2, text: "Pasal 4 (1) Presiden Republik Indonesia memegang kekuasaan pemerintahan." },
    ]);

    const result = await researchChat("Siapa presiden sekarang dan apa kewenangannya?", [], new AbortController().signal);

    expect(result.state).toBe("ready");
    expect(result.sources.map((s) => s.label)).toContain("Pengesahan PP 5/2025");
    expect(result.sources.map((s) => s.label)).toContain("Pasal 4 UUD 1945");
    const closingSource = result.sources.find((s) => s.label === "Pengesahan PP 5/2025");
    const powersSource = result.sources.find((s) => s.label === "Pasal 4 UUD 1945");
    expect(closingSource?.text).toContain("PRABOWO SUBIANTO");
    expect(closingSource?.text).toContain("3 Februari 2025");
    expect(powersSource?.text).toContain("memegang kekuasaan pemerintahan");
  });

  it.each([
    [{ pdf_url: "https://peraturan.go.id/files/uud1945.pdf" }, "/pasal/akn/id/act/uud/1945/0#pasal-4"],
    [{ official_url: "https://peraturan.bpk.go.id/Download/12345/UUD1945.pdf", pdf_url: "https://peraturan.go.id/files/uud1945.pdf" }, "/pasal/akn/id/act/uud/1945/0#pasal-4"],
    [{ official_url: "https://peraturan.bpk.go.id/Download/12345" }, "/pasal/akn/id/act/uud/1945/0#pasal-4"],
    [{ official_url: "https://peraturan.bpk.go.id/Details/12345/uud-1945" }, "https://peraturan.bpk.go.id/Details/12345/uud-1945"],
  ])("returns ready with verified official sources linked to a web page, never a PDF (%o)", async (lawSource, expectedHref) => {
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({
        ok: true,
        data: { scope: "legal", queries: ["kewenangan presiden uud 1945"] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { readings: [{ lawId: 1945, articles: ["4"] }] },
      });

    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string } };
      if (body.method === "initialize") {
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-03-26" } }), {
          status: 200,
          headers: { "Content-Type": "application/json", "mcp-session-id": "sess-1" },
        });
      }
      if (body.method === "notifications/initialized") {
        return new Response(null, { status: 202 });
      }
      if (body.params?.name === "search_legal") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [{ law_id: 1945, citation: "UUD 1945", law_title: "Undang-Undang Dasar 1945", status: "berlaku" }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: {
              law_id: 1945,
              citation: "UUD 1945",
              frbr_uri: "/akn/id/act/uud/1945/0",
              status: "berlaku",
              promulgation: { tanggal_berlaku: "1945-08-18" },
              source: lawSource,
            },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "read_law") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { citation: "UUD 1945", frbr_uri: "/akn/id/act/uud/1945/0", status: "berlaku" },
            sections: [{ pasal_number: "4", content_text: "(1) Presiden Republik Indonesia memegang kekuasaan pemerintahan menurut Undang-Undang Dasar." }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error("Unexpected MCP call: " + JSON.stringify(body));
    });
    vi.stubGlobal("fetch", fetchMock);

    getOfficialDocumentMock.mockResolvedValueOnce({
      state: "ready",
      document: {
        sources: [{ url: "https://peraturan.go.id/files/uud1945.pdf", pages: 10 }],
      },
    });
    flattenArticlesMock.mockReturnValueOnce([
      {
        number: "4",
        anchor: "pasal-4",
        page: 2,
        text: "Pasal 4 (1) Presiden Republik Indonesia memegang kekuasaan pemerintahan menurut Undang-Undang Dasar.",
      },
    ]);

    const result = await researchChat("Apa kewenangan Presiden menurut UUD 1945?", [], new AbortController().signal);

    expect(result.state).toBe("ready");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({
      unitId: "akn/id/act/uud/1945/0#pasal-4",
      href: expectedHref,
      label: "Pasal 4 UUD 1945",
      side: "after",
    });
  });

  it("falls back to deterministic queries (stripping PII) and deterministic off-topic detection when queryPlan fails", async () => {
    // 1) Off-topic heuristic when queryPlan fails -> out-of-scope without calling MCP
    const noMcpFetch = vi.fn();
    vi.stubGlobal("fetch", noMcpFetch);
    for (const offTopic of ["Buatin kode React tombol login", "Resep nasi goreng", "17 x 23", "Siapa juara Piala Dunia 2022?"]) {
      generateWithGeminiDetailedMock.mockResolvedValueOnce({ ok: false, reason: "ai-unavailable" });
      await expect(researchChat(offTopic, [], new AbortController().signal))
        .resolves.toEqual({ sources: [], state: "out-of-scope" });
    }
    expect(noMcpFetch).not.toHaveBeenCalled();

    // 2) Legal question with PII when queryPlan fails -> still searches Pasal.id and returns ready sources
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({ ok: false, reason: "ai-unavailable" })
      .mockResolvedValueOnce({ ok: true, data: { readings: [{ lawId: 11, articles: ["28"] }] } });

    const sentQueries: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        id?: number;
        method?: string;
        params?: { name?: string; arguments?: { query?: string } };
      };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        sentQueries.push(String(body.params.arguments?.query ?? ""));
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [{ law_id: 11, citation: "UU 11/2008", law_title: "Informasi dan Transaksi Elektronik", pasal: "Pasal 28" }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11", status: "berlaku" },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: mcpToolResult({
          law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11" },
          sections: [{ pasal_number: "28", content_text: "Setiap Orang dengan sengaja menyebarkan berita bohong." }],
        }),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    getOfficialDocumentMock.mockResolvedValueOnce({
      state: "ready",
      document: { sources: [{ url: "https://peraturan.go.id/files/uu11.pdf", pages: 12 }] },
    });
    flattenArticlesMock.mockReturnValueOnce([
      { number: "28", anchor: "pasal-28", page: 6, text: "Pasal 28 Setiap Orang dilarang menyebarkan berita bohong." },
    ]);

    const result = await researchChat(
      "Nama saya Budi NIK 3201123456789001 tertipu Rp5 juta di marketplace, apa sanksinya?",
      [],
      new AbortController().signal,
    );

    expect(result.state).toBe("ready");
    expect(result.sources).toHaveLength(1);
    expect(sentQueries.join(" ")).not.toContain("3201123456789001");
    expect(sentQueries.join(" ")).not.toContain("budi");
  });

  it("returns limited when Pasal.id MCP responds with HTTP 429 on search", async () => {
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["transaksi elektronik"] },
    });
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string };
      if (body.method === "initialize") {
        return mcpResponse({ protocolVersion: "2025-03-26" });
      }
      if (body.method === "notifications/initialized") {
        return new Response(null, { status: 202 });
      }
      return new Response("Rate limited", { status: 429 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await researchChat("Apa syarat transaksi elektronik?", [], new AbortController().signal);

    expect(result).toEqual({ sources: [], state: "limited" });
  });

  it("returns limited when get_law_context responds with HTTP 429 for all candidates", async () => {
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["transaksi elektronik"] },
    });
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string } };
      if (body.method === "initialize") {
        return mcpResponse({ protocolVersion: "2025-03-26" });
      }
      if (body.method === "notifications/initialized") {
        return new Response(null, { status: 202 });
      }
      if (body.params?.name === "search_legal") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [{ law_id: 11, citation: "UU 11/2008", law_title: "ITE" }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response("Too Many Requests", { status: 429 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await researchChat("Apa syarat transaksi elektronik?", [], new AbortController().signal);

    expect(result).toEqual({ sources: [], state: "limited" });
  });

  it("returns no-source when MCP search returns empty results", async () => {
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["aturan tidak ditemukan"] },
    });
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string } };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: mcpToolResult({ results: [] }),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await researchChat("Apa hukum tentang topik langka?", [], new AbortController().signal);

    expect(result).toEqual({ sources: [], state: "no-source" });
  });

  it.each([false, true])("uses catalog article hints when selection fails or is empty (%s)", async (emptySelection) => {
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({
        ok: true,
        data: { scope: "legal", queries: ["informasi transaksi elektronik"] },
      })
      .mockResolvedValueOnce(emptySelection ? { ok: true, data: { readings: [] } } : { ok: false, reason: "ai-unavailable" });

    let capturedSelector = "";
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        id?: number;
        method?: string;
        params?: { name?: string; arguments?: { selector?: string } };
      };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [{
              law_id: 11,
              citation: "UU 11/2008",
              law_title: "Informasi dan Transaksi Elektronik",
              pasal: "Pasal 27",
              snippet: "Ketentuan terkait Pasal 27 dan Pasal 45.",
            }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11", status: "berlaku" },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      capturedSelector = body.params?.arguments?.selector ?? "";
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: mcpToolResult({
          law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11", status: "berlaku" },
          sections: [{ kind: "pasal", label: "Pasal 27", content_text: "Teks Pasal 27." }],
        }),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    getOfficialDocumentMock.mockResolvedValueOnce({
      state: "ready",
      document: { sources: [{ url: "https://peraturan.go.id/files/uu11.pdf", pages: 12 }] },
    });
    flattenArticlesMock.mockReturnValueOnce([
      { number: "27", anchor: "pasal-27", page: 5, text: "Pasal 27 Larangan muatan melanggar kesusilaan." },
    ]);

    const result = await researchChat("Apa isi UU ITE?", [], new AbortController().signal);

    expect(result.state).toBe("ready");
    expect(capturedSelector).toContain("pasal 27");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].label).toBe("Pasal 27 UU 11/2008");
  });

  it.each([
    ["UU No. 15 Tahun 2019 isinya apa?", true, true, "ready", false],
    ["UU No. 16 Tahun 2019 isinya apa?", false, true, "no-source", false],
    ["UU No. 15 Tahun 2019 isinya apa?", true, false, "unavailable", false],
    ["UU No. 15 Tahun 2019 isinya apa?", true, true, "ready", true],
  ])("reads real PDF article numbers for an exact citation without an outline: %s (%s, %s, %s, %s)", async (question, exact, available, state, hasSelection) => {
    generateWithGeminiDetailedMock
      .mockResolvedValue(hasSelection
        ? { ok: true, data: { readings: [{ lawId: 2339, articles: ["1"] }] } }
        : { ok: false, reason: "ai-unavailable" });
    const law = {
      law_id: 2339, citation: "UU 15/2019", law_title: "Pembentukan Peraturan Perundang-undangan",
      frbr_uri: "/akn/id/act/uu/2019/15", status: "diubah",
      source: { official_url: "https://peraturan.go.id/id/uu-no-15-tahun-2019", pdf_url: "https://peraturan.go.id/files/uu15-2019bt.pdf" },
    };
    const tools: string[] = [];
    const searchedQueries: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      tools.push(body.params.name);
      if (body.params.name === "search_legal") searchedQueries.push(body.params.arguments.query);
      const payload = body.params.name === "search_legal"
        ? { results: [law] }
        : { law, outline_top: [] };
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: mcpToolResult(payload) }), {
        headers: { "Content-Type": "application/json" },
      });
    }));
    getOfficialDocumentMock.mockResolvedValue(available
      ? { state: "ready", document: { nodes: [] } }
      : { state: "failed", reason: "timeout", sourceUrl: law.source.pdf_url });
    flattenArticlesMock.mockReturnValue([
      { number: "I", anchor: "pasal-i", text: "Beberapa ketentuan dalam Undang-Undang Nomor 12 Tahun 2011 diubah." },
      { number: "II", anchor: "pasal-ii", text: "Undang-Undang ini mulai berlaku pada tanggal diundangkan." },
    ]);

    const result = await researchChat(question, [], new AbortController().signal);

    expect(result.state).toBe(state);
    expect(tools.includes("read_law")).toBe(hasSelection);
    expect(searchedQueries[0]).toBe(exact ? "uu 15 tahun 2019" : "uu 16 tahun 2019");
    expect(getOfficialDocumentMock).toHaveBeenCalledTimes(exact ? (hasSelection ? 2 : 1) : 0);
    if (state === "ready") {
      expect(result.sources.map((source) => source.unitId)).toEqual([
        "akn/id/act/uu/2019/15#pasal-i", "akn/id/act/uu/2019/15#pasal-ii",
      ]);
      expect(result.sources[0].context).toContain("bukan keseluruhan peraturan atau teks konsolidasi");
    } else {
      expect(result.sources).toEqual([]);
    }
  });

  it("supports UUD 1945 and read_law fallback when official PDF cannot be extracted", async () => {
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({ ok: true, data: { scope: "legal", queries: ["kewenangan presiden"] } })
      .mockResolvedValueOnce({ ok: true, data: { readings: [{ lawId: 2299, articles: ["4", "5"] }] } });

    let readVersionUsed = "";
    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        id?: number;
        method?: string;
        params?: { name?: string; arguments?: { versi?: string } };
      };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [{ law_id: 2299, citation: "UUD 1945/1945", law_title: "Undang-Undang Dasar 1945" }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: {
              law_id: 2299,
              citation: "UUD 1945/1945",
              status: "diubah",
              source: { official_url: "https://peraturan.go.id/id/uud-1945", pdf_url: null },
            },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      readVersionUsed = body.params?.arguments?.versi ?? "";
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: mcpToolResult({
          law: { law_id: 2299, citation: "UUD 1945/1945" },
          sections: [
            { pasal_number: "4", content_text: "(1) Presiden Republik Indonesia memegang kekuasaan pemerintahan menurut Undang-Undang Dasar." },
            { pasal_number: "5", content_text: "(1) Presiden berhak mengajukan rancangan undang-undang kepada Dewan Perwakilan Rakyat." },
          ],
        }),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    getOfficialDocumentMock.mockResolvedValueOnce({ state: "failed", reason: "no-source", sourceUrl: null });

    const result = await researchChat("Apa kewenangan Presiden menurut UUD 1945?", [], new AbortController().signal);

    expect(readVersionUsed).toBe("terkini");
    expect(result.state).toBe("ready");
    expect(result.sources).toHaveLength(2);
    expect(result.sources[0]).toMatchObject({
      unitId: "akn/id/act/uud/1945/original#pasal-4",
      href: "https://peraturan.go.id/id/uud-1945",
      label: "Pasal 4 UUD 1945 (Teks Katalog Resmi)",
      side: "after",
    });
  });

  it("maps every research state to a friendly Indonesian message", () => {
    expect(researchStateMessage("out-of-scope")).toBe(
      "Tanya Juris membantu mencari dan memahami hukum Indonesia. Coba tanyakan soal peraturan, pasal, atau situasi hukum.",
    );
    expect(researchStateMessage("ai-limited")).toContain("batas pemakaian");
    expect(researchStateMessage("ai-limited")).toContain("Coba lagi beberapa saat lagi");
    expect(researchStateMessage("ai-unavailable")).toBe(
      "Tanya Juris sedang tidak bisa menyiapkan pencarian. Kamu masih bisa mencari dan membaca regulasi lewat Jelajahi regulasi.",
    );
    expect(researchStateMessage("limited")).toBe(
      "Kuota pembacaan katalog peraturan sedang tercapai. Coba lagi nanti atau buka pasal yang ingin ditanyakan.",
    );
    expect(researchStateMessage("no-source")).toBe(
      "Aku belum mendapatkan kutipan pasal yang cukup untuk memastikan jawabannya. Ini belum berarti topik tersebut tidak diatur. Coba persempit konteks kasusnya, atau cari topiknya melalui Jelajahi regulasi.",
    );
    expect(researchStateMessage("unavailable")).toBe(
      "Sumber hukum sedang tidak bisa diakses. Coba lagi nanti atau buka pasal yang ingin ditanyakan.",
    );
  });

  it("keeps ChatAnswerMetadata backward compatible with optional reason and rejects removed current-fact", () => {
    const baseMessage = {
      id: "00000000-0000-4000-8000-000000000001",
      sessionId: "00000000-0000-4000-8000-000000000002",
      ownerId: "00000000-0000-4000-8000-000000000003",
      role: "assistant" as const,
      content: researchStateMessage("out-of-scope"),
      createdAt: "2026-12-08T12:00:00.000Z",
    };

    const withReason = chatMessageResponseSchema.safeParse({
      mode: "fallback",
      citations: [],
      reason: "out-of-scope",
      message: { ...baseMessage, mode: "fallback", citations: [], reason: "out-of-scope" },
    });
    const withoutReason = chatMessageResponseSchema.safeParse({
      mode: "fallback",
      citations: [],
      message: { ...baseMessage, mode: "fallback", citations: [] },
    });
    const removedReason = z.object({ reason: chatMessageResponseSchema.shape.reason }).safeParse({
      reason: "current-fact",
    });

    expect(withReason.success).toBe(true);
    expect(withoutReason.success).toBe(true);
    expect(removedReason.success).toBe(false);
  });

  it("does not let PHK history bypass scope classification for off-topic follow-ups", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const history = ["Bagaimana aturan PHK karena kinerja dan surat peringatan?"];

    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "off-topic", queries: [] },
    });
    const offTopic = await researchChat("Buatin kode React", history, new AbortController().signal);
    expect(offTopic).toEqual({ sources: [], state: "out-of-scope" });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("merges duplicate lawId readings, dedupes articles case-insensitively, and caps at 6", async () => {
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({
        ok: true,
        data: { scope: "legal", queries: ["informasi transaksi elektronik"] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          readings: [
            { lawId: 11, articles: ["1", "2a", "3"] },
            { lawId: 11, articles: ["2A", "4", "5", "6", "7"] },
          ],
        },
      });

    let capturedSelector = "";
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        id?: number;
        method?: string;
        params?: { name?: string; arguments?: { selector?: string } };
      };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [{ law_id: 11, citation: "UU 11/2008", law_title: "ITE" }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11", status: "berlaku" },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "read_law") {
        capturedSelector = body.params.arguments?.selector ?? "";
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11", status: "berlaku" },
            sections: [{ pasal_number: "1", content_text: "Teks Pasal 1" }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error("Unexpected MCP call");
    });
    vi.stubGlobal("fetch", fetchMock);

    getOfficialDocumentMock.mockResolvedValueOnce({
      state: "ready",
      document: { sources: [{ url: "https://peraturan.go.id/files/uu11.pdf", pages: 5 }] },
    });
    flattenArticlesMock.mockReturnValueOnce([
      { number: "1", anchor: "pasal-1", page: 1, text: "Pasal 1 Ketentuan Umum." },
    ]);

    const result = await researchChat("Apa isi UU ITE?", [], new AbortController().signal);

    expect(result.state).toBe("ready");
    expect(capturedSelector).toBe("pasal 1, pasal 2A, pasal 3, pasal 4, pasal 5, pasal 6");
  });

  it("returns unavailable when all read_law outcomes reject with non-429 McpFailure", async () => {
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({
        ok: true,
        data: { scope: "legal", queries: ["informasi transaksi elektronik"] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { readings: [{ lawId: 11, articles: ["27"] }] },
      });

    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string } };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [{ law_id: 11, citation: "UU 11/2008", law_title: "ITE" }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11", status: "berlaku" },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response("Service Unavailable", { status: 503 });
    });
    vi.stubGlobal("fetch", fetchMock);
    getOfficialDocumentMock.mockResolvedValueOnce({ state: "failed", reason: "no-source", sourceUrl: null });

    const result = await researchChat("Apa isi Pasal 27 UU ITE?", [], new AbortController().signal);

    expect(result).toEqual({ sources: [], state: "unavailable" });
  });

  it("maps HTTP 429/401/403 and JSON-RPC or isError token-rotation/rate-limit payloads to limited or unavailable", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      generateWithGeminiDetailedMock.mockResolvedValue({
        ok: true,
        data: { scope: "legal", queries: ["transaksi elektronik"] },
      });

      // 1) HTTP 429 JSON-RPC -32002 auth_retry_gate_open / replace_old_personal_access_token -> unavailable (and logs warning without token)
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
        jsonrpc: "2.0",
        error: {
          code: -32002,
          message: "Authentication retries temporarily paused.",
          data: {
            retry_after_seconds: 120,
            reason: "auth_retry_gate_open",
            recovery: { action: "replace_old_personal_access_token" },
          },
        },
      }), { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "120" } })));
      await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
        .resolves.toEqual({ sources: [], state: "unavailable" });
      expect(warnSpy).toHaveBeenCalled();
      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain("test-mcp-token");

      // 2) Ordinary HTTP 429 quota/rate-limit -> limited
      vi.stubGlobal("fetch", vi.fn(async () => new Response("Rate limit exceeded", { status: 429 })));
      await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
        .resolves.toEqual({ sources: [], state: "limited" });

      // 3) HTTP 401 / 403 -> unavailable
      vi.stubGlobal("fetch", vi.fn(async () => new Response("Unauthorized", { status: 401 })));
      await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
        .resolves.toEqual({ sources: [], state: "unavailable" });

      vi.stubGlobal("fetch", vi.fn(async () => new Response("Forbidden", { status: 403 })));
      await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
        .resolves.toEqual({ sources: [], state: "unavailable" });

      // 4) JSON-RPC error on HTTP 200 for token rotation -> unavailable
      vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string };
        if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
        if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          error: {
            code: -32001,
            message: "Token expired after precautionary security rotation.",
            data: { recovery: { action: "replace_old_personal_access_token" } },
          },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }));
      await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
        .resolves.toEqual({ sources: [], state: "unavailable" });

      // 5) Text-only and structured isError on read_law: 429 -> limited; 401/403 -> unavailable
      for (const [isErrorPayload, expectedState] of [
        [{ isError: true, content: [{ type: "text", text: "HTTP 429 rate limit exceeded" }] }, "limited"],
        [{ isError: true, content: [{ type: "text", text: "403 Forbidden" }] }, "unavailable"],
        [{ isError: true, content: [{ type: "text", text: "Unauthorized" }] }, "unavailable"],
        [{ isError: true, structuredContent: { status: 429, reason: "rate_limited" }, content: [{ type: "text", text: "Rate limit exceeded" }] }, "limited"],
        [{ isError: true, structuredContent: { status: 403, recovery: { action: "replace_old_personal_access_token" } }, content: [{ type: "text", text: "Forbidden" }] }, "unavailable"],
        [{ isError: true, content: [{ type: "text", text: "Upstream failure" }] }, "unavailable"],
      ] as const) {
        generateWithGeminiDetailedMock
          .mockResolvedValueOnce({ ok: true, data: { scope: "legal", queries: ["transaksi elektronik"] } })
          .mockResolvedValueOnce({ ok: true, data: { readings: [{ lawId: 11, articles: ["5"] }] } });

        vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
          const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string } };
          if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
          if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
          if (body.params?.name === "search_legal") {
            return new Response(JSON.stringify({
              jsonrpc: "2.0",
              id: body.id,
              result: mcpToolResult({ results: [{ law_id: 11, citation: "UU 11/2008", law_title: "ITE" }] }),
            }), { status: 200, headers: { "Content-Type": "application/json" } });
          }
          if (body.params?.name === "get_law_context") {
            return new Response(JSON.stringify({
              jsonrpc: "2.0",
              id: body.id,
              result: mcpToolResult({ law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11" } }),
            }), { status: 200, headers: { "Content-Type": "application/json" } });
          }
          return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: isErrorPayload }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }));
        getOfficialDocumentMock.mockResolvedValueOnce({ state: "failed", reason: "no-source", sourceUrl: null });

        await expect(researchChat("Apa isi Pasal 5 UU ITE?", [], new AbortController().signal))
          .resolves.toEqual({ sources: [], state: expectedState });
      }

      // 6) Explicit not-found (including "Pasal 429 tidak ditemukan") -> no-source; unknown JSON-RPC code -> unavailable
      for (const [responseFactory, expectedState] of [
        [
          (id?: number) => ({
            jsonrpc: "2.0",
            id,
            result: { isError: true, content: [{ type: "text", text: "Pasal 429 tidak ditemukan" }] },
          }),
          "no-source",
        ],
        [
          (id?: number) => ({
            jsonrpc: "2.0",
            id,
            result: { isError: true, content: [{ type: "text", text: "Article not found" }] },
          }),
          "no-source",
        ],
        [
          (id?: number) => ({
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: "Invalid article selector" },
          }),
          "no-source",
        ],
        [
          (id?: number) => ({
            jsonrpc: "2.0",
            id,
            error: { code: -32099, message: "Unknown MCP internal error" },
          }),
          "unavailable",
        ],
      ] as const) {
        generateWithGeminiDetailedMock
          .mockResolvedValueOnce({ ok: true, data: { scope: "legal", queries: ["uu ketenagakerjaan"] } })
          .mockResolvedValueOnce({ ok: true, data: { readings: [{ lawId: 11, articles: ["429"] }] } });

        vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
          const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string } };
          if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
          if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
          if (body.params?.name === "search_legal") {
            return new Response(JSON.stringify({
              jsonrpc: "2.0",
              id: body.id,
              result: mcpToolResult({ results: [{ law_id: 11, citation: "UU 11/2008", law_title: "ITE" }] }),
            }), { status: 200, headers: { "Content-Type": "application/json" } });
          }
          if (body.params?.name === "get_law_context") {
            return new Response(JSON.stringify({
              jsonrpc: "2.0",
              id: body.id,
              result: mcpToolResult({ law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11" } }),
            }), { status: 200, headers: { "Content-Type": "application/json" } });
          }
          return new Response(JSON.stringify(responseFactory(body.id)), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }));
        getOfficialDocumentMock.mockResolvedValueOnce({ state: "ready", document: { sources: [], nodes: [] } });

        await expect(researchChat("Apa isi Pasal 429?", [], new AbortController().signal))
          .resolves.toEqual({ sources: [], state: expectedState });
      }

      // 7) Unknown JSON-RPC error code on search_legal without data -> unavailable
      vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string };
        if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
        if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -32099, message: "Upstream error" },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }));
      await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
        .resolves.toEqual({ sources: [], state: "unavailable" });

      // 7) JSON-RPC -32002 with structured rate_limited reason -> limited
      vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string };
        if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
        if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -32002, message: "Rate limited", data: { reason: "rate_limited" } },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }));
      await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
        .resolves.toEqual({ sources: [], state: "limited" });
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("includes official closing/enactment block for questions about who enacted or signed a regulation", async () => {
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({
        ok: true,
        data: { scope: "legal", queries: ["UU 27 tahun 2026"] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { readings: [{ lawId: 272026, articles: [], includeClosing: true }] },
      });

    const calledTools: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string } };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name) calledTools.push(body.params.name);
      if (body.params?.name === "search_legal") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [{ law_id: 272026, citation: "UU 27/2026", law_title: "Pelindungan Ketenagakerjaan" }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: {
              law_id: 272026,
              citation: "UU 27/2026",
              frbr_uri: "/akn/id/act/uu/2026/27",
              status: "berlaku",
              source: { pdf_url: "https://peraturan.go.id/files/uu27-2026.pdf" },
            },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error("Unexpected MCP tool call: " + body.params?.name);
    }));

    getOfficialDocumentMock.mockResolvedValueOnce({
      state: "ready",
      document: {
        sources: [{ url: "https://jdih.kemnaker.go.id/asset/data_puu/2026uu027.pdf", pages: 100 }],
        nodes: [
          {
            id: "penutup",
            kind: "closing",
            label: null,
            heading: null,
            pageStart: 88,
            pageEnd: 88,
            children: [],
            lines: [
              { text: "- 88 -", indent: 0, align: "center", page: 88, furniture: "page-number" },
              { text: "Disahkan di Jakarta", indent: 0, align: "left", page: 88 },
              { text: "PRESIDEN REPUBLIK INDONESIA,", indent: 0, align: "center", page: 88 },
              { text: "ttd.", indent: 0, align: "center", page: 88 },
              { text: "PRABOWO SUBIANTO", indent: 0, align: "center", page: 88 },
            ],
          },
          {
            id: "penjelasan",
            kind: "elucidation",
            label: "PENJELASAN",
            heading: null,
            pageStart: 89,
            pageEnd: 100,
            lines: [],
            children: [
              {
                id: "penjelasan-penutup",
                kind: "closing",
                label: null,
                heading: null,
                pageStart: 100,
                pageEnd: 100,
                children: [],
                lines: [{ text: "TAMBAHAN LEMBARAN NEGARA", indent: 0, align: "left", page: 100 }],
              },
            ],
          },
        ],
      },
    });

    const result = await researchChat("UU 27/2026 disahkan oleh siapa?", [], new AbortController().signal);

    expect(calledTools).not.toContain("read_law");
    expect(result.state).toBe("ready");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({
      unitId: "akn/id/act/uu/2026/27#penutup",
      href: "/pasal/akn/id/act/uu/2026/27#penutup",
      label: "Pengesahan UU 27/2026",
      side: "after",
    });
    expect(result.sources[0].text).toContain("Disahkan di Jakarta");
    expect(result.sources[0].text).toContain("PRABOWO SUBIANTO");
    expect(result.sources[0].text).not.toContain("- 88 -");
  });

  it("activates UU 27/2026 heuristic for undated performance dismissal and skips it when a year is mentioned", async () => {
    // 1) Undated performance dismissal -> prioritizes UU 27/2026 articles without calling selectionPlan
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["pemutusan hubungan kerja"] },
    });

    let capturedSearchQueries: string[] = [];
    let capturedSelector = "";
    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        id?: number;
        method?: string;
        params?: { name?: string; arguments?: { query?: string; law?: unknown; selector?: string } };
      };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        capturedSearchQueries.push(String(body.params.arguments?.query ?? ""));
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({ results: [{ law_id: 132003, citation: "UU 13/2003", law_title: "Ketenagakerjaan" }] }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        const lawArg = body.params.arguments?.law;
        if (lawArg === "UU 27 tahun 2026" || lawArg === 272026) {
          return new Response(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: mcpToolResult({
              law: {
                law_id: 272026,
                citation: "UU 27/2026",
                frbr_uri: "/akn/id/act/uu/2026/27",
                status: "berlaku",
                promulgation: { tanggal_berlaku: "2026-07-01" },
              },
            }),
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { law_id: 132003, citation: "UU 13/2003", frbr_uri: "/akn/id/act/uu/2003/13", status: "diubah" },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "read_law") {
        capturedSelector = body.params.arguments?.selector ?? "";
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { law_id: 272026, citation: "UU 27/2026", frbr_uri: "/akn/id/act/uu/2026/27", status: "berlaku" },
            sections: [
              { pasal_number: "228", content_text: "Prosedur perundingan bipartit." },
              { pasal_number: "231", content_text: "Syarat PHK karena pelanggaran." },
            ],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error("Unexpected MCP call");
    }));
    getOfficialDocumentMock.mockResolvedValueOnce({
      state: "ready",
      document: { sources: [{ url: "https://jdih.kemnaker.go.id/asset/data_puu/2026uu027.pdf", pages: 100 }] },
    });
    flattenArticlesMock.mockReturnValueOnce([
      { number: "228", anchor: "pasal-228", page: 40, text: "Pasal 228 Perundingan bipartit wajib ditempuh." },
      { number: "231", anchor: "pasal-231", page: 41, text: "Pasal 231 PHK karena kinerja didahului surat peringatan." },
    ]);

    const undated = await researchChat(
      "Saya di-PHK karena kinerja dan sudah dapat surat peringatan, bagaimana aturannya?",
      [],
      new AbortController().signal,
    );

    expect(undated.state).toBe("ready");
    expect(capturedSearchQueries).toContain("uu 27 tahun 2026");
    expect(generateWithGeminiDetailedMock).toHaveBeenCalledTimes(1);
    expect(capturedSelector).toBe("pasal 228, pasal 231, pasal 244, pasal 310, pasal 311, pasal 313");
    expect(undated.sources.map((s) => s.label)).toEqual(["Pasal 228 UU 27/2026", "Pasal 231 UU 27/2026"]);

    // 2) Dated PHK case mentioning a year -> skips heuristic and uses selectionPlan
    vi.clearAllMocks();
    capturedSearchQueries = [];
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({
        ok: true,
        data: { scope: "legal", queries: ["phk tahun 2020"] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { readings: [{ lawId: 132003, articles: ["151"] }] },
      });
    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        id?: number;
        method?: string;
        params?: { name?: string; arguments?: { query?: string } };
      };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        capturedSearchQueries.push(String(body.params.arguments?.query ?? ""));
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({ results: [{ law_id: 132003, citation: "UU 13/2003", law_title: "Ketenagakerjaan" }] }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { law_id: 132003, citation: "UU 13/2003", frbr_uri: "/akn/id/act/uu/2003/13", status: "diubah" },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: mcpToolResult({
          law: { law_id: 132003, citation: "UU 13/2003", frbr_uri: "/akn/id/act/uu/2003/13" },
          sections: [{ pasal_number: "151", content_text: "Pasal 151." }],
        }),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    getOfficialDocumentMock.mockResolvedValueOnce({
      state: "ready",
      document: { sources: [{ url: "https://peraturan.go.id/files/uu13-2003.pdf", pages: 60 }] },
    });
    flattenArticlesMock.mockReturnValueOnce([
      { number: "151", anchor: "pasal-151", page: 20, text: "Pasal 151 Pengusaha dan pekerja mengusahakan agar tidak terjadi PHK." },
    ]);

    const dated = await researchChat(
      "Saya di-PHK tahun 2020 karena kinerja dan surat peringatan, bagaimana aturannya?",
      [],
      new AbortController().signal,
    );

    expect(dated.state).toBe("ready");
    expect(capturedSearchQueries).toEqual(["phk tahun 2020"]);
    expect(generateWithGeminiDetailedMock).toHaveBeenCalledTimes(2);
  });

  it("forwards requestSignal and shared deadline budget to Gemini planning calls", async () => {
    const controller = new AbortController();
    generateWithGeminiDetailedMock.mockResolvedValueOnce({ ok: true, data: { scope: "off-topic", queries: [] } });

    await researchChat("Resep nasi goreng?", [], controller.signal, { deadlineMs: Date.now() + 20_000 });

    expect(generateWithGeminiDetailedMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(String),
      expect.anything(),
      expect.objectContaining({
        maxRetries: 1,
        signal: expect.any(AbortSignal),
      }),
    );
    const forwardedSignal = generateWithGeminiDetailedMock.mock.calls[0][3].signal as AbortSignal;
    expect(forwardedSignal.aborted).toBe(false);
    controller.abort();
    expect(forwardedSignal.aborted).toBe(true);
  });

  it("aborts slow getOfficialDocument calls deterministically under fake timers when shared deadline expires", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T00:00:00Z"));
    try {
      generateWithGeminiDetailedMock
        .mockResolvedValueOnce({ ok: true, data: { scope: "legal", queries: ["informasi transaksi elektronik"] } })
        .mockResolvedValueOnce({ ok: true, data: { readings: [{ lawId: 11, articles: ["27"] }] } });

      vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string } };
        if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
        if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
        if (body.params?.name === "search_legal") {
          return new Response(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: mcpToolResult({ results: [{ law_id: 11, citation: "UU 11/2008", law_title: "ITE" }] }),
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (body.params?.name === "get_law_context") {
          return new Response(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: mcpToolResult({ law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11" } }),
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11" },
            sections: [{ pasal_number: "27", content_text: "Teks Pasal 27." }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }));

      let markOfficialStarted!: () => void;
      const officialStarted = new Promise<void>((resolve) => { markOfficialStarted = resolve; });
      getOfficialDocumentMock.mockImplementationOnce(() => {
        markOfficialStarted();
        return new Promise(() => {});
      });

      const resultPromise = researchChat(
        "Apa isi Pasal 27 UU ITE?",
        [],
        new AbortController().signal,
        { deadlineMs: Date.now() + 50 },
      );

      await officialStarted;
      await vi.advanceTimersByTimeAsync(60);

      await expect(resultPromise).resolves.toEqual({ sources: [], state: "unavailable" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("handles already-aborted signal in raceWithAbort without unhandled rejections", async () => {
    const controller = new AbortController();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    try {
      generateWithGeminiDetailedMock
        .mockResolvedValueOnce({ ok: true, data: { scope: "legal", queries: ["informasi transaksi elektronik"] } })
        .mockResolvedValueOnce({ ok: true, data: { readings: [{ lawId: 11, articles: ["27"] }] } });

      vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as { id?: number; method?: string; params?: { name?: string } };
        if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
        if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
        if (body.params?.name === "search_legal") {
          return new Response(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: mcpToolResult({ results: [{ law_id: 11, citation: "UU 11/2008", law_title: "ITE" }] }),
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (body.params?.name === "get_law_context") {
          return new Response(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: mcpToolResult({ law: { law_id: 11, citation: "UU 11/2008", frbr_uri: "/akn/id/act/uu/2008/11" } }),
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Promise<Response>(() => {});
      }));

      getOfficialDocumentMock.mockImplementationOnce(() => {
        controller.abort();
        return Promise.reject(new Error("late official document failure"));
      });

      const result = await researchChat("Apa isi Pasal 27 UU ITE?", [], controller.signal);
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(result).toEqual({ sources: [], state: "unavailable" });
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("maps HTTP 404/400/422 to unavailable on initialize, notifications, and expired MCP sessions, and no-source only on tools/call", async () => {
    // 1) initialize HTTP 404 -> unavailable
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["transaksi elektronik"] },
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Not Found", { status: 404 })));
    await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
      .resolves.toEqual({ sources: [], state: "unavailable" });

    // 2) notifications/initialized HTTP 400 -> unavailable
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["transaksi elektronik"] },
    });
    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { method?: string };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      return new Response("Bad Request", { status: 400 });
    }));
    await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
      .resolves.toEqual({ sources: [], state: "unavailable" });

    // 3) Expired session: 404 with Mcp-Session-Id on tools/call -> unavailable
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["transaksi elektronik"] },
    });
    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { method?: string };
      if (body.method === "initialize") {
        return mcpResponse({ protocolVersion: "2025-03-26" }, 200, { "mcp-session-id": "sess-expired" });
      }
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      return new Response("Session expired", { status: 404 });
    }));
    await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
      .resolves.toEqual({ sources: [], state: "unavailable" });

    // 4) tools/call HTTP 404 without Mcp-Session-Id -> no-source
    generateWithGeminiDetailedMock.mockResolvedValueOnce({
      ok: true,
      data: { scope: "legal", queries: ["transaksi elektronik"] },
    });
    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { method?: string };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      return new Response("Not found", { status: 404 });
    }));
    await expect(researchChat("Apa syarat transaksi?", [], new AbortController().signal))
      .resolves.toEqual({ sources: [], state: "no-source" });
  });

  it("never leaks PII/free words in deterministic queries and applies strict off-topic heuristics", () => {
    const piiSentences = [
      "Pak Santoso dari PT Maju Jaya di Jl. Merdeka Bandung memecat saya tanpa surat peringatan",
      "Nama saya Budi Hartono NIK 3201123456789012 tinggal di Jl. Melati Jakarta menanyakan PHK",
      "Email saya budi@gmail.com, saya tertipu di marketplace",
    ];
    for (const sentence of piiSentences) {
      const queries = buildDeterministicQueries(sentence);
      expect(queries.length).toBeGreaterThan(0);
      const joined = queries.join(" ");
      for (const pii of ["santoso", "maju", "jaya", "merdeka", "bandung", "budi", "hartono", "3201123456789012", "melati", "jakarta", "gmail"]) {
        expect(joined).not.toContain(pii);
      }
    }

    for (const legalWithAmbiguousWords of [
      "Apa komponen upah menurut aturan ketenagakerjaan",
      "Bagaimana program jaminan pensiun BPJS",
      "Apa itu kode etik advokat",
      "Apa itu program legislasi nasional",
      "Bagaimana aturan liga sepak bola profesional",
    ]) {
      expect(isDeterministicOffTopic(legalWithAmbiguousWords)).toBe(false);
    }

    for (const strongOffTopic of [
      "Buatin kode React tombol login",
      "Resep nasi goreng",
      "17 x 23",
      "Siapa juara Piala Dunia 2022?",
    ]) {
      expect(isDeterministicOffTopic(strongOffTopic)).toBe(true);
    }
  });

  it("does not fabricate akn/id/act/law/ID paths or default Pasal 1-5 when search lacks article hints", async () => {
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({ ok: true, data: { scope: "legal", queries: ["ketentuan umum"] } })
      .mockResolvedValueOnce({ ok: false, reason: "ai-unavailable" });

    let readCalled = false;
    vi.stubGlobal("fetch", vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { method?: string; id?: number; params?: { name?: string } };
      if (body.method === "initialize") return mcpResponse({ protocolVersion: "2025-03-26" });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.params?.name === "search_legal") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            results: [{ law_id: 9988, citation: "ATURAN-KHUSUS", law_title: "Aturan Khusus" }],
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (body.params?.name === "get_law_context") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: mcpToolResult({
            law: {
              law_id: 9988,
              citation: "ATURAN-KHUSUS",
              law_url: "https://pasal.id/dokumen-khusus",
              status: "berlaku",
            },
          }),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      readCalled = true;
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: mcpToolResult({
          law: { law_id: 9988, citation: "ATURAN-KHUSUS" },
          sections: [{ pasal_number: "9", content_text: "Teks Pasal 9." }],
        }),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));

    // 1) Without article hints in search_legal/snippet/outline_top, does NOT force Pasal 1-5
    const noHints = await researchChat("Bagaimana ketentuannya?", [], new AbortController().signal);
    expect(readCalled).toBe(false);
    expect(noHints).toEqual({ sources: [], state: "no-source" });

    // 2) With explicit article in question and unmapped citation, uses pasal.id link (never akn/id/act/law/ID)
    generateWithGeminiDetailedMock
      .mockResolvedValueOnce({ ok: true, data: { scope: "legal", queries: ["aturan khusus"] } })
      .mockResolvedValueOnce({ ok: true, data: { readings: [{ lawId: 9988, articles: ["9"] }] } });
    const withArticle = await researchChat("Apa isi Pasal 9?", [], new AbortController().signal);
    expect(withArticle.state).toBe("ready");
    expect(withArticle.sources[0].unitId).toBe("pasal-9988-9");
    expect(withArticle.sources[0].unitId).not.toContain("akn/id/act/law/");
    expect(withArticle.sources[0].href).toBe("https://pasal.id/dokumen-khusus#pasal-9");
  });

  describe("regional citations, topic articles and follow-ups", () => {
    function cachedLibrary(library: Record<string, { number: string; anchor: string; text: string }[]>) {
      readCachedDocumentMock.mockImplementation(async (path: string) =>
        library[path] ? { state: "ready", document: { id: path, nodes: [] } } : undefined);
      flattenArticlesMock.mockImplementation((document: { id: string }) => library[document.id] ?? []);
    }

    it("keeps the region of Perda/Perbup/Perwali citations", () => {
      expect(buildDeterministicQueries("Pajak apa yang diatur Perda Kabupaten Nunukan Nomor 1 Tahun 2024?"))
        .toContain("perda-kab-nunukan 1 tahun 2024");
      expect(buildDeterministicQueries("perwali kota salatiga nomor 11 tahun 2026 isinya apa"))
        .toEqual(["perwali-kota-salatiga 11 tahun 2026"]);
      expect(buildDeterministicQueries("Perda Provinsi Jawa Timur No. 8/2024"))
        .toContain("perda-prov-jawa-timur 8 tahun 2024");
      expect(buildDeterministicQueries("Peraturan Bupati Kab. Tana Tidung Nomor 11 Tahun 2023"))
        .toContain("perbup-kab-tana-tidung 11 tahun 2023");
      expect(buildDeterministicQueries("Perda 3/2020 tentang retribusi")).toContain("perda 3 tahun 2020");
    });

    it("reads a regional Perda from its region FRBR in the cache", async () => {
      delete process.env.PASAL_MCP_TOKEN;
      cachedLibrary({
        "akn/id/act/perda-kab-nunukan/2024/1": [
          { number: "1", anchor: "pasal-1", text: "Dalam Peraturan Daerah ini yang dimaksud dengan Daerah adalah Kabupaten Nunukan." },
          { number: "2", anchor: "pasal-2", text: "Jenis Pajak yang dipungut oleh Pemerintah Daerah terdiri atas: a. PBB-P2; b. BPHTB; c. PBJT; d. Pajak Reklame." },
        ],
      });
      const result = await researchChat("pajak daerah apa saja yang diatur Perda Kabupaten Nunukan Nomor 1 Tahun 2024?", [], new AbortController().signal);
      expect(result.state).toBe("ready");
      expect(readCachedDocumentMock).toHaveBeenCalledWith("akn/id/act/perda-kab-nunukan/2024/1");
      expect(result.sources[0].unitId).toBe("akn/id/act/perda-kab-nunukan/2024/1#pasal-2");
      expect(result.sources[0].label).toBe("Pasal 2 PERDA Kabupaten Nunukan 1/2024");
    });

    it("answers PKWT duration from the governing articles without MCP or Gemini", async () => {
      delete process.env.PASAL_MCP_TOKEN;
      cachedLibrary({
        "akn/id/act/uu/2026/27": [
          { number: "73", anchor: "pasal-73", text: "Perjanjian Kerja dibuat secara tertulis atau lisan." },
          { number: "82", anchor: "pasal-82", text: "(2) Jangka waktu ditentukan paling lama 2 (dua) tahun dan hanya dapat diperpanjang 2 (dua) kali." },
          { number: "310", anchor: "pasal-310", text: "Peraturan pelaksanaan dinyatakan masih tetap berlaku sepanjang tidak bertentangan." },
        ],
        "akn/id/act/pp/2021/35": [
          { number: "8", anchor: "pasal-8", text: "(1) PKWT berdasarkan jangka waktu dapat dibuat untuk paling lama 5 (lima) tahun." },
        ],
      });
      const result = await researchChat("berapa lama PKWT paling lama?", [], new AbortController().signal);
      expect(result.state).toBe("ready");
      expect(result.sources.map((source) => source.unitId).sort()).toEqual([
        "akn/id/act/pp/2021/35#pasal-8", "akn/id/act/uu/2026/27#pasal-310", "akn/id/act/uu/2026/27#pasal-82",
      ]);
      expect(generateWithGeminiDetailedMock).not.toHaveBeenCalled();
    });

    it("keeps the previous answer's penalty article and adds the recidivism rules on a follow-up", async () => {
      delete process.env.PASAL_MCP_TOKEN;
      cachedLibrary({
        "akn/id/act/uu/2024/1": [
          { number: "27A", anchor: "pasal-i-angka-9-pasal-27a", text: "Setiap Orang dengan sengaja menyerang kehormatan atau nama baik orang lain." },
          { number: "45", anchor: "pasal-i-angka-16-pasal-45", text: "(4) menyerang kehormatan atau nama baik orang lain dipidana dengan pidana penjara paling lama 2 (dua) tahun." },
        ],
        "akn/id/act/uu/2023/1": [
          { number: "23", anchor: "pasal-23", text: "(1) Pengulangan Tindak Pidana terjadi jika Setiap Orang melakukan Tindak Pidana kembali dalam waktu 5 (lima) tahun. (2) pidana penjara 4 (empat) tahun atau lebih." },
          { number: "58", anchor: "pasal-58", text: "Faktor yang memperberat pidana meliputi: c. pengulangan Tindak Pidana." },
          { number: "59", anchor: "pasal-59", text: "Pemberatan dapat ditambah paling banyak 1/3 (satu per tiga) dari maksimum ancaman pidana." },
          { number: "79", anchor: "pasal-79", text: "(1) Pidana denda paling banyak ditetapkan berdasarkan: c. kategori III, Rp50.000.000,00." },
          { number: "100", anchor: "pasal-100", text: "Pidana mati diancamkan secara alternatif." },
        ],
      });
      const result = await researchChat(
        "kalau pelakunya mengulang perbuatan itu, ancaman pidananya jadi berapa?",
        ["apa sanksi pencemaran nama baik di UU ITE terbaru?"],
        new AbortController().signal,
        { previousCitations: ["akn/id/act/uu/2024/1#pasal-i-angka-16-pasal-45", "pasal-9988-9"] },
      );
      expect(result.state).toBe("ready");
      expect(result.sources.map((source) => source.unitId).sort()).toEqual([
        "akn/id/act/uu/2023/1#pasal-23", "akn/id/act/uu/2023/1#pasal-58", "akn/id/act/uu/2023/1#pasal-59", "akn/id/act/uu/2023/1#pasal-79",
        "akn/id/act/uu/2024/1#pasal-i-angka-16-pasal-45",
      ]);
    });

    it("does not carry previous citations into an unrelated or explicit question", async () => {
      delete process.env.PASAL_MCP_TOKEN;
      cachedLibrary({ "akn/id/act/uu/2024/1": [{ number: "45", anchor: "pasal-45", text: "Pidana penjara." }] });
      await researchChat("Apa isi UU 15/2019?", ["sanksi ITE?"], new AbortController().signal,
        { previousCitations: ["akn/id/act/uu/2024/1#pasal-45"] });
      expect(readCachedDocumentMock).not.toHaveBeenCalledWith("akn/id/act/uu/2024/1");
    });
  });
});

