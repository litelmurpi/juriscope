"use client";

import Link from "next/link";
import {
  FileDiff,
  FileText,
  History,
  Link2,
  MessageSquare,
  Minus,
  Plus,
  RotateCw,
  Send,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { JuriscopeAvatar } from "@/components/ui/juriscope-avatar";
import type {
  ChatContext,
  ChatMessage,
  ChatSession,
  SourceCitation,
} from "@/lib/workspace/contract";
import {
  ASSISTANT_MOCK_THREADS,
  ASSISTANT_STARTER_PROMPTS,
  generateMockAssistantReply,
  type AssistantMockContext,
} from "./assistant-mock";
import { clearPendingIntent, readPendingIntent } from "./pending-intent";
import type { AssistantDetailPageData, AssistantListPageData } from "./types";
import { WorkspaceErrorCard } from "./workspace-error-card";

export type AssistantSimulationMode = "loading" | "gagal" | "rujukan" | null;

function formatContextFromChat(title: string, ctx: ChatContext): AssistantMockContext {
  const cleanTitle = title.replace(/\s*[—–-]\s*(Pasal\b)/i, ", $1");
  if (ctx.kind === "comparison") {
    const ref = "ref" in ctx ? ctx.ref : ctx.comparisonId;
    return {
      label: cleanTitle,
      href: `/bandingkan/${ref}`,
      selectedText: "selectedText" in ctx ? ctx.selectedText : undefined,
    };
  }
  const href = "href" in ctx ? ctx.href : `/regulasi/${ctx.ref.replace(/^\//, "")}`;
  return {
    label: cleanTitle,
    href,
    selectedText: "selectedText" in ctx ? ctx.selectedText : undefined,
  };
}

function ExpandableCitationCard({
  citation,
  defaultExpanded = false,
}: {
  citation: SourceCitation;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div className="rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)]">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <Link
          href={citation.href}
          className="ws-interactive inline-flex min-w-0 flex-1 items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ws-ink)] hover:underline hover:underline-offset-2"
        >
          <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
          <span className="truncate">{citation.label}</span>
          <span className="shrink-0 rounded-full bg-[var(--ws-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--ws-ink-muted)]">
            {citation.side === "before" ? "Versi lama" : "Versi baru"}
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={
            expanded
              ? `Tutup kutipan ${citation.label}`
              : `Buka kutipan ${citation.label}`
          }
          className="ws-interactive flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
        >
          {expanded ? (
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded ? (
        <div className="space-y-2 border-t border-[var(--ws-border)] px-3 py-2.5">
          <blockquote className="text-[12.5px] leading-[1.55] text-[var(--ws-ink-muted)]">
            “{citation.quote}”
          </blockquote>
          <Link
            href={citation.href}
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ws-ink)] underline underline-offset-4 hover:text-[var(--ws-ink-muted)]"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buka pasal sumber</span>
          </Link>
        </div>
      ) : null}
    </div>
  );
}

interface AssistantWorkspaceProps {
  sessionsState: AssistantListPageData["sessions"];
  activeSession?: ChatSession;
  initialMessages?: ChatMessage[];
  initialContext?: AssistantMockContext | null;
  initialSimulation?: AssistantSimulationMode;
}

export function AssistantWorkspace({
  sessionsState,
  activeSession,
  initialMessages = [],
  initialContext = null,
  initialSimulation = null,
}: AssistantWorkspaceProps) {
  const initialThreadFromSim =
    initialSimulation === "rujukan" ? ASSISTANT_MOCK_THREADS[0] : null;

  const derivedSessionContext = useMemo(
    () => (activeSession ? formatContextFromChat(activeSession.title, activeSession.context) : null),
    [activeSession],
  );

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (initialMessages.length > 0) return initialMessages;
    if (initialThreadFromSim) return initialThreadFromSim.messages;
    if (initialSimulation === "loading" || initialSimulation === "gagal") {
      return [
        {
          id: "sim-user-1",
          sessionId: activeSession?.id ?? "sim-session",
          ownerId: activeSession?.ownerId ?? "sim-owner",
          role: "user",
          content: "Apa dampak perubahan Pasal 4 untuk pedagang kecil?",
          createdAt: new Date().toISOString(),
        },
      ];
    }
    return [];
  });

  const [contextChip, setContextChip] = useState<AssistantMockContext | null>(
    () =>
      initialContext ??
      derivedSessionContext ??
      initialThreadFromSim?.context ??
      null,
  );
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(initialSimulation === "loading");
  const [sendError, setSendError] = useState<string | null>(
    initialSimulation === "gagal"
      ? "Contoh jawaban gagal dimuat. Pertanyaan Anda tetap tersimpan di percakapan, silakan coba lagi."
      : null,
  );
  const [failedRetryState, setFailedRetryState] = useState<{
    question: string;
    attempt: number;
  } | null>(
    initialSimulation === "gagal"
      ? {
          question: "Apa dampak perubahan Pasal 4 untuk pedagang kecil?",
          attempt: 1,
        }
      : null,
  );
  const [activeMockThreadId, setActiveMockThreadId] = useState<string | null>(
    initialThreadFromSim?.id ?? null,
  );
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const historyTriggerRef = useRef<HTMLButtonElement | null>(null);
  const historyCloseRef = useRef<HTMLButtonElement | null>(null);
  const wasHistoryOpenRef = useRef(false);

  // Pick up pending "Tanya Asisten" intent if navigated without server session creation.
  useEffect(() => {
    if (activeSession || initialContext) return;
    const pending = readPendingIntent();
    if (!pending || pending.kind !== "start_chat") return;
    clearPendingIntent();
    setContextChip(formatContextFromChat(pending.title, pending.context));
  }, [activeSession, initialContext]);

  useEffect(() => {
    if (mobileHistoryOpen) {
      wasHistoryOpenRef.current = true;
      historyCloseRef.current?.focus();
      const onKeyDown = (event: globalThis.KeyboardEvent) => {
        if (event.key === "Escape") setMobileHistoryOpen(false);
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
    if (wasHistoryOpenRef.current) {
      wasHistoryOpenRef.current = false;
      historyTriggerRef.current?.focus();
    }
  }, [mobileHistoryOpen]);

  const isNewChat = messages.length === 0 && !sending && !sendError;

  function scrollToBottom() {
    requestAnimationFrame(() => {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      listEndRef.current?.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "end",
      });
    });
  }

  async function runMockTurn(
    textToSend: string,
    attempt: number,
    appendUserMessage: boolean,
  ) {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > 2000) {
      setSendError("Pertanyaan maksimal 2.000 karakter.");
      return;
    }

    if (appendUserMessage) {
      const userMessage: ChatMessage = {
        id: `local-user-${Date.now()}`,
        sessionId: activeSession?.id ?? "local-preview",
        ownerId: activeSession?.ownerId ?? "local-user",
        role: "user",
        content: trimmed,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMessage]);
      setQuestion("");
    }

    setSending(true);
    setSendError(null);
    setFailedRetryState(null);
    scrollToBottom();

    const reply = await generateMockAssistantReply({
      question: trimmed,
      context: contextChip,
      attempt,
    });

    if (!reply.ok) {
      setSendError(reply.error);
      setFailedRetryState({ question: trimmed, attempt });
      setSending(false);
      scrollToBottom();
      return;
    }

    const assistantMessage: ChatMessage = {
      id: `local-assistant-${Date.now()}`,
      sessionId: activeSession?.id ?? "local-preview",
      ownerId: activeSession?.ownerId ?? "local-user",
      role: "assistant",
      content: reply.content,
      mode: "ai",
      citations: reply.citations,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, assistantMessage]);
    setSending(false);
    scrollToBottom();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void runMockTurn(question, 1, true);
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!sending && question.trim()) {
        void runMockTurn(question, 1, true);
      }
    }
  }

  function handleRetry() {
    if (!failedRetryState || sending) return;
    void runMockTurn(failedRetryState.question, failedRetryState.attempt + 1, false);
  }

  function handleStartFresh() {
    setMessages([]);
    setQuestion("");
    setSending(false);
    setSendError(null);
    setFailedRetryState(null);
    setActiveMockThreadId(null);
    setMobileHistoryOpen(false);
    textareaRef.current?.focus();
  }

  function handleOpenMockThread(threadId: string) {
    const found = ASSISTANT_MOCK_THREADS.find((item) => item.id === threadId);
    if (!found) return;
    setActiveMockThreadId(found.id);
    setContextChip(found.context);
    setMessages(found.messages);
    setSending(false);
    setSendError(null);
    setFailedRetryState(null);
    setMobileHistoryOpen(false);
  }

  const realSessions =
    sessionsState.status === "ready" ? sessionsState.data : [];

  const historyListContent = (
    <>
      {sessionsState.status === "error" ? (
        <div className="mt-3">
          <WorkspaceErrorCard
            title="Riwayat gagal dimuat"
            message={sessionsState.message}
          />
        </div>
      ) : realSessions.length > 0 ? (
        <ul className="mt-3 divide-y divide-[var(--ws-border)]">
          {realSessions.map((item) => {
            const isActive = activeSession?.id === item.id;
            const kindLabel =
              item.context.kind === "comparison" ? "Perbandingan" : "Pasal resmi";
            return (
              <li key={item.id}>
                <Link
                  href={`/asisten/${item.id}`}
                  onClick={() => setMobileHistoryOpen(false)}
                  aria-current={isActive ? "page" : undefined}
                  title={item.title}
                  className={`ws-interactive flex items-start gap-2.5 rounded-[8px] px-2.5 py-2.5 ${
                    isActive ? "bg-[#f3f3f1]" : "hover:bg-[#f7f7f7]"
                  }`}
                >
                  <MessageSquare
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-[13.5px] text-[var(--ws-ink)] ${
                        isActive ? "font-bold" : "font-semibold"
                      }`}
                      title={item.title}
                    >
                      {item.title}
                    </p>
                    <p className="truncate text-[12px] text-[var(--ws-ink-muted)]">
                      {kindLabel}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="text-[12px] text-[var(--ws-ink-subtle)]">
            Belum ada sesi tersimpan. Contoh percakapan:
          </p>
          <ul className="divide-y divide-[var(--ws-border)]">
            {ASSISTANT_MOCK_THREADS.map((thread) => {
              const isActive = activeMockThreadId === thread.id;
              return (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => handleOpenMockThread(thread.id)}
                    aria-current={isActive ? "true" : undefined}
                    className={`ws-interactive flex w-full items-start gap-2.5 rounded-[8px] px-2.5 py-2.5 text-left ${
                      isActive ? "bg-[#f3f3f1]" : "hover:bg-[#f7f7f7]"
                    }`}
                  >
                    <MessageSquare
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-[13.5px] text-[var(--ws-ink)] ${
                          isActive ? "font-bold" : "font-semibold"
                        }`}
                      >
                        {thread.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--ws-ink-muted)]">
                        {thread.regulationLabel}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:gap-4">
      {/* Page title row with single Pratinjau indicator */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="ws-serif truncate text-[26px] leading-[1.18] tracking-[-0.02em] text-[var(--ws-ink)] lg:text-[38px]">
            Asisten hukum
          </h1>
          <span
            title="Pratinjau antarmuka dengan respons contoh lokal"
            className="inline-flex shrink-0 items-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--ws-ink-muted)]"
          >
            Pratinjau
          </span>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <button
            ref={historyTriggerRef}
            type="button"
            onClick={() => setMobileHistoryOpen(true)}
            aria-expanded={mobileHistoryOpen}
            aria-controls="mobile-assistant-history"
            className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 text-[12.5px] font-semibold text-[var(--ws-ink)]"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Riwayat</span>
          </button>
        </div>
      </div>

      {/* Desktop 2-column layout (Frame 16) + mobile single column */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section
          aria-label="Percakapan Asisten Juriscope"
          className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] ${
            isNewChat ? "lg:items-center lg:justify-center" : ""
          }`}
        >
          {/* Compact header shown once conversation starts */}
          {!isNewChat ? (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--ws-border)] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <JuriscopeAvatar size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-[var(--ws-ink)]">
                    Asisten Juriscope
                  </p>
                  {contextChip ? (
                    contextChip.href ? (
                      <Link
                        href={contextChip.href}
                        className="inline-flex max-w-full items-center gap-1 truncate text-[12px] font-medium text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)] hover:underline"
                      >
                        <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{contextChip.label}</span>
                      </Link>
                    ) : (
                      <p className="inline-flex max-w-full items-center gap-1 truncate text-[12px] text-[var(--ws-ink-muted)]">
                        <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{contextChip.label}</span>
                      </p>
                    )
                  ) : null}
                </div>
              </div>

              {activeSession ? (
                <Link
                  href="/asisten"
                  className="ws-interactive inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 text-[12px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Percakapan baru</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleStartFresh}
                  className="ws-interactive inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 text-[12px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Percakapan baru</span>
                </button>
              )}
            </div>
          ) : null}

          {/* Scrollable upper/message region */}
          {isNewChat ? (
            <div className="order-1 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-4 lg:flex-none lg:overflow-visible lg:px-8 lg:py-0">
              <div className="my-auto flex flex-col items-center">
                <JuriscopeAvatar size="lg" />
                <h2 className="ws-serif mt-3.5 text-center text-[24px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] sm:text-[28px]">
                  Asisten Juriscope
                </h2>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
              {messages.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-4 py-2.5 text-[14px] leading-[1.55] text-[var(--ws-ink)]">
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                    </div>
                  </div>
                ) : (
                  <article
                    key={msg.id}
                    aria-label="Jawaban Asisten Juriscope"
                    className="flex items-start gap-3"
                  >
                    <JuriscopeAvatar size="sm" className="mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-bold text-[var(--ws-ink)]">
                          Asisten Juriscope
                        </span>
                        {msg.mode === "fallback" ? (
                          <span className="rounded-full bg-[var(--diff-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[#111211]">
                            Ringkasan sumber
                          </span>
                        ) : null}
                      </div>

                      <p className="whitespace-pre-wrap break-words text-[14px] leading-[1.65] text-[var(--ws-ink)]">
                        {msg.content}
                      </p>

                      {msg.citations && msg.citations.length > 0 ? (
                        <div className="space-y-2 pt-1">
                          {msg.citations.map((citation, index) => (
                            <ExpandableCitationCard
                              key={`${citation.unitId}-${citation.side}-${index}`}
                              citation={citation}
                              defaultExpanded={
                                initialSimulation === "rujukan" && index === 0
                              }
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </article>
                ),
              )}

              {sending ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-3"
                >
                  <JuriscopeAvatar size="sm" className="mt-0.5" />
                  <div className="space-y-1">
                    <span className="text-[13px] font-bold text-[var(--ws-ink)]">
                      Asisten Juriscope
                    </span>
                    <div className="flex items-center gap-2">
                      <div
                        aria-hidden="true"
                        className="inline-flex h-8 items-center gap-1.5 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] px-3.5"
                      >
                        <span className="juriscope-typing-dot size-1.5 rounded-full bg-[var(--ws-ink-muted)]" />
                        <span className="juriscope-typing-dot size-1.5 rounded-full bg-[var(--ws-ink-muted)]" />
                        <span className="juriscope-typing-dot size-1.5 rounded-full bg-[var(--ws-ink-muted)]" />
                      </div>
                      <span className="sr-only">
                        Asisten Juriscope sedang menyusun jawaban
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}

              {sendError ? (
                <div role="alert" className="flex items-start gap-3">
                  <JuriscopeAvatar size="sm" blinking={false} className="mt-0.5 opacity-80" />
                  <div className="min-w-0 flex-1 rounded-[12px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-3 text-[13px] text-[var(--diff-del-ink)]">
                    <p>{sendError}</p>
                    {failedRetryState ? (
                      <button
                        type="button"
                        onClick={handleRetry}
                        className="ws-interactive mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-white hover:bg-[#2a2a2a]"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Coba lagi</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div ref={listEndRef} />
            </div>
          )}

          {/* Starter legal example questions (only in new-chat state) */}
          {isNewChat ? (
            <div
              aria-label="Contoh pertanyaan hukum"
              className="order-2 max-h-[144px] shrink-0 overflow-y-auto px-3 pb-2.5 lg:order-3 lg:mt-4 lg:max-h-none lg:w-full lg:max-w-[640px] lg:overflow-visible lg:px-8 lg:pb-0"
            >
              <div className="flex flex-wrap justify-start gap-2 lg:justify-center">
                {ASSISTANT_STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt.id}
                    type="button"
                    disabled={sending}
                    onClick={() => void runMockTurn(prompt.label, 1, true)}
                    className="ws-interactive inline-flex min-h-[36px] max-w-full items-center gap-2 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-bg)] px-3.5 py-2 text-left text-[12.5px] font-medium leading-[1.35] text-[var(--ws-ink)] hover:border-[var(--ws-ink)] hover:bg-[var(--ws-surface)] lg:rounded-full lg:py-1.5"
                  >
                    <MessageSquare
                      className="h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]"
                      aria-hidden="true"
                    />
                    <span className="whitespace-normal">{prompt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Single composer: pinned bottom on mobile & active chat; centered large input on desktop new-chat */}
          <form
            onSubmit={handleSubmit}
            className={
              isNewChat
                ? "order-3 shrink-0 border-t border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 lg:order-2 lg:mt-6 lg:w-full lg:max-w-[640px] lg:border-t-0 lg:bg-transparent lg:px-8 lg:py-0"
                : "shrink-0 border-t border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 sm:px-4 sm:py-3.5"
            }
          >
            {/* Context chip above input when opened from Tanya Asisten */}
            {contextChip && messages.length === 0 ? (
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] py-1 pl-2.5 pr-1 text-[12px] font-semibold text-[var(--ws-ink)]">
                  {activeSession?.context.kind === "comparison" ? (
                    <FileDiff className="h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
                  )}
                  <span className="truncate">{contextChip.label}</span>
                  <button
                    type="button"
                    onClick={() => setContextChip(null)}
                    aria-label={`Lepas konteks ${contextChip.label}`}
                    className="ws-interactive flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--ws-ink-muted)] hover:bg-black/[0.08] hover:text-[var(--ws-ink)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              </div>
            ) : null}

            <div
              className={`ws-composer-box flex items-end gap-2 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] py-1.5 pl-3.5 pr-1.5 ${
                isNewChat ? "lg:p-2 lg:pl-4" : ""
              }`}
            >
              <label htmlFor="assistant-question-input" className="sr-only">
                Tanya tentang pasal ini
              </label>
              <textarea
                ref={textareaRef}
                id="assistant-question-input"
                rows={isNewChat ? 2 : 1}
                maxLength={2000}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={handleTextareaKeyDown}
                disabled={sending}
                placeholder="Tanya tentang pasal ini"
                className="max-h-28 min-h-[38px] min-w-0 flex-1 resize-none bg-transparent py-1.5 text-[16px] leading-[1.45] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] focus-visible:outline-none lg:text-[14px]"
              />
              <button
                type="submit"
                disabled={sending || !question.trim()}
                aria-label="Kirim pertanyaan"
                className="ws-interactive flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[8px] bg-[var(--ws-ink)] text-white hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>

        {/* Right sidebar: Riwayat percakapan (Frame 16) */}
        <aside
          aria-label="Riwayat percakapan"
          className="hidden min-h-0 flex-col overflow-y-auto rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4 lg:flex"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[15px] font-bold text-[var(--ws-ink)]">
              <History
                className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]"
                aria-hidden="true"
              />
              <h2>Riwayat percakapan</h2>
            </div>
          </div>
          {historyListContent}
        </aside>
      </div>

      {/* Mobile history sheet (< 1024px) */}
      {mobileHistoryOpen ? (
        <div
          id="mobile-assistant-history"
          role="dialog"
          aria-modal="true"
          aria-label="Riwayat percakapan"
          className="fixed inset-0 z-50 flex flex-col bg-[var(--ws-bg)] lg:hidden"
        >
          <div className="flex h-[64px] shrink-0 items-center justify-between border-b border-[var(--ws-border)] bg-[var(--ws-surface)] px-4">
            <div className="flex items-center gap-2 text-[16px] font-bold text-[var(--ws-ink)]">
              <History className="h-4 w-4" aria-hidden="true" />
              <span>Riwayat percakapan</span>
            </div>
            <button
              ref={historyCloseRef}
              type="button"
              onClick={() => setMobileHistoryOpen(false)}
              aria-label="Tutup riwayat percakapan"
              className="ws-interactive flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain p-4">
            <div className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4">
              {historyListContent}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AssistantSessionListView({
  data,
  initialContext,
  initialSimulation,
}: {
  data: AssistantListPageData;
  initialContext?: AssistantMockContext | null;
  initialSimulation?: AssistantSimulationMode;
}) {
  return (
    <AssistantWorkspace
      sessionsState={data.sessions}
      initialContext={initialContext}
      initialSimulation={initialSimulation}
    />
  );
}

export function AssistantChatView({ data }: { data: AssistantDetailPageData }) {
  return (
    <AssistantWorkspace
      sessionsState={{ status: "ready", data: data.sessions }}
      activeSession={data.detail.session}
      initialMessages={data.detail.messages}
    />
  );
}
