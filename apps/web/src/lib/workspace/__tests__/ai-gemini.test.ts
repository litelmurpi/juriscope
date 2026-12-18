import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

const { generateObjectMock } = vi.hoisted(() => ({
  generateObjectMock: vi.fn(),
}));

vi.mock("ai", () => ({
  generateObject: generateObjectMock,
}));

vi.mock("@ai-sdk/google", () => ({
  createGoogleGenerativeAI: () => (modelId: string) => ({ modelId }),
}));

import {
  buildChatReply, filterLatestClosingSources, formatIndonesianDate, generateGrounded, generateWithGemini,
  generateWithGeminiDetailed, getGeminiModelChain, isOfficeholderQuestion, parseIndonesianEnactmentDate,
  readingNotice, registerCitation, selectRelevantExcerpt, stripModelCitationMarkers,
} from "../../ai";
import { hasFallbackSourceSummary, shouldShowAssistantActions } from "../contract";

const sampleSchema = z.object({ ok: z.boolean() });

describe("generateWithGeminiDetailed & generateWithGemini", () => {
  const originalKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "dummy-test-key";
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
    if (originalKey === undefined) {
      delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    } else {
      process.env.GOOGLE_GENERATIVE_AI_API_KEY = originalKey;
    }
  });

  it("reserves backup time when the primary consumes its entire budget", async () => {
    vi.useFakeTimers();
    try {
      // Node's native AbortSignal.timeout uses real timers; reject the first attempt at its allotted deadline.
      generateObjectMock.mockReset().mockImplementationOnce(() => new Promise((_resolve, reject) => {
        setTimeout(() => reject(Object.assign(new Error("timeout"), { name: "TimeoutError" })), 12000);
      })).mockResolvedValueOnce({ object: { ok: true } });
      const result = generateWithGeminiDetailed(sampleSchema, "sys", {}, { timeoutMs: 24000, attemptTimeoutMs: 12000, maxRetries: 1 });
      await vi.advanceTimersByTimeAsync(12000);
      expect(await result).toEqual({ ok: true, data: { ok: true } });
      expect(generateObjectMock).toHaveBeenCalledTimes(2);
      expect(generateObjectMock.mock.calls[1][0].model.modelId).toBe("gemini-3.1-flash-lite");
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns ai-unavailable without calling SDK when API key is missing", async () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;

    const result = await generateWithGeminiDetailed(sampleSchema, "sys", { question: "halo" });

    expect(result).toEqual({ ok: false, reason: "ai-unavailable" });
    expect(generateObjectMock).not.toHaveBeenCalled();
  });

  it("returns ai-limited on direct HTTP 429 error across models", async () => {
    const error = Object.assign(new Error("Too many requests"), { name: "AI_APICallError", statusCode: 429 });
    generateObjectMock.mockRejectedValue(error);

    const result = await generateWithGeminiDetailed(sampleSchema, "sys", { question: "rahasia pertanyaan" });

    expect(result).toEqual({ ok: false, reason: "ai-limited" });
    expect(warnSpy).toHaveBeenCalled();
    const logged = JSON.stringify(warnSpy.mock.calls[0]);
    expect(logged).not.toContain("rahasia pertanyaan");
    expect(logged).not.toContain("dummy-test-key");
  });

  it("returns ai-limited when 429 APICallError is wrapped inside RetryError", async () => {
    const inner = Object.assign(new Error("Quota exceeded"), { name: "AI_APICallError", statusCode: 429 });
    const retryError = Object.assign(new Error("Failed after 2 attempts"), {
      name: "AI_RetryError",
      lastError: inner,
      errors: [inner],
    });
    generateObjectMock.mockRejectedValue(retryError);

    const result = await generateWithGeminiDetailed(sampleSchema, "sys", { question: "uji" });

    expect(result).toEqual({ ok: false, reason: "ai-limited" });
  });

  it.each([
    ["404 Not Found", Object.assign(new Error("Model not found"), { name: "AI_APICallError", statusCode: 404 })],
    ["503 Service Unavailable", Object.assign(new Error("Unavailable"), { name: "AI_APICallError", statusCode: 503 })],
    ["TimeoutError", Object.assign(new Error("The operation timed out"), { name: "TimeoutError" })],
  ])("returns ai-unavailable when all attempts fail with %s", async (_label, err) => {
    generateObjectMock.mockRejectedValue(err);

    const result = await generateWithGeminiDetailed(sampleSchema, "sys", { question: "uji" }, { maxRetries: 0 });

    expect(result).toEqual({ ok: false, reason: "ai-unavailable" });
  });

  it("retries transient 503 errors on the primary model and succeeds", async () => {
    const err503 = Object.assign(new Error("Service Unavailable"), { name: "AI_APICallError", statusCode: 503 });
    generateObjectMock
      .mockRejectedValueOnce(err503)
      .mockResolvedValueOnce({ object: { ok: true } });

    const result = await generateWithGeminiDetailed(sampleSchema, "sys", { question: "uji" }, { maxRetries: 1 });

    expect(result).toEqual({ ok: true, data: { ok: true } });
    expect(generateObjectMock).toHaveBeenCalledTimes(2);
    expect(generateObjectMock.mock.calls[0][0].model.modelId).toBe("gemini-3.5-flash-lite");
    expect(generateObjectMock.mock.calls[1][0].model.modelId).toBe("gemini-3.5-flash-lite");
  });

  it("falls back to verified backup model when primary model fails", async () => {
    const errNoObj = Object.assign(new Error("No object generated"), { name: "AI_NoObjectGeneratedError" });
    generateObjectMock
      .mockRejectedValueOnce(errNoObj)
      .mockRejectedValueOnce(errNoObj)
      .mockResolvedValueOnce({ object: { ok: true } });

    const result = await generateWithGeminiDetailed(sampleSchema, "sys", { question: "uji" }, { maxRetries: 1 });

    expect(result).toEqual({ ok: true, data: { ok: true } });
    expect(generateObjectMock).toHaveBeenCalledTimes(3);
    expect(generateObjectMock.mock.calls[0][0].model.modelId).toBe("gemini-3.5-flash-lite");
    expect(generateObjectMock.mock.calls[2][0].model.modelId).toBe("gemini-3.1-flash-lite");

    process.env.GEMINI_MODEL = "custom-primary";
    process.env.GEMINI_FALLBACK_MODEL = "custom-backup";
    expect(getGeminiModelChain()).toEqual(["custom-primary", "custom-backup"]);
    delete process.env.GEMINI_MODEL;
    delete process.env.GEMINI_FALLBACK_MODEL;
  });

  it("keeps generateWithGemini compatible by returning data or undefined", async () => {
    generateObjectMock.mockResolvedValueOnce({ object: { ok: true } });
    await expect(generateWithGemini(sampleSchema, "sys", {})).resolves.toEqual({ ok: true });

    generateObjectMock.mockRejectedValue(Object.assign(new Error("429"), { statusCode: 429 }));
    await expect(generateWithGemini(sampleSchema, "sys", {})).resolves.toBeUndefined();
  });

  it("deduplicates citations by unitId, side, and quote without collapsing before/after", () => {
    const citations: Parameters<typeof registerCitation>[0] = [];
    const before = {
      unitId: "pasal-4",
      label: "Pasal 4",
      href: "/bandingkan/1",
      side: "before" as const,
      quote: "Setiap orang wajib mendaftar.",
    };
    const afterSameText = { ...before, side: "after" as const };

    expect(registerCitation(citations, before)).toBe(1);
    expect(registerCitation(citations, before)).toBe(1);
    expect(registerCitation(citations, afterSameText)).toBe(2);
    expect(citations).toHaveLength(2);
    expect(citations.map((c) => c.side)).toEqual(["before", "after"]);
  });

  it("detects officeholder questions by title or 'yang menjabat' regardless of 'sekarang' and rejects non-officeholder queries", () => {
    for (const positive of [
      "Siapa presiden Indonesia?",
      "Siapa presiden Indonesia sekarang?",
      "Siapa presiden sekarang dan apa kewenangannya?",
      "Siapakah wakil presiden RI?",
      "Siapa menteri ketenagakerjaan?",
      "Siapa gubernur Jakarta?",
      "Siapa bupati Bandung?",
      "Siapa wali kota Surabaya?",
      "Siapa walikota Surabaya?",
      "Siapa ketua DPR?",
      "Siapa ketua MPR?",
      "Siapa ketua MA?",
      "Siapa ketua MK?",
      "Siapa kapolri?",
      "Siapa panglima TNI?",
      "Siapa jaksa agung?",
      "Siapa yang menjabat sebagai kepala daerah?",
      "Siapa yang sedang menjabat?",
    ]) {
      expect(isOfficeholderQuestion(positive)).toBe(true);
    }

    for (const negative of [
      "Siapa yang berhak mengajukan gugatan sekarang?",
      "Siapa yang bertanggung jawab atas PHK saya saat ini?",
      "Siapa presiden pertama Indonesia?",
      "Siapa menteri yang berwenang menetapkan UMP?",
      "Siapa yang bisa dipidana jika presiden melanggar?",
      "Siapa yang melanggar peraturan menteri sekarang?",
      "UU 27/2026 disahkan oleh siapa?",
      "Siapa yang mengesahkan UU 27/2026?",
      "Apa kewenangan Presiden menurut UUD 1945?",
      "Siapa yang mengangkat menteri menurut UUD 1945?",
      "Siapa yang memilih ketua MK?",
    ]) {
      expect(isOfficeholderQuestion(negative)).toBe(false);
    }
  });

  it("formats WIB date boundaries accurately across 16:59Z and 17:00Z", () => {
    expect(formatIndonesianDate(new Date("2026-12-08T16:59:59Z"))).toBe("8 Desember 2026");
    expect(formatIndonesianDate(new Date("2026-12-08T17:00:00Z"))).toBe("9 Desember 2026");
  });

  it("answers current officeholder and mixed questions with citations and server-date caveat only in general sessions", () => {
    const fixedNow = new Date("2026-12-08T10:00:00Z");
    expect(formatIndonesianDate(fixedNow)).toBe("8 Desember 2026");

    const ppSource = {
      unitId: "akn/id/act/pp/2025/5#penutup",
      label: "Pengesahan PP 5/2025",
      href: "https://peraturan.go.id/files/pp5-2025.pdf#page=10",
      side: "after" as const,
      text: "Ditetapkan di Jakarta pada tanggal 3 Februari 2025. PRESIDEN REPUBLIK INDONESIA, ttd. PRABOWO SUBIANTO",
    };
    const uudSource = {
      unitId: "akn/id/act/uud/1945/0#pasal-4",
      label: "Pasal 4 UUD 1945",
      href: "https://peraturan.go.id/files/uud1945.pdf#page=2",
      side: "after" as const,
      text: "Presiden Republik Indonesia memegang kekuasaan pemerintahan menurut Undang-Undang Dasar.",
    };
    const passages = [ppSource, uudSource].map(({ label, side, text }) => ({
      label,
      side,
      excerpts: [text],
    }));

    // 1) Officeholder only in general session -> adds server-date caveat automatically if omitted
    const singleReply = buildChatReply({
      question: "Siapa presiden Indonesia?",
      sources: [ppSource],
      passages: [passages[0]],
      output: {
        summary: {
          text: "Prabowo Subianto adalah presiden yang tercantum dalam PP Nomor 5 Tahun 2025 yang ditetapkan pada 3 Februari 2025.",
          evidence: [{ source: 0, excerpt: 0 }],
        },
        steps: [],
        followUp: "",
      },
      compare: false,
      generalSession: true,
      noSourceMessage: "no-source",
      now: fixedNow,
    });
    expect(singleReply.metadata).toMatchObject({ mode: "ai" });
    expect(singleReply.metadata.citations).toHaveLength(1);
    expect(singleReply.answer).toContain("Prabowo Subianto");
    expect(singleReply.answer).toContain("tidak memastikan apakah pejabat tersebut masih menjabat per 8 Desember 2026");

    // 2) Mixed question -> preserves both answers + citations without duplicating existing caveat
    const mixedReply = buildChatReply({
      question: "Siapa presiden sekarang dan apa kewenangannya?",
      sources: [ppSource, uudSource],
      passages,
      output: {
        summary: {
          text: "Prabowo Subianto adalah presiden yang tercantum dalam PP Nomor 5 Tahun 2025 tanggal 3 Februari 2025. Namun, sumber yang tersedia tidak memastikan apakah beliau masih menjabat per 8 Desember 2026.",
          evidence: [{ source: 0, excerpt: 0 }],
        },
        steps: [{
          text: "Menurut Pasal 4 UUD 1945, Presiden memegang kekuasaan pemerintahan menurut Undang-Undang Dasar.",
          evidence: [{ source: 1, excerpt: 0 }],
        }],
        followUp: "",
      },
      compare: false,
      generalSession: true,
      noSourceMessage: "no-source",
      now: fixedNow,
    });
    expect(mixedReply.metadata.citations).toHaveLength(2);
    expect(mixedReply.answer).toContain("[1]");
    expect(mixedReply.answer).toContain("[2]");
    expect(mixedReply.answer).toContain("Prabowo Subianto");
    expect(mixedReply.answer).toContain("kekuasaan pemerintahan");
    expect(mixedReply.answer.match(/8 Desember 2026/g)).toHaveLength(1);

    // 3) Article / comparison session (generalSession=false) -> never attaches officeholder caveat
    const nonGeneralReply = buildChatReply({
      question: "Siapa presiden Indonesia sekarang?",
      sources: [ppSource],
      passages: [passages[0]],
      output: {
        summary: {
          text: "Naskah PP Nomor 5 Tahun 2025 menyebut Prabowo Subianto.",
          evidence: [{ source: 0, excerpt: 0 }],
        },
        steps: [],
        followUp: "",
      },
      compare: false,
      generalSession: false,
      noSourceMessage: "no-source",
      now: fixedNow,
    });
    expect(nonGeneralReply.answer).not.toContain("tidak memastikan apakah pejabat");

    // 4) No source for officeholder question -> no-source, never out-of-scope
    const noSourceReply = buildChatReply({
      question: "Siapa presiden Indonesia sekarang?",
      sources: [],
      passages: [],
      output: undefined,
      compare: false,
      generalSession: true,
      noSourceMessage: "Saya belum menemukan teks resmi yang cukup untuk menjawab. Sebutkan topik atau nomor aturan jika kamu mengetahuinya.",
      noSourceReason: "no-source",
      now: fixedNow,
    });
    expect(noSourceReply.metadata).toEqual({ mode: "fallback", citations: [], reason: "no-source" });
    expect(noSourceReply.answer).toContain("Saya belum menemukan teks resmi");
  });

  it("does not attach caveat to refusal summaries and neutralizes unsupported current-tenure claims", () => {
    const fixedNow = new Date("2026-12-09T00:00:00Z");
    const ppSource = {
      unitId: "akn/id/act/pp/2025/5#penutup",
      label: "Pengesahan PP 5/2025",
      href: "https://peraturan.go.id/files/pp5-2025.pdf#page=10",
      side: "after" as const,
      text: "Ditetapkan di Jakarta pada tanggal 3 Februari 2025. PRESIDEN REPUBLIK INDONESIA, ttd. PRABOWO SUBIANTO",
    };

    const refusalReply = buildChatReply({
      question: "Siapa menteri ketenagakerjaan?",
      sources: [ppSource],
      passages: [{ label: ppSource.label, side: ppSource.side, excerpts: [ppSource.text] }],
      output: {
        summary: {
          text: "Sumber yang tersedia tidak menyebutkan nama Menteri Ketenagakerjaan.",
          evidence: [{ source: 0, excerpt: 0 }],
        },
        steps: [],
        followUp: "",
      },
      compare: false,
      generalSession: true,
      noSourceMessage: "no-source",
      now: fixedNow,
    });
    expect(refusalReply.answer).not.toContain("apakah pejabat tersebut masih menjabat");

    const claimedReply = buildChatReply({
      question: "Siapa presiden Indonesia?",
      sources: [ppSource],
      passages: [{ label: ppSource.label, side: ppSource.side, excerpts: [ppSource.text] }],
      output: {
        summary: {
          text: "Prabowo Subianto saat ini masih menjabat sebagai Presiden Republik Indonesia menurut PP 5/2025 [99].",
          evidence: [{ source: 0, excerpt: 0 }],
        },
        steps: [{
          text: "Saat ini, beliau adalah presiden aktif menurut dokumen [2].",
          evidence: [{ source: 0, excerpt: 0 }],
        }],
        followUp: "Cek rujukan [3] jika perlu.",
      },
      compare: false,
      generalSession: true,
      noSourceMessage: "no-source",
      now: fixedNow,
    });
    expect(claimedReply.answer).not.toMatch(/masih menjabat\s+sebagai/i);
    expect(claimedReply.answer).not.toMatch(/saat ini menjabat/i);
    expect(claimedReply.answer).toContain("tercantum dalam peraturan tersebut sebagai Presiden Republik Indonesia");
    expect(claimedReply.answer).toContain("tidak memastikan apakah pejabat tersebut masih menjabat per 9 Desember 2026");
    expect(claimedReply.answer).not.toContain("[99]");
    expect(claimedReply.answer).not.toContain("[2]");
    expect(claimedReply.answer).not.toContain("[3]");
    expect(claimedReply.answer).toContain("[1]");
  });

  it("handles sourced fallback paths with readable sentences, guidance, and no error phrasing", () => {
    const fixedNow = new Date("2026-12-09T00:00:00Z");
    const sourceA = {
      unitId: "akn/id/act/uu/2026/27#pasal-228",
      label: "Pasal 228 UU 27/2026",
      href: "https://jdih.kemnaker.go.id/asset/data_puu/2026uu027.pdf#page=40",
      side: "after" as const,
      text: "Ketentuan umum berlaku bagi semua pihak. Pengusaha dan pekerja wajib menempuh perundingan bipartit sebelum pemutusan hubungan kerja dilakukan.",
    };
    const sourceBefore = {
      ...sourceA,
      side: "before" as const,
      text: "Pengusaha wajib memberitahukan PHK kepada pekerja.",
    };

    const rateLimitedFallback = buildChatReply({
      question: "Siapa presiden Indonesia sekarang jika saya di-PHK?",
      sources: [sourceA],
      passages: [{ label: sourceA.label, side: sourceA.side, excerpts: [sourceA.text] }],
      output: undefined,
      compare: false,
      generalSession: true,
      fallbackReason: "ai-limited",
      noSourceMessage: "no-source",
      now: fixedNow,
    });
    expect(rateLimitedFallback.metadata).toMatchObject({
      mode: "fallback",
      reason: "ai-limited",
    });
    expect(rateLimitedFallback.metadata.citations).toHaveLength(1);
    expect(rateLimitedFallback.answer).toContain("Berikut aturan yang relevan dengan pertanyaanmu");
    expect(rateLimitedFallback.answer).toContain("perundingan bipartit sebelum pemutusan hubungan kerja");
    expect(rateLimitedFallback.answer).toContain("Saran umum (bukan dari sumber):");
    expect(rateLimitedFallback.answer).toContain("Disnaker");
    expect(rateLimitedFallback.answer).toContain("tidak memastikan apakah pejabat terkait masih menjabat per 9 Desember 2026");
    expect(rateLimitedFallback.answer).not.toMatch(/\bgagal\b|\berror\b|AI sedang tidak tersedia/i);
    expect(rateLimitedFallback.answer).toContain(readingNotice);
    // Verbatim substring quote check (ellipsis only in display, never in quote)
    expect(sourceA.text).toContain(rateLimitedFallback.metadata.citations[0].quote);
    expect(rateLimitedFallback.metadata.citations[0].quote).not.toContain("...");

    const compareFallback = buildChatReply({
      question: "Apa bedanya pasal ini?",
      sources: [sourceBefore, sourceA],
      passages: [],
      output: undefined,
      compare: true,
      generalSession: false,
      noSourceMessage: "no-source",
      now: fixedNow,
    });
    expect(compareFallback.metadata.mode).toBe("fallback");
    expect(compareFallback.metadata.reason).toBeUndefined();
    expect(compareFallback.metadata.citations).toHaveLength(2);
    expect(compareFallback.answer).toMatch(/Rumusan .+ berubah antara kedua versi\./);
    expect(compareFallback.answer).toContain("Sebelumnya:");
    expect(compareFallback.answer).toContain("Sekarang:");
    expect(compareFallback.answer).not.toContain("Dihapus:");
  });

  it("keeps valid AI points and repairs loose excerpt indices instead of dropping to fallback when one citation is bad", () => {
    const sourceA = {
      unitId: "akn/id/act/pp/2025/28#pasal-124",
      label: "Pasal 124 PP 28/2025",
      href: "https://peraturan.go.id/files/pp28-2025.pdf#page=10",
      side: "after" as const,
      text: "Pelaku usaha mikro dan kecil wajib memiliki Nomor Induk Berusaha melalui sistem OSS.",
    };
    const sourceB = {
      unitId: "akn/id/act/pp/2025/28#pasal-125",
      label: "Pasal 125 PP 28/2025",
      href: "https://peraturan.go.id/files/pp28-2025.pdf#page=11",
      side: "after" as const,
      text: "Pemerintah daerah memberikan pendampingan sertifikasi standar.",
    };
    const passages = [
      { label: sourceA.label, side: sourceA.side, excerpts: [sourceA.text] },
      { label: sourceB.label, side: sourceB.side, excerpts: [sourceB.text] },
    ];

    const reply = buildChatReply({
      question: "Rahasia pertanyaan usaha kecil izin NIB?",
      sources: [sourceA, sourceB],
      passages,
      output: {
        summary: {
          text: "Usaha mikro dan kecil wajib mengurus Nomor Induk Berusaha melalui OSS.",
          // Wrong excerpt index 4 (only 0 exists), should loosely match excerpt 0!
          evidence: [{ source: 0, excerpt: 4 }, { source: 9, excerpt: 9 }],
        },
        steps: [
          {
            text: "Langkah tidak valid karena sumber tidak ada.",
            evidence: [{ source: 99, excerpt: 99 }],
          },
          {
            text: "Pemerintah daerah menyediakan pendampingan sertifikasi standar.",
            evidence: [{ source: 1, excerpt: 0 }],
          },
        ],
        followUp: "",
      },
      compare: false,
      generalSession: true,
      noSourceMessage: "no-source",
    });

    expect(reply.metadata.mode).toBe("ai");
    expect(reply.metadata.citations).toHaveLength(2);
    expect(reply.answer).toContain("Nomor Induk Berusaha");
    expect(reply.answer).toContain("pendampingan sertifikasi standar");
    expect(reply.answer).not.toContain("Langkah tidak valid");
    expect(warnSpy).toHaveBeenCalled();
    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain("Rahasia pertanyaan");
  });

  it("uses 18s no-retry settings on generateGrounded and forwards abort signals", async () => {
    generateObjectMock.mockResolvedValueOnce({ object: { ok: true } });
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    const controller = new AbortController();

    try {
      await generateGrounded(
        sampleSchema,
        "Ringkas.",
        [{ unitId: "u1", label: "Pasal 1", href: "/regulasi/uu/1#pasal-1", side: "after", text: "Isi pasal satu." }],
        { question: "Apa isinya?" },
        { signal: controller.signal },
      );

      expect(timeoutSpy).toHaveBeenCalledTimes(1);
      expect(timeoutSpy.mock.calls[0][0]).toBeGreaterThan(17_000);
      expect(timeoutSpy.mock.calls[0][0]).toBeLessThanOrEqual(18_000);
      expect(generateObjectMock).toHaveBeenCalledWith(expect.objectContaining({
        maxRetries: 0,
        maxTokens: 2048,
      }));
      const passedSignal = generateObjectMock.mock.calls[0][0].abortSignal as AbortSignal;
      expect(passedSignal.aborted).toBe(false);
      controller.abort();
      expect(passedSignal.aborted).toBe(true);
    } finally {
      timeoutSpy.mockRestore();
    }

    const abortedController = new AbortController();
    abortedController.abort();
    const abortedResult = await generateWithGeminiDetailed(sampleSchema, "sys", {}, { signal: abortedController.signal });
    expect(abortedResult).toEqual({ ok: false, reason: "ai-unavailable" });
    expect(generateObjectMock).toHaveBeenCalledTimes(1);
  });

  it("shows fallback source-summary pill and action buttons only on meaningful replies", () => {
    for (const reason of ["out-of-scope", "ai-limited", "ai-unavailable", "limited", "unavailable", "no-source"] as const) {
      expect(hasFallbackSourceSummary({ mode: "fallback", reason, citations: [] })).toBe(false);
      expect(shouldShowAssistantActions({ mode: "fallback", reason, citations: [] })).toBe(false);
    }
    expect(hasFallbackSourceSummary({ mode: "fallback", citations: [] })).toBe(false);
    expect(shouldShowAssistantActions({ mode: "fallback", citations: [] })).toBe(false);
    expect(hasFallbackSourceSummary({ mode: "ai", citations: [{ unitId: "1" }] })).toBe(false);
    expect(shouldShowAssistantActions({ mode: "ai", citations: [{ unitId: "1" }] })).toBe(true);
    expect(hasFallbackSourceSummary({ mode: "fallback", reason: "ai-limited", citations: [{ unitId: "1" }] })).toBe(true);
    expect(shouldShowAssistantActions({ mode: "fallback", reason: "ai-limited", citations: [{ unitId: "1" }] })).toBe(true);
    expect(hasFallbackSourceSummary({ mode: "fallback", citations: [{ unitId: "1" }] })).toBe(true);
    expect(stripModelCitationMarkers("Teks [1] penting [2].")).toBe("Teks penting.");
  });

  it("rejects weak/unrelated citation repairs and marks dropped summary cleanly instead of promoting step 1", () => {
    const sourceA = {
      unitId: "akn/id/act/pp/2025/28#pasal-124",
      label: "Pasal 124 PP 28/2025",
      href: "https://peraturan.go.id/files/pp28-2025.pdf#page=10",
      side: "after" as const,
      text: "Pemerintah daerah memberikan pendampingan sertifikasi standar bagi pelaku usaha mikro dan kecil.",
    };
    const passages = [{ label: sourceA.label, side: sourceA.side, excerpts: [sourceA.text] }];

    // 1) Completely unrelated point + weak 2/9 overlap must NOT be repaired even when excerpts.length === 1
    const unrelatedReply = buildChatReply({
      question: "Apa aturan izin usaha kecil?",
      sources: [sourceA],
      passages,
      output: {
        summary: {
          text: "Pemerintah daerah mengatur tarif parkir kendaraan bermotor di jalan raya.",
          evidence: [{ source: 0, excerpt: 5 }],
        },
        steps: [{
          text: "Kucing peliharaan menyukai ikan segar di dapur.",
          evidence: [{ source: 9, excerpt: 0 }],
        }],
        followUp: "",
      },
      compare: false,
      generalSession: true,
      noSourceMessage: "no-source",
    });
    expect(unrelatedReply.metadata.mode).toBe("fallback");
    expect(unrelatedReply.answer).toContain("Berikut aturan yang relevan dengan pertanyaanmu:");

    // 2) Dropped summary with valid step -> uses transition marker rather than promoting step 1 silently
    const droppedSummaryReply = buildChatReply({
      question: "Apa aturan izin usaha kecil?",
      sources: [sourceA],
      passages,
      output: {
        summary: {
          text: "Pajak penghasilan badan ditetapkan sebesar dua puluh persen.",
          evidence: [{ source: 0, excerpt: 5 }],
        },
        steps: [{
          text: "Pemerintah daerah mendampingi sertifikasi standar bagi usaha mikro dan kecil.",
          evidence: [{ source: 0, excerpt: 0 }],
        }],
        followUp: "",
      },
      compare: false,
      generalSession: true,
      noSourceMessage: "no-source",
    });
    expect(droppedSummaryReply.metadata.mode).toBe("ai");
    expect(droppedSummaryReply.answer).toContain("Ringkasan utama belum terhubung ke kutipan sumber secara pasti");
    expect(droppedSummaryReply.answer).toContain("## I. Gambaran umum");
    expect(droppedSummaryReply.answer).toContain("## II. Yang perlu diperhatikan");
    expect(droppedSummaryReply.answer).toContain("1. Pemerintah daerah mendampingi sertifikasi standar");
  });

  it("assembles Lexpand-style memo sections with model headings and a header-less closing summary", () => {
    const source = {
      unitId: "akn/id/act/pp/2025/28#pasal-124",
      label: "Pasal 124 PP 28/2025",
      href: "/pasal/akn/id/act/pp/2025/28#pasal-124",
      side: "after" as const,
      text: "Pemerintah daerah memberikan pendampingan sertifikasi standar bagi pelaku usaha mikro dan kecil.",
    };
    const reply = buildChatReply({
      question: "Apakah usaha kecil mendapat pendampingan sertifikasi?",
      sources: [source],
      passages: [{ label: source.label, side: source.side, excerpts: [source.text] }],
      output: {
        summaryHeading: "I. Apakah usaha kecil mendapat pendampingan?",
        stepsHeading: "## II. **Langkah yang perlu ditempuh**",
        summary: { text: "**Ya, dari pemerintah daerah.** Pemerintah daerah memberikan pendampingan sertifikasi standar.", evidence: [{ source: 0, excerpt: 0 }] },
        steps: [{ text: "**Hubungi pemerintah daerah.** Pemerintah daerah memberikan pendampingan sertifikasi standar bagi usaha mikro dan kecil.", evidence: [{ source: 0, excerpt: 0 }] }],
        followUp: "Singkatnya, usaha kecil dapat meminta pendampingan sertifikasi.",
      },
      compare: false,
      generalSession: true,
      noSourceMessage: "no-source",
    });
    const sections = reply.answer.split("\n\n");
    expect(sections[0]).toBe("## I. Apakah usaha kecil mendapat pendampingan?");
    expect(sections[1]).toMatch(/^\*\*Ya, dari pemerintah daerah\.\*\* .* \[1\]$/);
    expect(sections[2]).toBe("## II. Langkah yang perlu ditempuh");
    expect(sections[3]).toMatch(/^1\. \*\*Hubungi pemerintah daerah\.\*\*/);
    expect(sections[4]).toBe("Singkatnya, usaha kecil dapat meminta pendampingan sertifikasi.");
    expect(reply.answer).not.toMatch(/Jawaban singkat|Langkah yang perlu dicek|Yang masih perlu diketahui/);
  });

  it("keeps only the latest closing source (2025 over 2014) and keeps ttd. signature blocks intact", () => {
    const fixedNow = new Date("2026-12-09T00:00:00Z");
    const closing2014 = {
      unitId: "akn/id/act/pp/2014/67#penutup",
      label: "Pengesahan PP 67/2014",
      href: "https://peraturan.go.id/files/pp67-2014.pdf#page=8",
      side: "after" as const,
      text: "Ditetapkan di Jakarta\npada tanggal 10 Agustus 2014\nPRESIDEN REPUBLIK INDONESIA,\nttd.\nDR. H. SUSILO BAMBANG YUDHOYONO",
    };
    const closing2025 = {
      unitId: "akn/id/act/pp/2025/5#penutup",
      label: "Pengesahan PP 5/2025",
      href: "https://peraturan.go.id/files/pp5-2025.pdf#page=10",
      side: "after" as const,
      text: "Ditetapkan di Jakarta\npada tanggal 3 Februari 2025\nPRESIDEN REPUBLIK INDONESIA,\nttd.\nPRABOWO SUBIANTO",
    };

    expect(parseIndonesianEnactmentDate(closing2025.text)?.label).toBe("3 Februari 2025");
    const filtered = filterLatestClosingSources([closing2014, closing2025]);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].label).toBe("Pengesahan PP 5/2025");

    // Verbatim quote and ttd. intact in fallback
    const longArticle = "Kalimat pembuka sangat panjang tentang ketentuan umum dan definisi yang melebihi batas tampilan normal untuk menguji elipsis pada tampilan saja. " +
      "Kalimat kedua memuat ketentuan pelaksana tentang perizinan berusaha yang juga cukup panjang agar total melebihi batas karakter tampilan yang ditetapkan di sini.";
    const selectedLong = selectRelevantExcerpt(longArticle, "ketentuan umum perizinan", 90);
    expect(selectedLong.display.endsWith("...")).toBe(true);
    expect(selectedLong.quote).not.toContain("...");
    expect(longArticle).toContain(selectedLong.quote);

    const closingExcerpt = selectRelevantExcerpt(closing2025.text, "Siapa presiden?", 420);
    expect(closingExcerpt.display).toContain("PRESIDEN REPUBLIK INDONESIA");
    expect(closingExcerpt.display).toContain("PRABOWO SUBIANTO");

    const reply = buildChatReply({
      question: "Siapa presiden Indonesia sekarang?",
      sources: [closing2014, closing2025],
      passages: [],
      output: undefined,
      compare: false,
      generalSession: true,
      noSourceMessage: "no-source",
      now: fixedNow,
    });
    expect(reply.answer).toContain("PRABOWO SUBIANTO");
    expect(reply.answer).not.toContain("SUSILO BAMBANG YUDHOYONO");
    expect(reply.metadata.citations).toHaveLength(1);
  });

  it("returns ai-unavailable instead of ai-limited when attempts mix 503 and 429", async () => {
    const err503 = Object.assign(new Error("Unavailable"), { name: "AI_APICallError", statusCode: 503 });
    const err429 = Object.assign(new Error("Too many requests"), { name: "AI_APICallError", statusCode: 429 });
    generateObjectMock
      .mockRejectedValueOnce(err503)
      .mockRejectedValueOnce(err429);

    const result = await generateWithGeminiDetailed(sampleSchema, "sys", { question: "uji" }, { maxRetries: 0 });

    expect(result).toEqual({ ok: false, reason: "ai-unavailable" });
  });
});
