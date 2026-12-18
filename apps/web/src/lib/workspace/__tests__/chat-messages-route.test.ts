import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  resolveChatContextMock,
  researchChatMock,
  generateGroundedMock,
  generateWithGeminiDetailedMock,
  dbSelectQueue,
  dbExecuteMock,
} = vi.hoisted(() => ({
  resolveChatContextMock: vi.fn(),
  researchChatMock: vi.fn(),
  generateGroundedMock: vi.fn(),
  generateWithGeminiDetailedMock: vi.fn(),
  dbSelectQueue: [] as unknown[][],
  dbExecuteMock: vi.fn(),
}));

const ownerId = "00000000-0000-4000-8000-000000000001";
const sessionId = "00000000-0000-4000-8000-000000000002";

vi.mock("@/db/schema", () => ({
  chatMessages: { id: "id", ownerId: "ownerId", sessionId: "sessionId", role: "role", content: "content", createdAt: "createdAt" },
  chatSessions: { id: "id", ownerId: "ownerId", updatedAt: "updatedAt" },
}));

vi.mock("@/lib/workspace/http", () => ({
  parseJson: async (request: Request) => request.json(),
  workspaceError: (code: string, status: number) => Response.json({ code }, { status }),
  workspaceJson: (body: unknown, status = 200) => Response.json(body, { status }),
  withUser: (
    _request: Request,
    handler: (db: unknown, userId: string) => Promise<Response>,
  ) => {
    const db = {
      select: () => ({
        from: () => {
          const chain = {
            where: () => chain,
            orderBy: () => chain,
            limit: () => Promise.resolve(dbSelectQueue.shift() ?? []),
            then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) =>
              Promise.resolve(dbSelectQueue.shift() ?? []).then(resolve, reject),
          };
          return chain;
        },
      }),
      execute: dbExecuteMock,
    };
    return handler(db, ownerId);
  },
}));

vi.mock("@/lib/workspace/storage", () => ({
  serializeChatMessage: (row: { id: string; sessionId: string; ownerId: string; role: string; content: string; answer?: Record<string, unknown>; createdAt: Date }) => ({
    id: row.id,
    sessionId: row.sessionId,
    ownerId: row.ownerId,
    role: row.role,
    content: row.content,
    ...(row.answer ?? {}),
    createdAt: row.createdAt.toISOString(),
  }),
}));

vi.mock("@/lib/workspace/contract", async () => vi.importActual("../contract"));

vi.mock("@/lib/workspace/chat", () => ({
  resolveChatContext: resolveChatContextMock,
}));

vi.mock("@/lib/workspace/chat-research", async () => {
  const actual = await vi.importActual<typeof import("../chat-research")>("../chat-research");
  return {
    ...actual,
    researchChat: researchChatMock,
  };
});

vi.mock("@/lib/ai", async () => {
  const actual = await vi.importActual<typeof import("../../ai")>("../../ai");
  return {
    ...actual,
    generateGrounded: generateGroundedMock,
    generateWithGeminiDetailed: generateWithGeminiDetailedMock,
  };
});

import { POST } from "../../../app/api/chat/sessions/[id]/messages/route";

describe("POST /api/chat/sessions/[id]/messages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dbSelectQueue.length = 0;
    dbExecuteMock.mockResolvedValue(undefined);
  });

  function makeRequest(content: string) {
    return new Request(`http://localhost/api/chat/sessions/${sessionId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    });
  }

  function queueSavedMessage(content: string, metadata: Record<string, unknown>) {
    dbSelectQueue.push([{
      id: "00000000-0000-4000-8000-000000000003",
      sessionId,
      ownerId,
      role: "assistant",
      content,
      answer: metadata,
      createdAt: new Date("2026-12-09T00:00:00.000Z"),
    }]);
  }

  it("welcomes a greeting without querying legal sources or calling Gemini", async () => {
    dbSelectQueue.push([{ id: sessionId, ownerId, context: { kind: "general" } }]);
    queueSavedMessage("Halo! Aku Juris.", { mode: "fallback", citations: [] });
    const response = await POST(makeRequest("halo"), { params: Promise.resolve({ id: sessionId }) });
    expect(response.status).toBe(200);
    expect(researchChatMock).not.toHaveBeenCalled();
    expect(generateWithGeminiDetailedMock).not.toHaveBeenCalled();
    const stored = JSON.stringify(dbExecuteMock.mock.calls[0]);
    expect(stored).toContain("Kamu tidak harus tahu nomor pasalnya dulu");
  });

  it("restores legacy 200 fallback on article session when resolveChatContext returns <500 without querying history", async () => {
    dbSelectQueue.push([{
      id: sessionId,
      ownerId,
      title: "Pasal 27 UU ITE",
      context: { kind: "article", href: "/regulasi/akn/id/act/uu/2008/11#pasal-27", articleId: "akn/id/act/uu/2008/11#pasal-27" },
    }]);
    queueSavedMessage("Konteks yang dipilih sedang tidak tersedia.", { mode: "fallback", citations: [] });
    resolveChatContextMock.mockResolvedValueOnce(Response.json({ code: "not_found" }, { status: 404 }));

    const response = await POST(makeRequest("Apa maksud pasal ini?"), { params: Promise.resolve({ id: sessionId }) });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.mode).toBe("fallback");
    expect(body.citations).toEqual([]);
    expect(body.reason).toBeUndefined();
    expect(researchChatMock).not.toHaveBeenCalled();
    expect(dbSelectQueue).toHaveLength(0);
    expect(dbExecuteMock).toHaveBeenCalledTimes(1);
    const executedQuery = JSON.stringify(dbExecuteMock.mock.calls[0]);
    expect(executedQuery).toContain("Konteks yang dipilih sedang tidak tersedia.");
  });

  it("keeps legacy answer format and avoids officeholder caveats on article sessions", async () => {
    dbSelectQueue.push([{
      id: sessionId,
      ownerId,
      title: "Pasal 4 UUD 1945",
      context: { kind: "article", href: "/regulasi/akn/id/act/uud/1945/0#pasal-4", articleId: "akn/id/act/uud/1945/0#pasal-4" },
    }]);
    queueSavedMessage("Presiden memegang kekuasaan pemerintahan.", { mode: "ai", citations: [] });
    resolveChatContextMock.mockResolvedValueOnce({
      title: "Pasal 4 UUD 1945",
      sources: [{
        unitId: "akn/id/act/uud/1945/0#pasal-4",
        label: "Pasal 4 UUD 1945",
        href: "/regulasi/akn/id/act/uud/1945/0#pasal-4",
        side: "after",
        text: "Presiden Republik Indonesia memegang kekuasaan pemerintahan menurut Undang-Undang Dasar.",
      }],
    });
    generateGroundedMock.mockResolvedValueOnce({
      answer: "Presiden memegang kekuasaan pemerintahan menurut UUD 1945 [1].",
      evidence: [{ source: 0, quote: "Presiden Republik Indonesia memegang kekuasaan pemerintahan" }],
    });

    const response = await POST(
      makeRequest("Siapa presiden sekarang menurut pasal ini?"),
      { params: Promise.resolve({ id: sessionId }) },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.mode).toBe("ai");
    expect(body.citations).toHaveLength(1);
    const savedAnswer = JSON.stringify(dbExecuteMock.mock.calls[0]);
    expect(savedAnswer).toContain("Presiden memegang kekuasaan pemerintahan menurut UUD 1945.");
    expect(savedAnswer).not.toContain("## Jawaban singkat");
    expect(savedAnswer).not.toContain("tidak memastikan apakah pejabat");
    expect(savedAnswer).not.toContain("[1]");
  });

  it("returns ai-limited with fallback source summary when Gemini returns 429 on general session final synthesis", async () => {
    dbSelectQueue.push([{
      id: sessionId,
      ownerId,
      title: "Tanya Juris",
      context: { kind: "general" },
    }]);
    dbSelectQueue.push([]); // history query
    queueSavedMessage("fallback", { mode: "fallback", citations: [], reason: "ai-limited" });

    researchChatMock.mockResolvedValueOnce({
      state: "ready",
      sources: [{
        unitId: "akn/id/act/uu/2026/27#pasal-228",
        label: "Pasal 228 UU 27/2026",
        href: "https://jdih.kemnaker.go.id/asset/data_puu/2026uu027.pdf#page=40",
        side: "after",
        text: "Pengusaha dan pekerja wajib menempuh perundingan bipartit.",
      }],
    });
    generateWithGeminiDetailedMock.mockResolvedValueOnce({ ok: false, reason: "ai-limited" });

    const req = makeRequest("Bagaimana prosedur PHK?");
    const response = await POST(req, { params: Promise.resolve({ id: sessionId }) });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.mode).toBe("fallback");
    expect(body.reason).toBe("ai-limited");
    expect(body.citations).toHaveLength(1);
    expect(researchChatMock).toHaveBeenCalledWith(
      "Bagaimana prosedur PHK?",
      [],
      req.signal,
      expect.objectContaining({ deadlineMs: expect.any(Number) }),
    );
    expect(generateWithGeminiDetailedMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(String),
      expect.anything(),
      expect.objectContaining({ signal: req.signal, maxRetries: 1 }),
    );
    const savedAnswer = JSON.stringify(dbExecuteMock.mock.calls[0]);
    expect(savedAnswer).toContain("Berikut aturan yang relevan dengan pertanyaanmu");
    expect(savedAnswer).toContain("perundingan bipartit");
    expect(savedAnswer).not.toMatch(/\bgagal\b|\berror\b/i);
  });

  it("restores legacy comparison fallback with diff summary when Gemini fails", async () => {
    dbSelectQueue.push([{
      id: sessionId,
      ownerId,
      title: "Perbandingan Pasal 1",
      context: { kind: "comparison", comparisonId: "00000000-0000-4000-8000-000000000009" },
    }]);
    queueSavedMessage("fallback", { mode: "fallback", citations: [] });
    resolveChatContextMock.mockResolvedValueOnce({
      title: "Pasal 1",
      sources: [
        { unitId: "u1", label: "Pasal 1", href: "/bandingkan/1", side: "before", text: "Setiap orang dilarang merusak." },
        { unitId: "u1", label: "Pasal 1", href: "/bandingkan/1", side: "after", text: "Setiap orang wajib menjaga." },
      ],
    });
    generateGroundedMock.mockResolvedValueOnce(undefined);

    const response = await POST(makeRequest("Apa perubahannya?"), { params: Promise.resolve({ id: sessionId }) });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.mode).toBe("fallback");
    expect(body.reason).toBeUndefined();
    expect(body.citations).toHaveLength(2);
    expect(dbSelectQueue).toHaveLength(0);
    const savedAnswer = JSON.stringify(dbExecuteMock.mock.calls[0]);
    expect(savedAnswer).toContain("Sebelumnya:");
    expect(savedAnswer).toContain("Setiap orang dilarang merusak.");
    expect(savedAnswer).toContain("Sekarang:");
    expect(savedAnswer).toContain("Setiap orang wajib menjaga.");
  });

  it("passes the latest answer's citations and only user turns as history to research", async () => {
    dbSelectQueue.push([{ id: sessionId, ownerId, title: "Tanya Juris", context: { kind: "general" } }]);
    dbSelectQueue.push([
      { role: "assistant", content: "Pidana penjara paling lama 2 tahun.", answer: { mode: "ai", citations: [{ unitId: "akn/id/act/uu/2024/1#pasal-i-angka-16-pasal-45" }] } },
      { role: "user", content: "apa sanksi pencemaran nama baik di UU ITE terbaru?", answer: null },
    ]);
    queueSavedMessage("fallback", { mode: "fallback", citations: [], reason: "no-source" });
    researchChatMock.mockResolvedValueOnce({ state: "no-source", sources: [] });
    const req = makeRequest("kalau pelakunya mengulang, ancamannya berapa?");
    await POST(req, { params: Promise.resolve({ id: sessionId }) });
    expect(researchChatMock).toHaveBeenCalledWith(
      "kalau pelakunya mengulang, ancamannya berapa?",
      ["apa sanksi pencemaran nama baik di UU ITE terbaru?"],
      req.signal,
      expect.objectContaining({ previousCitations: ["akn/id/act/uu/2024/1#pasal-i-angka-16-pasal-45"] }),
    );
  });
});

