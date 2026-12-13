"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  Bookmark,
  Check,
  Copy,
  CornerDownRight,
  Download,
  FileDiff,
  FileText,
  Globe,
  History,
  Home,
  Link2,
  LogIn,
  LogOut,
  MessageSquare,
  Minus,
  PanelLeft,
  Plus,
  RotateCw,
  Send,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import JuriscopeMark from "@/components/juriscope-mark";
import { JuriscopeAvatar } from "@/components/ui/juriscope-avatar";
import { signOut, useSession } from "@/lib/auth-client";
import { toUnifiedPasalHref } from "@/lib/regulation-search";
import {
  hasFallbackSourceSummary,
  shouldShowAssistantActions,
  type ChatContext,
  type ChatMessage,
  type ChatSession,
  type SourceCitation,
} from "@/lib/workspace/contract";
import {
  ASSISTANT_MOCK_THREADS,
  ASSISTANT_STARTER_PROMPTS,
  blocksToPlainText,
  generateMockAssistantReply,
  type AssistantContentBlock,
  type AssistantInlineSegment,
  type AssistantMessageWithBlocks,
  type AssistantMockContext,
} from "./assistant-mock";
import { clearPendingIntent, readPendingIntent } from "./pending-intent";
import type {
  AssistantDetailPageData,
  AssistantListPageData,
  WorkspaceNavKey,
  WorkspaceUser,
} from "./types";
import { WorkspaceErrorCard } from "./workspace-error-card";

export type AssistantSimulationMode = "loading" | "gagal" | "rujukan" | null;
type FeedbackVote = "up" | "down" | null;

const HISTORY_COLLAPSED_KEY = "juriscope:assistant-history-collapsed";

type RailNavItem = {
  key: WorkspaceNavKey | "explore";
  label: string;
  href: string;
  icon: typeof Home;
};

const RAIL_NAV_ITEMS: RailNavItem[] = [
  { key: "overview", label: "Ringkasan", href: "/ruang-kerja", icon: Home },
  { key: "collection", label: "Koleksi saya", href: "/koleksi", icon: Bookmark },
  { key: "compare", label: "Bandingkan versi", href: "/bandingkan", icon: FileDiff },
  { key: "assistant", label: "Tanya Juris", href: "/asisten", icon: MessageSquare },
  { key: "activity", label: "Aktivitas saya", href: "/aktivitas", icon: History },
  { key: "explore", label: "Jelajahi regulasi", href: "/jelajah", icon: Globe },
];

function userInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed[0].toUpperCase() : "J";
}

function isSameCalendarDay(iso: string, reference: Date): boolean {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return false;
  return (
    parsed.getFullYear() === reference.getFullYear() &&
    parsed.getMonth() === reference.getMonth() &&
    parsed.getDate() === reference.getDate()
  );
}

function formatContextFromChat(title: string, ctx: ChatContext): AssistantMockContext | null {
  if (ctx.kind === "general") return null;
  const cleanTitle = title.replace(/\s*[—–-]\s*(Pasal\b)/i, ", $1");
  if (ctx.kind === "comparison") {
    const ref = "ref" in ctx ? ctx.ref : ctx.comparisonId;
    return {
      label: cleanTitle,
      href: `/bandingkan/${ref}`,
      selectedText: "selectedText" in ctx ? ctx.selectedText : undefined,
    };
  }
  const rawHref = "href" in ctx ? ctx.href : `/regulasi/${ctx.ref.replace(/^\//, "")}`;
  return {
    label: cleanTitle,
    href: toUnifiedPasalHref(rawHref),
    selectedText: "selectedText" in ctx ? ctx.selectedText : undefined,
  };
}

function InlineSegments({ segments }: { segments: AssistantInlineSegment[] }) {
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.type === "bold") {
          return (
            <strong key={idx} className="font-semibold text-[var(--ws-ink)]">
              {seg.text}
            </strong>
          );
        }
        if (seg.type === "citation") {
          return (
            <Link
              key={idx}
              href={toUnifiedPasalHref(seg.href)}
              className="font-medium text-[var(--ws-ink)] underline decoration-[var(--ws-ink-muted)] underline-offset-4 hover:decoration-[var(--ws-ink)]"
            >
              {seg.label}
            </Link>
          );
        }
        return <span key={idx}>{seg.text}</span>;
      })}
    </>
  );
}

function AssistantStructuredBody({
  blocks,
  fallbackContent,
  citations,
}: {
  blocks?: AssistantContentBlock[];
  fallbackContent: string;
  citations: SourceCitation[];
}) {
  if (!blocks || blocks.length === 0) {
    let activeSectionHeading = "";
    return (
      <div className="space-y-3 break-words text-[14px] leading-[1.65] text-[var(--ws-ink)]">
        {fallbackContent.split("\n\n").map((section, index) => {
          if (section.startsWith("## ")) {
            activeSectionHeading = section.slice(3).trim();
            return <h3 key={index} className="text-[16px] font-bold">{activeSectionHeading}</h3>;
          }
          const allowCitationLinks = activeSectionHeading === "Jawaban singkat" ||
            activeSectionHeading === "Langkah yang perlu dicek";
          return (
            <p key={index} className="whitespace-pre-wrap">
              {allowCitationLinks
                ? section.split(/(\[\d+\])/g).map((part, i) => {
                    const marker = /^\[(\d+)\]$/.exec(part);
                    const source = marker && citations[Number(marker[1]) - 1];
                    return source ? <Link key={i} href={toUnifiedPasalHref(source.href)} aria-label={source.label}
                      target={source.href.startsWith("https://") ? "_blank" : undefined} rel="noreferrer"
                      title={source.label} className="font-semibold underline underline-offset-2">{part}</Link> : part;
                  })
                : section}
            </p>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-3 text-[14px] leading-[1.65] text-[var(--ws-ink)]">
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          return (
            <h3
              key={idx}
              className="pt-1 text-[15.5px] font-bold leading-[1.35] text-[var(--ws-ink)] sm:text-[16px]"
            >
              {block.text}
            </h3>
          );
        }
        if (block.type === "ordered-list") {
          return (
            <ol key={idx} className="list-decimal space-y-2.5 pl-5">
              {block.items.map((itemSegments, itemIdx) => (
                <li key={itemIdx} className="pl-1">
                  <InlineSegments segments={itemSegments} />
                </li>
              ))}
            </ol>
          );
        }
        return (
          <p key={idx} className="break-words">
            <InlineSegments segments={block.segments} />
          </p>
        );
      })}
    </div>
  );
}

function ExpandableCitationCard({
  citation,
  defaultExpanded = false,
  showVersionBadge = false,
}: {
  citation: SourceCitation;
  defaultExpanded?: boolean;
  showVersionBadge?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div className="rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)]">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <Link
          href={toUnifiedPasalHref(citation.href)}
          target={citation.href.startsWith("https://") ? "_blank" : undefined}
          rel="noreferrer"
          className="ws-interactive inline-flex min-w-0 flex-1 items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ws-ink)] hover:underline hover:underline-offset-2"
        >
          <Link2
            className="h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]"
            aria-hidden="true"
          />
          <span className="truncate">{citation.label}</span>
          {showVersionBadge ? (
            <span className="shrink-0 rounded-full bg-[var(--ws-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--ws-ink-muted)]">
              {citation.side === "before" ? "Versi lama" : "Versi baru"}
            </span>
          ) : null}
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
          className="ws-interactive flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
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
            href={toUnifiedPasalHref(citation.href)}
            target={citation.href.startsWith("https://") ? "_blank" : undefined}
            rel="noreferrer"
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

function formatDownloadMarkdown(
  message: AssistantMessageWithBlocks,
  questionText?: string,
): string {
  const lines: string[] = ["# Jawaban Juris", ""];
  if (questionText) {
    lines.push(`**Pertanyaan:** ${questionText}`, "");
  }
  lines.push(blocksToPlainText(message.blocks, message.content), "");
  if (message.citations && message.citations.length > 0) {
    lines.push("## Sumber", "");
    for (const c of message.citations) {
      lines.push(`- **${c.label}** (${c.href})`);
      lines.push(`  > ${c.quote}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

function AssistantMessageActions({
  message,
  questionText,
  vote,
  onVote,
}: {
  message: AssistantMessageWithBlocks;
  questionText?: string;
  vote: FeedbackVote;
  onVote: (next: "up" | "down") => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const body = blocksToPlainText(message.blocks, message.content);
    const sources =
      message.citations && message.citations.length > 0
        ? "\n\nSumber:\n" +
          message.citations.map((c) => `- ${c.label}: ${c.href}`).join("\n")
        : "";
    try {
      await navigator.clipboard?.writeText(`${body}${sources}`);
    } catch {
      // Clipboard may be restricted in headless contexts; still show local feedback.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function handleDownload() {
    const markdown = formatDownloadMarkdown(message, questionText);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = "jawaban-juris.md";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }

  const baseActionClass =
    "ws-interactive inline-flex min-h-[32px] items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] font-medium";

  return (
    <div
      role="group"
      aria-label="Tindakan jawaban"
      className="flex flex-wrap items-center gap-1.5 border-t border-[var(--ws-border)] pt-2.5"
    >
      <button
        type="button"
        aria-pressed={vote === "up"}
        onClick={() => onVote("up")}
        className={`${baseActionClass} ${
          vote === "up"
            ? "border-[var(--ws-ink)] bg-[var(--ws-surface-muted)] font-semibold text-[var(--ws-ink)]"
            : "border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink-muted)] hover:border-[var(--ws-ink)] hover:text-[var(--ws-ink)]"
        }`}
      >
        <ThumbsUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Puas</span>
      </button>

      <button
        type="button"
        aria-pressed={vote === "down"}
        onClick={() => onVote("down")}
        className={`${baseActionClass} ${
          vote === "down"
            ? "border-[var(--ws-ink)] bg-[var(--ws-surface-muted)] font-semibold text-[var(--ws-ink)]"
            : "border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink-muted)] hover:border-[var(--ws-ink)] hover:text-[var(--ws-ink)]"
        }`}
      >
        <ThumbsDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Tidak Puas</span>
      </button>

      <span
        aria-hidden="true"
        className="mx-1 hidden h-4 w-px bg-[var(--ws-border)] sm:inline-block"
      />

      <button
        type="button"
        onClick={() => void handleCopy()}
        className={`${baseActionClass} border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink-muted)] hover:border-[var(--ws-ink)] hover:text-[var(--ws-ink)]`}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--ws-ink)]" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{copied ? "Tersalin" : "Salin"}</span>
      </button>

      <button
        type="button"
        onClick={handleDownload}
        className={`${baseActionClass} border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink-muted)] hover:border-[var(--ws-ink)] hover:text-[var(--ws-ink)]`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Unduh</span>
      </button>
    </div>
  );
}

interface AssistantWorkspaceProps {
  user: WorkspaceUser | null;
  loginCallbackURL: string;
  sessionsState: AssistantListPageData["sessions"];
  activeSession?: ChatSession;
  initialMessages?: ChatMessage[];
  initialContext?: AssistantMockContext | null;
  initialSimulation?: AssistantSimulationMode;
}

export function AssistantWorkspace({
  user,
  loginCallbackURL,
  sessionsState,
  activeSession,
  initialMessages = [],
  initialContext = null,
  initialSimulation = null,
}: AssistantWorkspaceProps) {
  const router = useRouter();
  useSession();
  const initialThreadFromSim =
    initialSimulation === "rujukan" ? ASSISTANT_MOCK_THREADS[0] : null;

  const derivedSessionContext = useMemo(
    () =>
      activeSession
        ? formatContextFromChat(activeSession.title, activeSession.context)
        : null,
    [activeSession],
  );

  const [messages, setMessages] = useState<AssistantMessageWithBlocks[]>(() => {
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
  const sessionIdRef = useRef(activeSession?.id);
  const contextRef = useRef<ChatContext | null>(null);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(initialSimulation === "loading");
  const sendingRef = useRef(false);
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
  const [feedbackByMessage, setFeedbackByMessage] = useState<
    Record<string, FeedbackVote>
  >({});
  const [sourcesOpenByMessage, setSourcesOpenByMessage] = useState<
    Record<string, boolean>
  >(() =>
    initialSimulation === "rujukan" && initialThreadFromSim?.messages[1]
      ? { [initialThreadFromSim.messages[1].id]: true }
      : {},
  );
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [historyCollapsed, setHistoryCollapsed] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [simulateNextError, setSimulateNextError] = useState(false);
  const [devPopoverOpen, setDevPopoverOpen] = useState(false);
  const [mobileViewportHeight, setMobileViewportHeight] = useState<number | null>(
    null,
  );

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const historyTriggerRef = useRef<HTMLButtonElement | null>(null);
  const historyCloseRef = useRef<HTMLButtonElement | null>(null);
  const wasHistoryOpenRef = useRef(false);

  const syncTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el || typeof window === "undefined") return;
    el.style.height = "auto";
    const isDesktop = window.innerWidth >= 1024;
    const linePx = isDesktop ? 21 : 24;
    const maxLines = isDesktop ? 8 : 5;
    const maxByLines = linePx * maxLines + 12;
    const viewportH = window.visualViewport?.height ?? window.innerHeight;
    const maxByViewport = Math.floor(viewportH * 0.4);
    const maxPx = Math.max(40, Math.min(maxByLines, maxByViewport));
    const nextHeight = Math.min(el.scrollHeight, maxPx);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxPx ? "auto" : "hidden";
  }, []);

  // Sync collapsible history state from localStorage without SSR mismatch.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(HISTORY_COLLAPSED_KEY);
      if (saved === "1") setHistoryCollapsed(true);
    } catch {
      // Ignore storage access failures.
    }
  }, []);

  // Track mobile visualViewport height so soft keyboard never hides composer.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const updateHeight = () => {
      if (window.innerWidth >= 1024) {
        setMobileViewportHeight(null);
        return;
      }
      const nextHeight = window.visualViewport?.height ?? window.innerHeight;
      setMobileViewportHeight(Math.round(nextHeight));
    };
    updateHeight();
    const vv = window.visualViewport;
    window.addEventListener("resize", updateHeight);
    vv?.addEventListener("resize", updateHeight);
    vv?.addEventListener("scroll", updateHeight);
    return () => {
      window.removeEventListener("resize", updateHeight);
      vv?.removeEventListener("resize", updateHeight);
      vv?.removeEventListener("scroll", updateHeight);
    };
  }, []);

  // Pick up pending "Tanya Juris" intent if navigated without server session creation.
  useEffect(() => {
    if (activeSession) return;
    const pending = readPendingIntent();
    if (!pending || pending.kind !== "start_chat") return;
    clearPendingIntent();
    contextRef.current = pending.context;
    setContextChip(formatContextFromChat(pending.title, pending.context));
  }, [activeSession]);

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

  useEffect(() => {
    syncTextareaHeight();
  }, [question, isNewChat, syncTextareaHeight]);

  const syncScrollBottomState = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) {
      setShowScrollBottom(false);
      return;
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 72);
  }, []);

  useEffect(() => {
    syncScrollBottomState();
  }, [messages, sending, sendError, sourcesOpenByMessage, syncScrollBottomState]);

  function toggleHistoryCollapsed() {
    setHistoryCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(HISTORY_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage failures.
      }
      return next;
    });
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      router.push("/");
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  }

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

  async function sendTurn(
    textToSend: string,
    attempt: number,
    appendUserMessage: boolean,
  ) {
    const trimmed = textToSend.trim();
    if (!trimmed || sending || sendingRef.current) return;
    if (trimmed.length > 2000) {
      setSendError("Pertanyaan maksimal 2.000 karakter.");
      return;
    }

    if (appendUserMessage) {
      const userMessage: AssistantMessageWithBlocks = {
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

    const shouldFailThisSend = appendUserMessage && simulateNextError;
    if (shouldFailThisSend) {
      setSimulateNextError(false);
    }

    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    setFailedRetryState(null);
    scrollToBottom();

    if (!initialSimulation && !activeMockThreadId && !shouldFailThisSend) {
      try {
        if (!sessionIdRef.current) {
          const response = await fetch("/api/chat/sessions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: contextChip?.label ?? trimmed.slice(0, 100), context: contextRef.current ?? { kind: "general" } }),
          });
          if (!response.ok) throw new Error("Sesi belum bisa dibuat.");
          const session: ChatSession = await response.json();
          sessionIdRef.current = session.id;
        }
        const id = sessionIdRef.current;
        const response = await fetch(`/api/chat/sessions/${id}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: trimmed }),
        });
        if (!response.ok) throw new Error("Jawaban belum bisa dimuat.");
        const data = (await response.json()) as {
          mode?: ChatMessage["mode"];
          reason?: ChatMessage["reason"];
          citations?: AssistantMessageWithBlocks["citations"];
          message?: AssistantMessageWithBlocks;
        };
        const msgId = data.message?.id ?? `assistant-${Date.now()}`;
        const assistantMessage: AssistantMessageWithBlocks = data.message ?? {
          id: msgId,
          sessionId: id,
          ownerId: activeSession?.ownerId ?? "local-user",
          role: "assistant",
          content: "",
          mode: data.mode ?? "fallback",
          reason: data.reason,
          citations: data.citations ?? [],
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMessage]);
        setSourcesOpenByMessage((prev) => ({ ...prev, [msgId]: false }));
        if (!activeSession) router.replace(`/asisten/${id}`);
      } catch {
        setSendError("Jawaban belum bisa dimuat. Pertanyaanmu bisa dikirim ulang.");
        setFailedRetryState({ question: trimmed, attempt });
      } finally {
        sendingRef.current = false;
        setSending(false);
        scrollToBottom();
      }
      return;
    }

    const reply = await generateMockAssistantReply({
      question: trimmed,
      context: contextChip,
      attempt,
      forceFail: shouldFailThisSend,
    });
    sendingRef.current = false;

    if (!reply.ok) {
      setSendError(reply.error);
      setFailedRetryState({ question: trimmed, attempt });
      setSending(false);
      scrollToBottom();
      return;
    }

    const msgId = `local-assistant-${Date.now()}`;
    const assistantMessage: AssistantMessageWithBlocks = {
      id: msgId,
      sessionId: activeSession?.id ?? "local-preview",
      ownerId: activeSession?.ownerId ?? "local-user",
      role: "assistant",
      content: reply.content,
      blocks: reply.blocks,
      mode: "ai",
      citations: reply.citations,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, assistantMessage]);
    setSourcesOpenByMessage((prev) => ({ ...prev, [msgId]: false }));
    setSending(false);
    scrollToBottom();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void sendTurn(question, 1, true);
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!sending && question.trim()) {
        void sendTurn(question, 1, true);
      }
    }
  }

  function handleRetry() {
    if (!failedRetryState || sending) return;
    void sendTurn(failedRetryState.question, failedRetryState.attempt + 1, false);
  }

  function handleStartFresh() {
    if (activeSession) {
      router.push("/asisten");
      return;
    }
    if (sending) return;
    sessionIdRef.current = undefined;
    contextRef.current = null;
    setContextChip(null);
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

  function handleVote(messageId: string, vote: "up" | "down") {
    setFeedbackByMessage((prev) => ({
      ...prev,
      [messageId]: prev[messageId] === vote ? null : vote,
    }));
  }

  const realSessions =
    sessionsState.status === "ready" ? sessionsState.data : [];

  const groupedRealSessions = useMemo(() => {
    const now = new Date();
    const today: ChatSession[] = [];
    const last7Days: ChatSession[] = [];
    for (const s of realSessions) {
      if (isSameCalendarDay(s.updatedAt, now)) {
        today.push(s);
      } else {
        last7Days.push(s);
      }
    }
    return { today, last7Days };
  }, [realSessions]);

  const mockToday = ASSISTANT_MOCK_THREADS.filter((t) => t.group === "Hari ini");
  const mockLast7 = ASSISTANT_MOCK_THREADS.filter(
    (t) => t.group === "7 hari terakhir",
  );

  const historyPanelBody = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="p-2.5">
        {activeSession ? (
          <Link
            href="/asisten"
            onClick={() => setMobileHistoryOpen(false)}
            className="ws-interactive flex min-h-[38px] w-full items-center gap-2.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-3 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Percakapan baru</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={handleStartFresh}
            className={`ws-interactive flex min-h-[38px] w-full items-center gap-2.5 rounded-[10px] px-3 text-[13px] ${
              isNewChat && !activeMockThreadId
                ? "border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] font-semibold text-[var(--ws-ink)]"
                : "border border-transparent font-medium text-[var(--ws-ink)] hover:bg-[var(--ws-bg)]"
            }`}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Percakapan baru</span>
          </button>
        )}
      </div>

      <div className="h-px w-full bg-[var(--ws-border)]" />

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-3">
        {sessionsState.status === "error" ? (
          <WorkspaceErrorCard
            title="Riwayat gagal dimuat"
            message={sessionsState.message}
          />
        ) : realSessions.length > 0 ? (
          <div className="space-y-4">
            {groupedRealSessions.today.length > 0 ? (
              <div className="space-y-1">
                <p className="px-2 text-[11px] font-semibold text-[var(--ws-ink-subtle)]">
                  Hari ini
                </p>
                <ul className="space-y-0.5">
                  {groupedRealSessions.today.map((item) => {
                    const isActive = activeSession?.id === item.id;
                    return (
                      <li key={item.id}>
                        <Link
                          href={`/asisten/${item.id}`}
                          onClick={() => setMobileHistoryOpen(false)}
                          aria-current={isActive ? "page" : undefined}
                          title={item.title}
                          className={`ws-interactive block truncate rounded-[10px] px-2.5 py-2 text-[13px] ${
                            isActive
                              ? "bg-[var(--ws-surface-muted)] font-semibold text-[var(--ws-ink)]"
                              : "font-normal text-[var(--ws-ink)] hover:bg-[var(--ws-bg)]"
                          }`}
                        >
                          {item.title}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {groupedRealSessions.last7Days.length > 0 ? (
              <div className="space-y-1">
                <p className="px-2 text-[11px] font-semibold text-[var(--ws-ink-subtle)]">
                  7 hari terakhir
                </p>
                <ul className="space-y-0.5">
                  {groupedRealSessions.last7Days.map((item) => {
                    const isActive = activeSession?.id === item.id;
                    return (
                      <li key={item.id}>
                        <Link
                          href={`/asisten/${item.id}`}
                          onClick={() => setMobileHistoryOpen(false)}
                          aria-current={isActive ? "page" : undefined}
                          title={item.title}
                          className={`ws-interactive block truncate rounded-[10px] px-2.5 py-2 text-[13px] ${
                            isActive
                              ? "bg-[var(--ws-surface-muted)] font-semibold text-[var(--ws-ink)]"
                              : "font-normal text-[var(--ws-ink)] hover:bg-[var(--ws-bg)]"
                          }`}
                        >
                          {item.title}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        ) : initialSimulation ? (
          <div className="space-y-4">
            {[
              { label: "Hari ini", items: mockToday },
              { label: "7 hari terakhir", items: mockLast7 },
            ].map((group) => (
              <div key={group.label} className="space-y-1">
                <p className="px-2 text-[11px] font-semibold text-[var(--ws-ink-subtle)]">
                  {group.label}
                </p>
                <ul className="space-y-0.5">
                  {group.items.map((thread) => {
                    const isActive = activeMockThreadId === thread.id;
                    return (
                      <li key={thread.id}>
                        <button
                          type="button"
                          onClick={() => handleOpenMockThread(thread.id)}
                          aria-current={isActive ? "true" : undefined}
                          title={thread.title}
                          className={`ws-interactive block w-full truncate rounded-[10px] px-2.5 py-2 text-left text-[13px] ${
                            isActive
                              ? "bg-[var(--ws-surface-muted)] font-semibold text-[var(--ws-ink)]"
                              : "font-normal text-[var(--ws-ink)] hover:bg-[var(--ws-bg)]"
                          }`}
                        >
                          {thread.title}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-2 text-[13px] text-[var(--ws-ink-muted)]">Belum ada percakapan.</p>
        )}
      </div>
    </div>
  );

  const composerElement = (
    <form
      onSubmit={handleSubmit}
      className={
        isNewChat
          ? "w-full shrink-0 px-3 pb-1 pt-2 lg:max-w-[760px] lg:px-0 lg:py-0"
          : "mx-auto w-full max-w-[760px] shrink-0 px-3 pb-1.5 pt-2 sm:px-6 sm:pb-2"
      }
    >
      {/* Context chip above input when opened from Tanya Juris */}
      {contextChip && messages.length === 0 ? (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] py-1 pl-2.5 pr-1 text-[12px] font-semibold text-[var(--ws-ink)]">
            {activeSession?.context.kind === "comparison" ? (
              <FileDiff
                className="h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]"
                aria-hidden="true"
              />
            ) : (
              <FileText
                className="h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]"
                aria-hidden="true"
              />
            )}
            <span className="truncate">{contextChip.label}</span>
            <button
              type="button"
              onClick={() => {
                if (activeSession) {
                  router.push("/asisten");
                  return;
                }
                contextRef.current = null;
                setContextChip(null);
              }}
              aria-label={`Lepas konteks ${contextChip.label}`}
              className="ws-interactive flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--ws-ink-muted)] hover:bg-black/[0.08] hover:text-[var(--ws-ink)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
        </div>
      ) : null}

      <div className="ws-composer-box flex items-end gap-2 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] py-2 pl-4 pr-2 shadow-[0_2px_12px_rgba(17,18,17,0.05)]">
        <label htmlFor="assistant-question-input" className="sr-only">
          Tanya tentang pasal ini
        </label>
        <textarea
          ref={textareaRef}
          id="assistant-question-input"
          rows={1}
          maxLength={2000}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onInput={syncTextareaHeight}
          onKeyDown={handleTextareaKeyDown}
          disabled={sending}
          placeholder="Tanya tentang pasal ini"
          className="ws-composer-textarea min-h-[38px] min-w-0 flex-1 overflow-y-hidden bg-transparent py-1.5 text-[16px] leading-[1.45] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] focus-visible:outline-none lg:text-[14px]"
        />
        <button
          type="submit"
          disabled={sending || !question.trim()}
          aria-label="Kirim pertanyaan"
          className="ws-interactive flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[10px] bg-[var(--ws-ink)] text-white hover:bg-[var(--ws-ink)]/85 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </form>
  );

  const exampleQuestionsList = (
    <div
      aria-label="Contoh pertanyaan hukum"
      className="ws-assistant-examples w-full max-w-[760px] shrink-0 px-4 pb-2 lg:mt-6 lg:px-0 lg:pb-0"
    >
      <ul className="space-y-1">
        {ASSISTANT_STARTER_PROMPTS.map((prompt) => (
          <li key={prompt.id}>
            <button
              type="button"
              disabled={sending}
              onClick={() => void sendTurn(prompt.label, 1, true)}
              className="ws-interactive flex w-full items-start gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13.5px] leading-[1.4] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-bg)] hover:text-[var(--ws-ink)]"
            >
              <CornerDownRight
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-faint)]"
                aria-hidden="true"
              />
              <span>{prompt.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div
      className="ws-root flex h-dvh w-full overflow-hidden bg-[var(--ws-surface)]"
      style={
        mobileViewportHeight ? { height: `${mobileViewportHeight}px` } : undefined
      }
    >
      {/* Desktop narrow icon rail (Lexpand / Muse style) */}
      <aside
        aria-label="Navigasi ruang kerja"
        className="hidden w-[58px] shrink-0 flex-col items-center justify-between border-r border-[var(--ws-border)] bg-[var(--ws-sidebar)] py-3 lg:flex"
      >
        <div className="flex flex-col items-center gap-2">
          <Link
            href="/ruang-kerja"
            aria-label="Juriscope — Ringkasan ruang kerja"
            title="Juriscope"
            className="ws-interactive flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--ws-ink)] hover:bg-black/[0.05]"
          >
            <JuriscopeMark size={22} />
          </Link>

          <button
            type="button"
            onClick={toggleHistoryCollapsed}
            aria-label={historyCollapsed ? "Buka panel riwayat" : "Lipat panel riwayat"}
            aria-expanded={!historyCollapsed}
            title={historyCollapsed ? "Buka panel riwayat" : "Lipat panel riwayat"}
            className="ws-interactive flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--ws-ink-muted)] hover:bg-black/[0.05] hover:text-[var(--ws-ink)]"
          >
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div
            role="separator"
            className="my-1 h-px w-6 bg-[var(--ws-border-subtle)]"
          />

          <nav aria-label="Menu utama" className="flex flex-col items-center gap-1.5">
            {RAIL_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.key === "assistant";
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-label={item.label}
                  title={item.label}
                  aria-current={isActive ? "page" : undefined}
                  className={`ws-interactive flex h-9 w-9 items-center justify-center rounded-[10px] ${
                    isActive
                      ? "border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)] shadow-[0_1px_3px_rgba(17,18,17,0.06)]"
                      : "border border-transparent text-[var(--ws-ink-muted)] hover:bg-black/[0.05] hover:text-[var(--ws-ink)]"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Account trigger at bottom of rail */}
        <div className="relative">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-label={`Akun ${user.name}`}
                aria-expanded={accountMenuOpen}
                title={user.name}
                className="ws-interactive flex h-9 w-9 items-center justify-center rounded-full bg-[var(--ws-hero-bg)] text-[13px] font-bold text-white hover:opacity-90"
              >
                {userInitial(user.name)}
              </button>

              {accountMenuOpen ? (
                <div
                  role="dialog"
                  aria-label="Menu akun"
                  className="absolute bottom-0 left-[calc(100%+8px)] z-40 w-56 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-3 shadow-[0_10px_28px_rgba(17,18,17,0.14)]"
                >
                  <p
                    className="truncate text-[13px] font-semibold text-[var(--ws-ink)]"
                    title={user.name}
                  >
                    {user.name}
                  </p>
                  <p className="truncate text-[11.5px] text-[var(--ws-ink-muted)]">
                    {user.accountLabel}
                  </p>
                  <div className="my-2.5 h-px w-full bg-[var(--ws-border)]" />
                  <div className="space-y-1">
                    <Link
                      href="/"
                      className="ws-interactive flex min-h-[34px] items-center rounded-[10px] px-2 text-[12.5px] font-medium text-[var(--ws-ink)] hover:bg-[var(--ws-bg)]"
                    >
                      Beranda publik
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      disabled={signingOut}
                      className="ws-interactive flex min-h-[34px] w-full items-center gap-2 rounded-[10px] px-2 text-left text-[12.5px] font-medium text-[var(--ws-ink)] hover:bg-[var(--ws-bg)] disabled:opacity-50"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{signingOut ? "Keluar..." : "Keluar"}</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <Link
              href={`/masuk?callbackURL=${encodeURIComponent(loginCallbackURL)}`}
              aria-label="Masuk"
              title="Masuk"
              className="ws-interactive flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)] hover:bg-black/[0.04]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </aside>

      {/* Desktop collapsible history panel */}
      <aside
        aria-label="Riwayat percakapan"
        aria-hidden={historyCollapsed}
        className={`hidden shrink-0 flex-col bg-[var(--ws-surface)] transition-[width,opacity] duration-200 lg:flex ${
          historyCollapsed
            ? "invisible pointer-events-none w-0 overflow-hidden border-r-0 opacity-0"
            : "visible w-[252px] border-r border-[var(--ws-border)] opacity-100"
        }`}
      >
        <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-[var(--ws-border)] px-3.5">
          <span className="ws-serif text-[20px] leading-none tracking-[-0.02em] text-[var(--ws-ink)]">
            Juriscope
          </span>
        </div>
        {historyPanelBody}
      </aside>

      {/* Full-screen borderless main chat area */}
      <main
        aria-label="Percakapan Juris"
        className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--ws-surface)]"
      >
        {/* Mobile top-left history drawer trigger */}
        <div className="absolute left-3 top-3 z-20 lg:hidden">
          <button
            ref={historyTriggerRef}
            type="button"
            onClick={() => setMobileHistoryOpen(true)}
            aria-label="Buka riwayat percakapan"
            aria-expanded={mobileHistoryOpen}
            aria-controls="mobile-assistant-history"
            className="ws-interactive flex h-10 w-10 items-center justify-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)]/95 text-[var(--ws-ink)] shadow-[0_2px_8px_rgba(17,18,17,0.06)]"
          >
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Single discreet Pratinjau pill in top-right corner */}
        {initialSimulation ? <div className="absolute right-3 top-3.5 z-20 sm:right-5">
          <button
            type="button"
            onClick={() => setDevPopoverOpen((prev) => !prev)}
            aria-expanded={devPopoverOpen}
            title="Pratinjau antarmuka dengan respons contoh lokal"
            className="ws-interactive inline-flex items-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--ws-ink-muted)] hover:border-[var(--ws-ink)] hover:text-[var(--ws-ink)]"
          >
            Pratinjau
          </button>

          {devPopoverOpen ? (
            <div
              role="dialog"
              aria-label="Opsi simulasi pratinjau"
              className="absolute right-0 top-full z-30 mt-2 w-64 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-3 shadow-[0_10px_24px_rgba(17,18,17,0.12)]"
            >
              <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-[var(--ws-ink)]">
                <input
                  type="checkbox"
                  checked={simulateNextError}
                  onChange={(event) => setSimulateNextError(event.target.checked)}
                  className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--ws-ink)]"
                  style={{ appearance: "auto" }}
                />
                <span>Simulasi gagal pada kirim berikutnya</span>
              </label>
            </div>
          ) : null}
        </div> : null}

        {isNewChat ? (
          <div className="flex min-h-0 flex-1 flex-col justify-between lg:items-center lg:justify-center lg:overflow-y-auto lg:px-8 lg:py-8">
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-3 pt-16 lg:flex-none lg:items-center lg:overflow-visible lg:px-0 lg:py-0">
              <div className="my-auto flex flex-col items-center">
                <JuriscopeAvatar size="lg" />
                <h1 className="ws-serif mt-3.5 text-center text-[28px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] sm:text-[32px]">
                  Tanya Juris
                </h1>
                <p className="mt-1 text-center text-[13px] font-medium text-[var(--ws-ink-muted)]">
                  Asisten hukum Juriscope
                </p>
              </div>

              <div className="mt-4 lg:hidden">{exampleQuestionsList}</div>
            </div>

            <div className="w-full shrink-0 lg:mt-6 lg:flex lg:max-w-[760px] lg:flex-col lg:items-center">
              {composerElement}
              <div className="hidden w-full lg:block">{exampleQuestionsList}</div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div
                ref={scrollContainerRef}
                onScroll={syncScrollBottomState}
                className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
              >
              {/* Sticky centered Muse-style character identity */}
              <div className="sticky top-0 z-10 flex justify-center border-b border-[var(--ws-border)] bg-[var(--ws-surface)] py-2.5">
                <div className="flex flex-col items-center">
                  <JuriscopeAvatar size="sm" />
                  <span className="-mt-1.5 rounded-full bg-[var(--ws-ink)] px-3 py-0.5 text-[11px] font-semibold leading-[1.3] text-white shadow-[0_2px_8px_rgba(17,18,17,0.18)]">
                    Juris
                  </span>
                </div>
              </div>

              {/* Centered reading column */}
              <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-4 pb-6 pt-2 sm:px-6">
                {messages.map((msg, msgIndex) => {
                  if (msg.role === "user") {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-[14px] bg-[var(--ws-surface-muted)] px-4 py-2.5 text-[14px] leading-[1.55] text-[var(--ws-ink)]">
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        </div>
                      </div>
                    );
                  }

                  const prevUserMsg = [...messages.slice(0, msgIndex)]
                    .reverse()
                    .find((m) => m.role === "user")?.content;
                  const citations = msg.citations ?? [];
                  const isSourcesOpen =
                    sourcesOpenByMessage[msg.id] ??
                    (initialSimulation === "rujukan" && citations.length > 0);

                  return (
                    <article
                      key={msg.id}
                      aria-label="Jawaban Juris"
                      className="flex items-start gap-3"
                    >
                      <JuriscopeAvatar size="sm" className="mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-3">
                        {hasFallbackSourceSummary(msg) ? (
                          <div>
                            <span className="rounded-full bg-[var(--diff-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--cnl-ink)]">
                              Ringkasan sumber
                            </span>
                          </div>
                        ) : null}

                        <AssistantStructuredBody
                          blocks={msg.blocks}
                          fallbackContent={msg.content}
                          citations={citations}
                        />

                        {citations.length > 0 ? (
                          <div className="space-y-2 pt-0.5">
                            <button
                              type="button"
                              aria-expanded={isSourcesOpen}
                              onClick={() =>
                                setSourcesOpenByMessage((prev) => ({
                                  ...prev,
                                  [msg.id]: !isSourcesOpen,
                                }))
                              }
                              className="ws-interactive inline-flex min-h-[32px] items-center gap-1.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] px-3 text-[12px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                            >
                              {isSourcesOpen ? (
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>Sumber ({citations.length})</span>
                            </button>

                            {isSourcesOpen ? (
                              <div className="space-y-2">
                                {citations.map((citation, index) => (
                                  <ExpandableCitationCard
                                    key={`${citation.unitId}-${citation.side}-${index}`}
                                    citation={citation}
                                    showVersionBadge={
                                      activeSession?.context.kind === "comparison" ||
                                      Boolean(contextChip?.href?.startsWith("/bandingkan/")) ||
                                      Boolean(initialThreadFromSim)
                                    }
                                    defaultExpanded={
                                      initialSimulation === "rujukan" && index === 0
                                    }
                                  />
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {shouldShowAssistantActions(msg) ? (
                          <AssistantMessageActions
                            message={msg}
                            questionText={prevUserMsg}
                            vote={feedbackByMessage[msg.id] ?? null}
                            onVote={(next) => handleVote(msg.id, next)}
                          />
                        ) : null}
                      </div>
                    </article>
                  );
                })}

                {sending ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-start gap-3"
                  >
                    <JuriscopeAvatar size="sm" className="mt-0.5" />
                    <div className="flex items-center gap-2 pt-0.5">
                      <div
                        aria-hidden="true"
                        className="inline-flex h-8 items-center gap-1.5 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] px-3.5"
                      >
                        <span className="juriscope-typing-dot size-1.5 rounded-full bg-[var(--ws-ink-muted)]" />
                        <span className="juriscope-typing-dot size-1.5 rounded-full bg-[var(--ws-ink-muted)]" />
                        <span className="juriscope-typing-dot size-1.5 rounded-full bg-[var(--ws-ink-muted)]" />
                      </div>
                      <span className="sr-only">
                        Juris sedang menyusun jawaban
                      </span>
                    </div>
                  </div>
                ) : null}

                {sendError ? (
                  <div role="alert" className="flex items-start gap-3">
                    <JuriscopeAvatar
                      size="sm"
                      blinking={false}
                      className="mt-0.5 opacity-80"
                    />
                    <div className="min-w-0 flex-1 rounded-[12px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-3 text-[13px] text-[var(--diff-del-ink)]">
                      <p>{sendError}</p>
                      {failedRetryState ? (
                        <button
                          type="button"
                          onClick={handleRetry}
                          className="ws-interactive mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-white hover:bg-[var(--ws-ink)]/85"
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
            </div>

              {showScrollBottom ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
                  <button
                    type="button"
                    onClick={scrollToBottom}
                    aria-label="Gulir ke bagian bawah percakapan"
                    className="ws-interactive pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)] shadow-[0_4px_14px_rgba(17,18,17,0.12)] hover:border-[var(--ws-ink)]"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>

            {composerElement}
          </div>
        )}

        <footer className="ws-assistant-footer shrink-0 px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 text-center">
          <p className="text-[11.5px] leading-[1.35] text-[var(--ws-ink-muted)]">
            Jawaban dapat keliru, periksa sumbernya.
          </p>
        </footer>
      </main>

      {/* Mobile history + navigation drawer (< 1024px) */}
      {mobileHistoryOpen ? (
        <div
          id="mobile-assistant-history"
          role="dialog"
          aria-modal="true"
          aria-label="Riwayat percakapan"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div className="flex h-full w-[min(308px,86vw)] flex-col border-r border-[var(--ws-border)] bg-[var(--ws-surface)] shadow-[0_12px_32px_rgba(17,18,17,0.18)]">
            <div className="flex h-[56px] shrink-0 items-center justify-between border-b border-[var(--ws-border)] px-4">
              <span className="inline-flex items-center gap-2 text-[var(--ws-ink)]">
                <JuriscopeMark size={20} />
                <span className="ws-serif text-[20px] leading-none tracking-[-0.02em]">
                  Juriscope
                </span>
              </span>
              <button
                ref={historyCloseRef}
                type="button"
                onClick={() => setMobileHistoryOpen(false)}
                aria-label="Tutup riwayat percakapan"
                className="ws-interactive flex h-[40px] w-[40px] items-center justify-center rounded-full bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {historyPanelBody}

            <div className="border-t border-[var(--ws-border)] bg-[var(--ws-bg)] px-3 py-3">
              <nav aria-label="Menu ruang kerja" className="grid grid-cols-2 gap-1.5">
                {RAIL_NAV_ITEMS.filter((i) => i.key !== "assistant").map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={() => setMobileHistoryOpen(false)}
                      className="ws-interactive flex min-h-[34px] items-center gap-2 rounded-[10px] px-2 text-[12px] font-medium text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface)] hover:text-[var(--ws-ink)]"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--ws-border)] pt-2.5">
                {user ? (
                  <>
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ws-hero-bg)] text-[12px] font-bold text-white"
                      >
                        {userInitial(user.name)}
                      </span>
                      <div className="min-w-0">
                        <p
                          className="truncate text-[12.5px] font-semibold text-[var(--ws-ink)]"
                          title={user.name}
                        >
                          {user.name}
                        </p>
                        <p className="truncate text-[11px] text-[var(--ws-ink-muted)]">
                          {user.accountLabel}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      disabled={signingOut}
                      aria-label="Keluar dari akun"
                      className="ws-interactive flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[var(--ws-ink-muted)] hover:bg-black/[0.05] hover:text-[var(--ws-ink)]"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <Link
                    href={`/masuk?callbackURL=${encodeURIComponent(loginCallbackURL)}`}
                    onClick={() => setMobileHistoryOpen(false)}
                    className="ws-interactive flex min-h-[36px] w-full items-center justify-center gap-2 rounded-full bg-[var(--ws-ink)] px-4 text-[12.5px] font-semibold text-white"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Masuk</span>
                  </Link>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup panel latar"
            onClick={() => setMobileHistoryOpen(false)}
            className="flex-1 bg-black/25"
          />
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
      user={data.user}
      loginCallbackURL="/asisten"
      sessionsState={data.sessions}
      initialContext={initialContext}
      initialSimulation={initialSimulation}
    />
  );
}

export function AssistantChatView({ data }: { data: AssistantDetailPageData }) {
  return (
    <AssistantWorkspace
      user={data.user}
      loginCallbackURL={`/asisten/${data.detail.session.id}`}
      sessionsState={{ status: "ready", data: data.sessions }}
      activeSession={data.detail.session}
      initialMessages={data.detail.messages}
    />
  );
}
