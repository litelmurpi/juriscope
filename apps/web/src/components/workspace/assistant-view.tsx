"use client";

import Link from "next/link";
import {
  ArrowLeft,
  FileDiff,
  FileText,
  Globe,
  History,
  Link2,
  Loader2,
  MessageSquare,
  Minus,
  Plus,
  RotateCw,
  Send,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  ChatContext,
  ChatMessage,
  ChatSession,
  SourceCitation,
  WorkspaceError,
} from "@/lib/workspace/contract";
import type { AssistantDetailPageData, AssistantListPageData } from "./types";
import { WorkspaceErrorCard } from "./workspace-error-card";

function contextMetadata(context: ChatContext): {
  kindLabel: string;
  href: string;
  selectedText?: string;
} {
  if (context.kind === "comparison") {
    const ref = "ref" in context ? context.ref : context.comparisonId;
    return {
      kindLabel: "Perbandingan",
      href: `/bandingkan/${ref}`,
      selectedText: "selectedText" in context ? context.selectedText : undefined,
    };
  }
  const ref = "ref" in context ? context.ref : context.articleId;
  const href =
    "href" in context
      ? context.href
      : `/regulasi/${ref.replace(/^\//, "")}`;
  return {
    kindLabel: "Pasal resmi",
    href,
    selectedText: "selectedText" in context ? context.selectedText : undefined,
  };
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const STARTER_PROMPTS = [
  "Apa inti dari pasal atau bagian ini?",
  "Hal apa yang perlu diwaspadai dari rumusan ini?",
  "Siapa pihak yang terdampak oleh ketentuan ini?",
];

export function AssistantSessionListView({ data }: { data: AssistantListPageData }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="ws-serif text-[34px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] lg:text-[45px] lg:leading-[1.15]">
          Asisten hukum
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/cari"
            className="ws-interactive inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Jelajahi regulasi</span>
          </Link>
          <Link
            href="/bandingkan"
            className="ws-interactive inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-4 text-[13px] font-semibold text-white hover:bg-[#2a2a2a]"
          >
            <FileDiff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Bandingkan versi</span>
          </Link>
        </div>
      </div>

      {data.sessions.status === "error" ? (
        <WorkspaceErrorCard
          title="Daftar sesi asisten gagal dimuat"
          message={data.sessions.message}
        />
      ) : data.sessions.data.length === 0 ? (
        <section
          aria-label="Belum ada sesi asisten"
          className="max-w-[782px] rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
        >
          <div className="flex items-center gap-2.5 text-[16px] font-bold text-[var(--ws-ink)]">
            <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h2>Belum ada percakapan aktif</h2>
          </div>
          <p className="mt-2 text-[14px] leading-[1.5] text-[var(--ws-ink-muted)]">
            Pilih regulasi resmi atau buka hasil perbandingan tersimpan, lalu tekan Tanya Asisten pada pasal yang ingin ditanyakan.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/cari"
              className="ws-interactive inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-4 text-[13px] font-semibold text-white hover:bg-[#2a2a2a]"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Jelajahi regulasi</span>
            </Link>
            <Link
              href="/ruang-kerja"
              className="ws-interactive inline-flex min-h-[42px] items-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              Kembali ke Ruang kerja saya
            </Link>
          </div>
        </section>
      ) : (
        <section aria-label="Daftar sesi percakapan" className="space-y-3">
          <ul className="divide-y divide-[var(--ws-border)] overflow-hidden rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)]">
            {data.sessions.data.map((session) => {
              const meta = contextMetadata(session.context);
              const Icon = session.context.kind === "comparison" ? FileDiff : FileText;
              return (
                <li key={session.id}>
                  <Link
                    href={`/asisten/${session.id}`}
                    title={session.title}
                    className="ws-interactive flex items-center justify-between gap-3 px-4 py-4 hover:bg-[#f7f7f7]"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-[15px] font-semibold text-[var(--ws-ink)]"
                          title={session.title}
                        >
                          {session.title}
                        </p>
                        <p className="mt-0.5 truncate text-[13px] text-[var(--ws-ink-muted)]">
                          {meta.kindLabel} · Diperbarui {formatDateTime(session.updatedAt)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-3 py-1 text-[12px] font-semibold text-[var(--ws-ink)]">
                      Buka sesi
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function CitationCard({ citation }: { citation: SourceCitation }) {
  return (
    <Link
      href={citation.href}
      className="ws-interactive block rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3 hover:border-[var(--ws-ink)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ws-ink)]">
          <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Rujukan · {citation.label}</span>
        </span>
        <span className="rounded-full bg-[var(--ws-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--ws-ink-muted)]">
          {citation.side === "before" ? "Versi lama" : "Versi baru"}
        </span>
      </div>
      <p className="mt-1.5 line-clamp-3 text-[12.5px] leading-[1.5] text-[var(--ws-ink-muted)]">
        “{citation.quote}”
      </p>
    </Link>
  );
}

export function AssistantChatView({ data }: { data: AssistantDetailPageData }) {
  const { session } = data.detail;
  const [messages, setMessages] = useState<ChatMessage[]>(data.detail.messages);
  const [sessions, setSessions] = useState<ChatSession[]>(data.sessions);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [showSelectedText, setShowSelectedText] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const meta = contextMetadata(session.context);
  const ContextIcon = session.context.kind === "comparison" ? FileDiff : FileText;

  useEffect(() => {
    setMessages(data.detail.messages);
    setSessions(data.sessions);
  }, [data.detail.messages, data.sessions, session.id]);

  async function submitQuestion(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > 2000) {
      setSendError("Pertanyaan maksimal 2.000 karakter.");
      return;
    }

    setSending(true);
    setSendError(null);
    setLastFailedQuestion(null);

    try {
      const response = await fetch(`/api/chat/sessions/${session.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: trimmed }),
      });

      if (!response.ok) {
        const err = (await response.json().catch(() => null)) as WorkspaceError | null;
        if (response.status === 401) {
          window.location.assign(`/masuk?callbackURL=${encodeURIComponent(`/asisten/${session.id}`)}`);
          return;
        }
        setLastFailedQuestion(trimmed);
        setSendError(
          err?.code === "storage_unavailable"
            ? "Penyimpanan percakapan sedang tidak tersedia."
            : "Jawaban gagal dimuat. Pertanyaan Anda tetap aman, silakan coba lagi.",
        );
        return;
      }

      const payload = (await response.json()) as {
        mode: "ai" | "fallback";
        citations: SourceCitation[];
        message: ChatMessage;
      };

      const now = new Date().toISOString();
      const userMessage: ChatMessage = {
        id: `local-${Date.now()}`,
        sessionId: session.id,
        ownerId: session.ownerId,
        role: "user",
        content: trimmed,
        createdAt: now,
      };
      const assistantMessage: ChatMessage = {
        ...payload.message,
        mode: payload.message.mode ?? payload.mode,
        citations: payload.message.citations ?? payload.citations,
      };

      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setQuestion("");
      setSessions((prev) => {
        const updated = prev.map((item) =>
          item.id === session.id ? { ...item, updatedAt: now } : item,
        );
        return [
          ...updated.filter((item) => item.id === session.id),
          ...updated.filter((item) => item.id !== session.id),
        ];
      });
      requestAnimationFrame(() => {
        listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      });
    } catch {
      setLastFailedQuestion(trimmed);
      setSendError("Koneksi terganggu saat mengirim pertanyaan. Coba lagi.");
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submitQuestion(question);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <Link
            href="/asisten"
            className="inline-flex min-h-[32px] items-center gap-1.5 text-[13px] font-medium text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Semua sesi asisten</span>
          </Link>
          <h1
            className="ws-serif break-words text-[32px] leading-[1.18] tracking-[-0.02em] text-[var(--ws-ink)] lg:text-[42px]"
            title={session.title}
          >
            Asisten hukum
          </h1>
        </div>
      </div>

      {/* Desktop 2-column layout (Frame 16): Chat main + Riwayat percakapan sidebar */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section
          aria-label="Percakapan asisten hukum"
          className="flex min-w-0 flex-col rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)]"
        >
          {/* Context header */}
          <div className="border-b border-[var(--ws-border)] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]">
                  <ContextIcon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[var(--ws-surface-muted)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ws-ink)]">
                      {meta.kindLabel}
                    </span>
                    <h2
                      className="min-w-0 truncate text-[15px] font-bold text-[var(--ws-ink)]"
                      title={session.title}
                    >
                      {session.title}
                    </h2>
                  </div>
                </div>
              </div>

              <Link
                href={meta.href}
                className="ws-interactive inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Buka sumber</span>
              </Link>
            </div>

            {meta.selectedText ? (
              <div className="mt-3">
                <button
                  type="button"
                  aria-expanded={showSelectedText}
                  onClick={() => setShowSelectedText((prev) => !prev)}
                  className="ws-interactive inline-flex min-h-[32px] items-center gap-1.5 rounded-[8px] border border-[var(--ws-border)] bg-[var(--ws-bg)] px-2.5 text-[12px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                >
                  {showSelectedText ? (
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{showSelectedText ? "Sembunyikan teks rujukan" : "Lihat teks rujukan terpilih"}</span>
                </button>
                {showSelectedText ? (
                  <blockquote className="mt-2 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3 text-[13px] leading-[1.6] text-[var(--ws-ink)]">
                    {meta.selectedText}
                  </blockquote>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Messages */}
          <div className="space-y-4 p-4 sm:p-5">
            {messages.length === 0 ? (
              <div className="space-y-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-4">
                <p className="text-[14px] font-semibold text-[var(--ws-ink)]">
                  Tanyakan hal spesifik tentang teks yang dipilih
                </p>
                <div className="flex flex-wrap gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        setQuestion(prompt);
                        void submitQuestion(prompt);
                      }}
                      className="ws-interactive min-h-[36px] rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 py-1.5 text-left text-[12.5px] font-medium text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-[12px] bg-[var(--ws-hero-bg)] px-4 py-3 text-[14px] leading-[1.55] text-white">
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      </div>
                    </div>
                  ) : (
                    <article
                      key={msg.id}
                      aria-label="Jawaban Juriscope"
                      className="space-y-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-[var(--ws-ink)]">
                          Juriscope
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            msg.mode === "fallback"
                              ? "bg-[var(--diff-warn-bg)] text-[#111211]"
                              : "bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
                          }`}
                        >
                          {msg.mode === "fallback"
                            ? "Mode fallback (ringkasan sumber)"
                            : "Berdasarkan teks sumber"}
                        </span>
                      </div>

                      <p className="whitespace-pre-wrap break-words text-[14px] leading-[1.65] text-[var(--ws-ink)]">
                        {msg.content}
                      </p>

                      {msg.citations && msg.citations.length > 0 ? (
                        <div className="space-y-2 border-t border-[var(--ws-border)] pt-3">
                          <p className="text-[12px] font-semibold text-[var(--ws-ink-muted)]">
                            Sumber & sitasi yang dipakai
                          </p>
                          <div className="grid grid-cols-1 gap-2">
                            {msg.citations.map((citation, index) => (
                              <CitationCard
                                key={`${citation.unitId}-${citation.side}-${index}`}
                                citation={citation}
                              />
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </article>
                  ),
                )}
              </div>
            )}

            {sending ? (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-2 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] px-3.5 py-2.5 text-[13px] text-[var(--ws-ink-muted)]"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Menyusun jawaban dari teks sumber...</span>
              </div>
            ) : null}

            {sendError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-3 text-[13px] text-[var(--diff-del-ink)]"
              >
                <span>{sendError}</span>
                {lastFailedQuestion ? (
                  <button
                    type="button"
                    onClick={() => void submitQuestion(lastFailedQuestion)}
                    className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-white"
                  >
                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Coba lagi</span>
                  </button>
                ) : null}
              </div>
            ) : null}

            <div ref={listEndRef} />
          </div>

          {/* Input bar */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-[var(--ws-border)] p-3.5 sm:p-4"
          >
            <div className="flex items-center gap-2 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] pl-3.5 pr-1.5 py-1.5 focus-within:border-[var(--ws-ink)]">
              <label htmlFor="assistant-question-input" className="sr-only">
                Tanya tentang pasal ini
              </label>
              <input
                ref={inputRef}
                id="assistant-question-input"
                type="text"
                maxLength={2000}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                disabled={sending}
                placeholder="Tanya tentang pasal ini"
                className="min-h-[36px] min-w-0 flex-1 bg-transparent text-[16px] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] lg:text-[14px]"
              />
              <button
                type="submit"
                disabled={sending || !question.trim()}
                aria-label="Kirim pertanyaan"
                className="ws-interactive flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[8px] bg-[var(--ws-ink)] text-white hover:bg-[#2a2a2a] disabled:opacity-45"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>

        {/* Right sidebar: Riwayat percakapan (Frame 16) */}
        <aside
          aria-label="Riwayat percakapan"
          className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
        >
          <div className="flex items-center gap-2 text-[15px] font-bold text-[var(--ws-ink)]">
            <History className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
            <h2>Riwayat percakapan</h2>
          </div>

          <ul className="mt-3 divide-y divide-[var(--ws-border)]">
            {sessions.map((item) => {
              const active = item.id === session.id;
              const itemMeta = contextMetadata(item.context);
              return (
                <li key={item.id}>
                  <Link
                    href={`/asisten/${item.id}`}
                    aria-current={active ? "page" : undefined}
                    title={item.title}
                    className={`ws-interactive flex items-start gap-2.5 rounded-[8px] px-2.5 py-2.5 ${
                      active ? "bg-[#f3f3f1]" : "hover:bg-[#f7f7f7]"
                    }`}
                  >
                    <MessageSquare
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-[13.5px] text-[var(--ws-ink)] ${
                          active ? "font-bold" : "font-semibold"
                        }`}
                        title={item.title}
                      >
                        {item.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--ws-ink-muted)]">
                        {itemMeta.kindLabel}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </div>
  );
}
