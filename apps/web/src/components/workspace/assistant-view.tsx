"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  Check,
  ChevronRight,
  Copy,
  CornerDownRight,
  Download,
  FileDiff,
  FileText,
  Link2,
  LogIn,
  LogOut,
  Minus,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCw,
  Send,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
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
  type MouseEvent as ReactMouseEvent,
} from "react";
import JuriscopeMark from "@/components/juriscope-mark";
import { JuriscopeAvatar } from "@/components/ui/juriscope-avatar";
import { signOut, useSession } from "@/lib/auth-client";
import { LoginPromptModal } from "@/components/auth/login-prompt-modal";
import { toUnifiedPasalHref } from "@/lib/regulation-search";
import { formatInlineSourceLabel, resolveWebCitationHref } from "@/lib/workspace/citation-links";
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
import { CompareWorkspace } from "./compare-workspace";
import type {
  AssistantDetailPageData,
  AssistantListPageData,
  WorkspaceUser,
} from "./types";
import { WorkspaceErrorCard } from "./workspace-error-card";

export type AssistantSimulationMode = "loading" | "gagal" | "rujukan" | null;
type FeedbackVote = "up" | "down" | null;
type AuthModalMode = "chat" | "compare" | "account";

const AUTH_MODAL_COPY: Record<
  AuthModalMode,
  {
    title: string;
    description: string;
  }
> = {
  chat: {
    title: "Masuk untuk bertanya ke Tanya Juris",
    description:
      "Masuk terlebih dahulu agar percakapan dan rujukan pasalmu dapat diproses dan tersimpan.",
  },
  compare: {
    title: "Masuk untuk membandingkan draf peraturan",
    description:
      "Masuk terlebih dahulu untuk mengunggah draf PDF dan membandingkan perubahan pasal.",
  },
  account: {
    title: "Masuk untuk melanjutkan tindakan ini",
    description:
      "Masuk terlebih dahulu ke akun Juriscope untuk mengakses fitur akun dan simpanan.",
  },
};

const HISTORY_COLLAPSED_KEY = "juriscope:assistant-history-collapsed";

type ChatPrefs = { pinned: string[]; archived: string[] };
const EMPTY_CHAT_PREFS: ChatPrefs = { pinned: [], archived: [] };
type SessionMenuAnchor = { id: string; top: number; left: number };
const SESSION_MENU_WIDTH = 208;
const SESSION_MENU_HEIGHT = 216;

function chatPrefsKey(userId: string): string {
  return `juriscope:chat-prefs:${userId}`;
}

function readChatPrefs(userId: string): ChatPrefs {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(chatPrefsKey(userId)) ?? "null");
    if (!parsed || typeof parsed !== "object") return EMPTY_CHAT_PREFS;
    const ids = (value: unknown) =>
      Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
    const record = parsed as Record<string, unknown>;
    return { pinned: ids(record.pinned), archived: ids(record.archived) };
  } catch {
    return EMPTY_CHAT_PREFS;
  }
}

function toggleId(list: string[], id: string, on: boolean): string[] {
  const rest = list.filter((value) => value !== id);
  return on ? [id, ...rest] : rest;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

const SESSION_MENU_ITEM_CLASS =
  "ws-interactive flex min-h-[36px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[13px] font-medium hover:bg-[var(--ws-surface-muted)] focus-visible:bg-[var(--ws-surface-muted)]";

interface SessionHistoryItemProps {
  item: ChatSession;
  isActive: boolean;
  isPinned: boolean;
  isArchived: boolean;
  menuAnchor: SessionMenuAnchor | null;
  renaming: boolean;
  onNavigate: () => void;
  onToggleMenu: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  onCloseMenu: () => void;
  onPin: () => void;
  onStartRename: () => void;
  onSubmitRename: (title: string) => void;
  onCancelRename: () => void;
  onShare: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

function SessionHistoryItem({
  item,
  isActive,
  isPinned,
  isArchived,
  menuAnchor,
  renaming,
  onNavigate,
  onToggleMenu,
  onCloseMenu,
  onPin,
  onStartRename,
  onSubmitRename,
  onCancelRename,
  onShare,
  onArchive,
  onDelete,
}: SessionHistoryItemProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuOpen = Boolean(menuAnchor);
  const menuId = `session-menu-${item.id}`;

  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [menuOpen]);

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : event.key === "ArrowDown"
            ? (current + 1) % items.length
            : (current - 1 + items.length) % items.length;
    items[next]?.focus();
  }

  function runAction(action: () => void) {
    onCloseMenu();
    action();
  }

  if (renaming) {
    return (
      <li>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("title");
            onSubmitRename(typeof value === "string" ? value : "");
          }}
        >
          <label htmlFor={`rename-${item.id}`} className="sr-only">
            Nama percakapan
          </label>
          <input
            id={`rename-${item.id}`}
            name="title"
            defaultValue={item.title}
            maxLength={120}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            onBlur={(event) => onSubmitRename(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                onCancelRename();
              }
            }}
            className="w-full rounded-[10px] border border-[var(--ws-ink)] bg-[var(--ws-surface)] px-2.5 py-[7px] text-[13px] text-[var(--ws-ink)] focus-visible:outline-none"
          />
        </form>
      </li>
    );
  }

  return (
    <li data-session-menu-root={item.id} className="group relative">
      <Link
        href={`/asisten/${item.id}`}
        onClick={onNavigate}
        aria-current={isActive ? "page" : undefined}
        title={item.title}
        className={`ws-interactive flex items-center gap-1.5 rounded-[10px] py-2 pl-2.5 pr-9 text-[13px] ${
          isActive || menuOpen
            ? "bg-[var(--ws-surface-muted)]"
            : "hover:bg-[var(--ws-bg)]"
        } ${isActive ? "font-semibold" : "font-normal"} ${
          isArchived && !isActive ? "text-[var(--ws-ink-muted)]" : "text-[var(--ws-ink)]"
        }`}
      >
        {isPinned ? (
          <Pin
            className="h-3 w-3 shrink-0 text-[var(--ws-ink-subtle)]"
            aria-hidden="true"
          />
        ) : null}
        <span className="truncate">{item.title}</span>
      </Link>
      <button
        type="button"
        onClick={onToggleMenu}
        aria-label={`Opsi percakapan ${item.title}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        className={`ws-interactive absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[8px] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface)] hover:text-[var(--ws-ink)] focus-visible:opacity-100 [@media(hover:none)]:opacity-100 ${
          menuOpen || isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        }`}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      {menuAnchor ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={`Opsi percakapan ${item.title}`}
          onKeyDown={handleMenuKeyDown}
          style={{ top: menuAnchor.top, left: menuAnchor.left, width: SESSION_MENU_WIDTH }}
          className="fixed z-[60] rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-1.5 text-[var(--ws-ink)] shadow-[0_14px_32px_-12px_rgba(0,0,0,0.35)]"
        >
          {!isArchived ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onPin)}
              className={SESSION_MENU_ITEM_CLASS}
            >
              {isPinned ? (
                <PinOff className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
              ) : (
                <Pin className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
              )}
              <span>{isPinned ? "Lepas sematan" : "Sematkan"}</span>
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(onStartRename)}
            className={SESSION_MENU_ITEM_CLASS}
          >
            <Pencil className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
            <span>Ganti nama</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(onShare)}
            className={SESSION_MENU_ITEM_CLASS}
          >
            <Share2 className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
            <span>Bagikan</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(onArchive)}
            className={SESSION_MENU_ITEM_CLASS}
          >
            {isArchived ? (
              <ArchiveRestore className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
            ) : (
              <Archive className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
            )}
            <span>{isArchived ? "Keluarkan dari arsip" : "Arsipkan"}</span>
          </button>
          <div role="separator" className="my-1 h-px bg-[var(--ws-border)]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(onDelete)}
            className={`${SESSION_MENU_ITEM_CLASS} text-[#b42318] [.dark_&]:text-[#f87171]`}
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Hapus</span>
          </button>
        </div>
      ) : null}
    </li>
  );
}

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

function InlineSourceLink({ source }: { source: SourceCitation }) {
  const href = resolveWebCitationHref(source);
  const external = href.startsWith("https://");
  return (
    <Link
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      title={source.label}
      aria-label={`Sumber: ${source.label}`}
      className="font-medium text-[var(--ws-ink)] underline decoration-[var(--ws-ink-muted)] decoration-1 underline-offset-[3px] hover:decoration-[var(--ws-ink)]"
    >
      {formatInlineSourceLabel(source)}
    </Link>
  );
}

function FallbackInline({ text, citations }: { text: string; citations: SourceCitation[] }) {
  return (
    <>
      {text.split(/(\*\*[^*\n]+\*\*|(?:\s*\[\d+\])+)/g).map((part, i) => {
        const bold = /^\*\*([^*\n]+)\*\*$/.exec(part);
        if (bold) return <strong key={i} className="font-semibold text-[var(--ws-ink)]">{bold[1]}</strong>;
        if (!/^(?:\s*\[\d+\])+$/.test(part)) return part;
        // Consecutive markers "[1] [2]" render as one Lexpand-style group: (Pasal A; Pasal B).
        const sources = [...part.matchAll(/\[(\d+)\]/g)]
          .map((m) => citations[Number(m[1]) - 1])
          .filter((source): source is SourceCitation => Boolean(source));
        if (!sources.length) return part;
        return (
          <span key={i}>
            {" ("}
            {sources.map((source, j) => (
              <span key={j}>{j > 0 ? "; " : null}<InlineSourceLink source={source} /></span>
            ))}
            {")"}
          </span>
        );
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
    return (
      <div className="space-y-3 break-words text-[14px] leading-[1.65] text-[var(--ws-ink)]">
        {fallbackContent.split("\n\n").map((section, index) => {
          if (section.startsWith("## ")) {
            return (
              <h3 key={index} className="pt-1 text-[15.5px] font-bold leading-[1.35] text-[var(--ws-ink)] sm:text-[16px]">
                {section.slice(3).trim()}
              </h3>
            );
          }
          const inline = (text: string) => <FallbackInline text={text} citations={citations} />;
          const lines = section.split("\n").filter((line) => line.trim());
          const ordered = lines.length > 0 && lines.every((line) => /^\s*\d+[.)]\s+/.test(line));
          const bulleted = lines.length > 0 && lines.every((line) => /^\s*[-•*]\s+/.test(line));
          if (ordered || bulleted) {
            const items = lines.map((line, i) => (
              <li key={i} className="pl-1">{inline(line.replace(/^\s*(?:\d+[.)]|[-•*])\s+/, ""))}</li>
            ));
            return ordered
              ? <ol key={index} className="list-decimal space-y-2.5 pl-5">{items}</ol>
              : <ul key={index} className="list-disc space-y-2 pl-5">{items}</ul>;
          }
          return <p key={index} className="whitespace-pre-wrap">{inline(section)}</p>;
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
          href={resolveWebCitationHref(citation)}
          target={resolveWebCitationHref(citation).startsWith("https://") ? "_blank" : undefined}
          rel="noopener noreferrer"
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
            href={resolveWebCitationHref(citation)}
            target={resolveWebCitationHref(citation).startsWith("https://") ? "_blank" : undefined}
            rel="noopener noreferrer"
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
  initialTool?: "chat" | "compare";
  compareAutoSave?: boolean;
  compareInitialMode?: "pdf" | "paste";
}

export function AssistantWorkspace({
  user,
  loginCallbackURL,
  sessionsState,
  activeSession,
  initialMessages = [],
  initialContext = null,
  initialSimulation = null,
  initialTool = "chat",
  compareAutoSave = false,
  compareInitialMode = "pdf",
}: AssistantWorkspaceProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const resolvedUser = useMemo<WorkspaceUser | null>(() => {
    if (user) return user;
    if (!session?.user) return null;
    return {
      id: session.user.id,
      name: session.user.name || session.user.email || "Pengguna Juriscope",
      email: session.user.email ?? undefined,
      accountLabel: session.user.email || "Akun Juriscope",
      isDemo: false,
    };
  }, [user, session]);
  const isAuthenticated = Boolean(resolvedUser);
  const [activeTool, setActiveTool] = useState<"chat" | "compare">(
    activeSession || !resolvedUser ? "chat" : initialTool,
  );
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("juriscope:theme");
      if (saved === "dark" || saved === "light") {
        document.documentElement.classList.toggle("dark", saved === "dark");
        return;
      }
    } catch {
      // Ignore storage errors
    }
    const isDark =
      document.documentElement.classList.contains("dark") ||
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  useEffect(() => {
    if (activeSession || !resolvedUser) return;
    setActiveTool(initialTool);
  }, [activeSession, initialTool, resolvedUser]);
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
  const [shareHintOpen, setShareHintOpen] = useState(false);
  const [historyCollapsed, setHistoryCollapsed] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [authModal, setAuthModal] = useState<AuthModalMode | null>(null);
  const [chatPrefs, setChatPrefs] = useState<ChatPrefs>(EMPTY_CHAT_PREFS);
  const [sessionMenu, setSessionMenu] = useState<SessionMenuAnchor | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const renamingIdRef = useRef<string | null>(null);
  const [titleOverrides, setTitleOverrides] = useState<Record<string, string>>({});
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<ChatSession | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; error: boolean } | null>(null);
  const sessionMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const deleteCancelRef = useRef<HTMLButtonElement | null>(null);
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

  const prefsUserId = resolvedUser?.id ?? null;
  useEffect(() => {
    setChatPrefs(prefsUserId ? readChatPrefs(prefsUserId) : EMPTY_CHAT_PREFS);
  }, [prefsUserId]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Close the session menu on outside pointer or Escape (capture so drawer Escape stays open).
  useEffect(() => {
    if (!sessionMenu) return;
    const close = (restoreFocus: boolean) => {
      setSessionMenu(null);
      if (restoreFocus) sessionMenuTriggerRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest(`[data-session-menu-root="${sessionMenu.id}"]`)) return;
      close(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close(true);
      } else if (event.key === "Tab") {
        close(false);
      }
    };
    const onResize = () => close(false);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
    };
  }, [sessionMenu]);

  useEffect(() => {
    if (!deleteTarget) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    deleteCancelRef.current?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setDeleteTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      if (previous?.isConnected) previous.focus();
      else sessionMenuTriggerRef.current?.focus();
    };
  }, [deleteTarget]);

  function showToast(message: string, error = false) {
    setToast({ id: Date.now(), message, error });
  }

  function updateChatPrefs(update: (prev: ChatPrefs) => ChatPrefs) {
    if (!prefsUserId) return;
    setChatPrefs((prev) => {
      const next = update(prev);
      try {
        window.localStorage.setItem(chatPrefsKey(prefsUserId), JSON.stringify(next));
      } catch {
        // Ignore storage failures; prefs stay in memory for this visit.
      }
      return next;
    });
  }

  function toggleSessionMenu(id: string, event: ReactMouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (sessionMenu?.id === id) {
      setSessionMenu(null);
      return;
    }
    sessionMenuTriggerRef.current = event.currentTarget;
    const rect = event.currentTarget.getBoundingClientRect();
    const fitsBelow = rect.bottom + 4 + SESSION_MENU_HEIGHT <= window.innerHeight - 8;
    setSessionMenu({
      id,
      top: fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - 4 - SESSION_MENU_HEIGHT),
      left: Math.max(8, Math.min(rect.right - SESSION_MENU_WIDTH, window.innerWidth - SESSION_MENU_WIDTH - 8)),
    });
  }

  function handleTogglePin(item: ChatSession) {
    const pinned = !chatPrefs.pinned.includes(item.id);
    updateChatPrefs((prev) => ({ ...prev, pinned: toggleId(prev.pinned, item.id, pinned) }));
    showToast(pinned ? "Percakapan disematkan" : "Sematan dilepas");
  }

  function handleToggleArchive(item: ChatSession) {
    const archived = !chatPrefs.archived.includes(item.id);
    updateChatPrefs((prev) => ({
      pinned: archived ? toggleId(prev.pinned, item.id, false) : prev.pinned,
      archived: toggleId(prev.archived, item.id, archived),
    }));
    if (archived) setArchiveOpen(true);
    showToast(archived ? "Percakapan diarsipkan" : "Dipulihkan dari arsip");
  }

  async function handleShareSession(item: ChatSession) {
    const ok = await copyText(`${window.location.origin}/asisten/${item.id}`);
    showToast(ok ? "Tautan percakapan disalin" : "Tautan gagal disalin", !ok);
  }

  function startRename(item: ChatSession) {
    renamingIdRef.current = item.id;
    setRenamingId(item.id);
  }

  function cancelRename() {
    renamingIdRef.current = null;
    setRenamingId(null);
  }

  async function submitRename(item: ChatSession, rawTitle: string) {
    // Enter submit + unmount blur can both fire; only the first one counts.
    if (renamingIdRef.current !== item.id) return;
    renamingIdRef.current = null;
    setRenamingId(null);
    const title = rawTitle.trim().slice(0, 120);
    if (!title || title === item.title) return;

    const previous = titleOverrides[item.id];
    setTitleOverrides((prev) => ({ ...prev, [item.id]: title }));
    try {
      const response = await fetch(`/api/chat/sessions/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!response.ok) throw new Error(`rename_failed_${response.status}`);
      const updated: ChatSession = await response.json();
      setTitleOverrides((prev) => ({ ...prev, [item.id]: updated.title }));
      showToast("Nama percakapan diperbarui");
      router.refresh();
    } catch {
      setTitleOverrides((prev) => {
        const next = { ...prev };
        if (previous === undefined) delete next[item.id];
        else next[item.id] = previous;
        return next;
      });
      showToast("Nama gagal diperbarui. Coba lagi.", true);
    }
  }

  async function confirmDeleteSession() {
    const target = deleteTarget;
    if (!target || deleting) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/chat/sessions/${target.id}`, { method: "DELETE" });
      if (!response.ok && response.status !== 404) {
        throw new Error(`delete_failed_${response.status}`);
      }
      setDeletedIds((prev) => [...prev, target.id]);
      updateChatPrefs((prev) => ({
        pinned: toggleId(prev.pinned, target.id, false),
        archived: toggleId(prev.archived, target.id, false),
      }));
      setDeleteTarget(null);
      showToast("Percakapan dihapus");
      if (activeSession?.id === target.id) router.push("/asisten");
      else router.refresh();
    } catch {
      showToast("Percakapan gagal dihapus. Coba lagi.", true);
    } finally {
      setDeleting(false);
    }
  }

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

    if (!isAuthenticated && !initialSimulation && !activeMockThreadId) {
      setAuthModal("chat");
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
          if (response.status === 401) {
            setSendError("Masuk terlebih dahulu untuk memulai percakapan dengan Juris.");
            setFailedRetryState({ question: trimmed, attempt });
            setAuthModal("chat");
            return;
          }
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
        if (response.status === 401) {
          setSendError("Sesi masuk berakhir. Silakan masuk kembali.");
          setFailedRetryState({ question: trimmed, attempt });
          setAuthModal("chat");
          return;
        }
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
    if (!isAuthenticated && !initialSimulation && !activeMockThreadId) {
      setMobileHistoryOpen(false);
      setAuthModal("chat");
      return;
    }
    if (activeSession) {
      router.push("/asisten");
      return;
    }
    if (sending) return;
    setActiveTool("chat");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("alat")) {
        url.searchParams.delete("alat");
        window.history.replaceState(null, "", url.pathname + url.search);
      }
    }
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

  function handleOpenCompareTool() {
    setMobileHistoryOpen(false);
    if (!isAuthenticated) {
      setAuthModal("compare");
      return;
    }
    if (activeSession) {
      router.push("/asisten?alat=bandingkan");
      return;
    }
    setActiveTool("compare");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("alat", "bandingkan");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }

  function handleOpenMockThread(threadId: string) {
    const found = ASSISTANT_MOCK_THREADS.find((item) => item.id === threadId);
    if (!found) return;
    setActiveTool("chat");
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

  const realSessions = useMemo(() => {
    if (sessionsState.status !== "ready") return [];
    return sessionsState.data
      .filter((s) => !deletedIds.includes(s.id))
      .map((s) => (titleOverrides[s.id] ? { ...s, title: titleOverrides[s.id] } : s));
  }, [sessionsState, deletedIds, titleOverrides]);

  const groupedRealSessions = useMemo(() => {
    const now = new Date();
    const pinned: ChatSession[] = [];
    const today: ChatSession[] = [];
    const last7Days: ChatSession[] = [];
    const archived: ChatSession[] = [];
    for (const s of realSessions) {
      if (chatPrefs.archived.includes(s.id)) {
        archived.push(s);
      } else if (chatPrefs.pinned.includes(s.id)) {
        pinned.push(s);
      } else if (isSameCalendarDay(s.updatedAt, now)) {
        today.push(s);
      } else {
        last7Days.push(s);
      }
    }
    return { pinned, today, last7Days, archived };
  }, [realSessions, chatPrefs]);

  function renderSessionItem(item: ChatSession) {
    return (
      <SessionHistoryItem
        key={item.id}
        item={item}
        isActive={activeSession?.id === item.id}
        isPinned={chatPrefs.pinned.includes(item.id)}
        isArchived={chatPrefs.archived.includes(item.id)}
        menuAnchor={sessionMenu?.id === item.id ? sessionMenu : null}
        renaming={renamingId === item.id}
        onNavigate={() => setMobileHistoryOpen(false)}
        onToggleMenu={(event) => toggleSessionMenu(item.id, event)}
        onCloseMenu={() => setSessionMenu(null)}
        onPin={() => handleTogglePin(item)}
        onStartRename={() => startRename(item)}
        onSubmitRename={(title) => void submitRename(item, title)}
        onCancelRename={cancelRename}
        onShare={() => void handleShareSession(item)}
        onArchive={() => handleToggleArchive(item)}
        onDelete={() => setDeleteTarget(item)}
      />
    );
  }

  const sessionGroups = [
    { label: "Disematkan", items: groupedRealSessions.pinned },
    { label: "Hari ini", items: groupedRealSessions.today },
    { label: "7 hari terakhir", items: groupedRealSessions.last7Days },
  ].filter((group) => group.items.length > 0);

  const mockToday = ASSISTANT_MOCK_THREADS.filter((t) => t.group === "Hari ini");
  const mockLast7 = ASSISTANT_MOCK_THREADS.filter(
    (t) => t.group === "7 hari terakhir",
  );
  const activeAuthModal = authModal ? AUTH_MODAL_COPY[authModal] : null;
  const authModalCallbackURL =
    authModal === "compare"
      ? "/asisten?alat=bandingkan"
      : authModal === "chat"
        ? activeSession
          ? loginCallbackURL
          : "/asisten"
        : loginCallbackURL;

  const historyPanelBody = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-1 p-2.5">
        {activeSession ? (
          <Link
            href="/asisten"
            onClick={() => setMobileHistoryOpen(false)}
            className="ws-interactive flex min-h-[38px] w-full items-center gap-2.5 rounded-[10px] border border-transparent px-3 text-[13px] font-medium text-[var(--ws-ink)] hover:bg-[var(--ws-bg)]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Percakapan baru</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={handleStartFresh}
            className={`ws-interactive flex min-h-[38px] w-full items-center gap-2.5 rounded-[10px] px-3 text-[13px] ${
              activeTool === "chat" && isNewChat && !activeMockThreadId
                ? "border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] font-semibold text-[var(--ws-ink)]"
                : "border border-transparent font-medium text-[var(--ws-ink)] hover:bg-[var(--ws-bg)]"
            }`}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Percakapan baru</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleOpenCompareTool}
          aria-pressed={activeTool === "compare"}
          className={`ws-interactive flex min-h-[38px] w-full items-center gap-2.5 rounded-[10px] px-3 text-[13px] ${
            activeTool === "compare"
              ? "border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] font-semibold text-[var(--ws-ink)]"
              : "border border-transparent font-medium text-[var(--ws-ink)] hover:bg-[var(--ws-bg)]"
          }`}
        >
          <FileDiff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Cek Perubahan</span>
        </button>
      </div>

      <div className="h-px w-full bg-[var(--ws-border)]" />

      <div
        onScroll={() => setSessionMenu(null)}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-3"
      >
        {sessionsState.status === "error" ? (
          <WorkspaceErrorCard
            title="Riwayat gagal dimuat"
            message={sessionsState.message}
          />
        ) : realSessions.length > 0 ? (
          <div className="space-y-4">
            {sessionGroups.map((group) => (
              <div key={group.label} className="space-y-1">
                <p className="flex items-center gap-1.5 px-2 text-[11px] font-semibold text-[var(--ws-ink-subtle)]">
                  {group.label === "Disematkan" ? (
                    <Pin className="h-3 w-3" aria-hidden="true" />
                  ) : null}
                  {group.label}
                </p>
                <ul className="space-y-0.5">{group.items.map(renderSessionItem)}</ul>
              </div>
            ))}

            {groupedRealSessions.archived.length > 0 ? (
              <div className="space-y-1 border-t border-[var(--ws-border)] pt-3">
                <button
                  type="button"
                  onClick={() => setArchiveOpen((prev) => !prev)}
                  aria-expanded={archiveOpen}
                  className="ws-interactive flex w-full items-center gap-1.5 rounded-[8px] px-2 py-1 text-left text-[11px] font-semibold text-[var(--ws-ink-subtle)] hover:text-[var(--ws-ink)]"
                >
                  <ChevronRight
                    className={`h-3 w-3 transition-transform motion-reduce:transition-none ${archiveOpen ? "rotate-90" : ""}`}
                    aria-hidden="true"
                  />
                  <Archive className="h-3 w-3" aria-hidden="true" />
                  <span>Diarsipkan ({groupedRealSessions.archived.length})</span>
                </button>
                {archiveOpen ? (
                  <ul className="space-y-0.5">
                    {groupedRealSessions.archived.map(renderSessionItem)}
                  </ul>
                ) : null}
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

  const activeChatTitle = useMemo(() => {
    if (activeSession) {
      return (titleOverrides[activeSession.id] || activeSession.title || "Percakapan").trim();
    }
    if (activeMockThreadId) {
      const mock = ASSISTANT_MOCK_THREADS.find((item) => item.id === activeMockThreadId);
      if (mock?.title) return mock.title;
    }
    const firstUserMessage = messages.find((item) => item.role === "user")?.content.trim();
    if (firstUserMessage) return firstUserMessage;
    return "Percakapan baru";
  }, [activeMockThreadId, activeSession, messages, titleOverrides]);

  useEffect(() => {
    if (!shareHintOpen) return;
    const timer = window.setTimeout(() => setShareHintOpen(false), 2600);
    return () => window.clearTimeout(timer);
  }, [shareHintOpen]);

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
              className="ws-interactive flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)]"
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
          className="ws-interactive flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[10px] bg-[var(--ws-ink)] text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:cursor-not-allowed disabled:opacity-35"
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
          <Link
            href="/"
            aria-label="Juriscope — Beranda"
            className="inline-flex items-center gap-2 text-[var(--ws-ink)] hover:opacity-85"
          >
            <JuriscopeMark size={20} />
            <span className="ws-serif text-[20px] leading-none tracking-[-0.02em]">
              Juriscope
            </span>
          </Link>
          <button
            type="button"
            onClick={toggleHistoryCollapsed}
            aria-label="Lipat panel riwayat"
            title="Lipat panel riwayat"
            className="ws-interactive flex h-8 w-8 items-center justify-center rounded-[10px] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)]"
          >
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {historyPanelBody}

        <div className="border-t border-[var(--ws-border)] bg-[var(--ws-bg)] px-3 py-2.5">
          {resolvedUser ? (
            <div className="flex items-center justify-between gap-2">
              <Link
                href="/profil"
                className="flex min-w-0 flex-1 items-center gap-2 rounded-[10px] py-0.5 hover:opacity-85"
              >
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ws-hero-bg)] text-[12px] font-bold text-white"
                >
                  {userInitial(resolvedUser.name)}
                </span>
                <div className="min-w-0">
                  <p
                    className="truncate text-[12.5px] font-semibold text-[var(--ws-ink)]"
                    title={resolvedUser.name}
                  >
                    {resolvedUser.name}
                  </p>
                  <p className="truncate text-[11px] text-[var(--ws-ink-muted)]">
                    Lihat profil
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                aria-label="Keluar dari akun"
                title="Keluar"
                className="ws-interactive flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)] disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <Link
              href={`/masuk?callbackURL=${encodeURIComponent(loginCallbackURL)}`}
              className="ws-interactive flex min-h-[36px] w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[12.5px] font-semibold text-[var(--ws-surface)]"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Masuk</span>
            </Link>
          )}
        </div>
      </aside>

      {/* Full-screen borderless main chat area */}
      <main
        aria-label={activeTool === "compare" ? "Cek Perubahan" : "Percakapan Juris"}
        className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--ws-surface)]"
      >
        {/* Desktop top-left expand history trigger when collapsed */}
        {historyCollapsed ? (
          <div className="absolute left-3.5 top-3 z-20 hidden items-center gap-1.5 lg:flex">
            <button
              type="button"
              onClick={toggleHistoryCollapsed}
              aria-label="Buka panel riwayat"
              title="Buka panel riwayat"
              className="ws-interactive flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)]/95 text-[var(--ws-ink)] shadow-[0_2px_8px_rgba(17,18,17,0.06)] hover:bg-[var(--ws-bg)]"
            >
              <PanelLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
        {/* Mobile top-left history drawer trigger */}
        <div className="absolute left-3 top-3 z-20 lg:hidden">
          <button
            ref={historyTriggerRef}
            type="button"
            onClick={() => setMobileHistoryOpen(true)}
            aria-label="Buka riwayat percakapan"
            aria-expanded={mobileHistoryOpen}
            aria-controls="mobile-assistant-history"
            className="ws-interactive flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)]/95 text-[var(--ws-ink)] shadow-[0_2px_8px_rgba(17,18,17,0.06)]"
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
            className="ws-interactive inline-flex items-center rounded-[8px] border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--ws-ink-muted)] hover:border-[var(--ws-ink)] hover:text-[var(--ws-ink)]"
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

        {activeTool === "compare" && resolvedUser ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--ws-surface)]">
            <CompareWorkspace
              user={resolvedUser}
              autoSaveOnMount={compareAutoSave}
              initialMode={compareInitialMode}
              sidebarCollapsed={historyCollapsed}
            />
          </div>
        ) : isNewChat ? (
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
              {/* Sticky chat navbar: pixel-aligned with sidebar topbar (h-[52px] on desktop) */}
              <header
                className={`sticky top-0 z-10 flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-[var(--ws-border)] bg-[var(--ws-surface)]/95 pr-4 backdrop-blur-xs sm:pr-6 lg:h-[52px] ${
                  historyCollapsed ? "pl-16" : "pl-16 lg:pl-6"
                }`}
              >
                <h1
                  className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--ws-ink)] sm:text-[16px]"
                  title={activeChatTitle}
                >
                  {activeChatTitle}
                </h1>

                <div className="group relative shrink-0">
                  <button
                    type="button"
                    aria-disabled="true"
                    aria-describedby="chat-share-unavailable-tooltip"
                    onClick={() => setShareHintOpen((prev) => !prev)}
                    onBlur={() => setShareHintOpen(false)}
                    className="inline-flex min-h-[36px] cursor-not-allowed items-center gap-1.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 text-[13px] font-semibold text-[var(--ws-ink-muted)]"
                  >
                    <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Bagikan</span>
                  </button>
                  <div
                    id="chat-share-unavailable-tooltip"
                    role="tooltip"
                    className={`pointer-events-none absolute right-0 top-full z-30 mt-2 w-max max-w-[240px] rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-ink)] px-3 py-1.5 text-[12px] font-medium text-[var(--ws-surface)] shadow-[0_8px_20px_rgba(17,18,17,0.18)] ${
                      shareHintOpen
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                    }`}
                  >
                    Fitur bagikan belum tersedia
                  </div>
                </div>
              </header>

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
                            <span className="rounded-full bg-[var(--diff-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--diff-warn-ink)]">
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
                          className="ws-interactive mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85"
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
                    className="ws-interactive pointer-events-auto flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)] shadow-[0_4px_14px_rgba(17,18,17,0.12)] hover:border-[var(--ws-ink)]"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>

            {composerElement}
          </div>
        )}

        <footer className="ws-assistant-footer shrink-0 border-t border-[var(--ws-border)] px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 text-center">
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
                className="ws-interactive flex h-[40px] w-[40px] items-center justify-center rounded-[10px] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {historyPanelBody}

            <div className="border-t border-[var(--ws-border)] bg-[var(--ws-bg)] px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                {resolvedUser ? (
                  <>
                    <Link
                      href="/profil"
                      onClick={() => setMobileHistoryOpen(false)}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-[10px] py-0.5 hover:opacity-85"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ws-hero-bg)] text-[12px] font-bold text-white"
                      >
                        {userInitial(resolvedUser.name)}
                      </span>
                      <div className="min-w-0">
                        <p
                          className="truncate text-[12.5px] font-semibold text-[var(--ws-ink)]"
                          title={resolvedUser.name}
                        >
                          {resolvedUser.name}
                        </p>
                        <p className="truncate text-[11px] text-[var(--ws-ink-muted)]">
                          Lihat profil
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      disabled={signingOut}
                      aria-label="Keluar dari akun"
                      className="ws-interactive flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)]"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <Link
                    href={`/masuk?callbackURL=${encodeURIComponent(loginCallbackURL)}`}
                    onClick={() => setMobileHistoryOpen(false)}
                    className="ws-interactive flex min-h-[36px] w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[12.5px] font-semibold text-[var(--ws-surface)]"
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

      {/* Login Gate Modal */}
      <LoginPromptModal
        open={Boolean(activeAuthModal)}
        title={activeAuthModal?.title ?? ""}
        description={activeAuthModal?.description ?? ""}
        loginHref={`/masuk?callbackURL=${encodeURIComponent(authModalCallbackURL)}`}
        onClose={() => setAuthModal(null)}
      />

      {/* Delete chat confirmation */}
      {deleteTarget ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(12,12,12,0.48)] p-5 backdrop-blur-[4px]"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
          role="presentation"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="assistant-delete-dialog-title"
            aria-describedby="assistant-delete-dialog-desc"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[400px] rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-6 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.55)]"
          >
            <h2
              id="assistant-delete-dialog-title"
              className="ws-serif text-[22px] font-normal leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)]"
            >
              Hapus percakapan?
            </h2>
            <p
              id="assistant-delete-dialog-desc"
              className="mt-2.5 break-words text-[14px] leading-[1.6] text-[var(--ws-ink-muted)]"
            >
              &ldquo;{deleteTarget.title}&rdquo; beserta seluruh pesannya akan dihapus permanen.
            </p>
            <div className="mt-[22px] flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                ref={deleteCancelRef}
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="ws-interactive inline-flex h-10 items-center justify-center rounded-[999px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13.5px] font-medium text-[var(--ws-ink-muted)] hover:border-[var(--ws-ink)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteSession()}
                disabled={deleting}
                className="ws-interactive inline-flex h-10 items-center justify-center gap-2 rounded-[999px] bg-[#b42318] px-[18px] text-[13.5px] font-semibold text-white hover:bg-[#912018] disabled:opacity-60"
              >
                <Trash2 className="h-[15px] w-[15px]" aria-hidden="true" />
                <span>{deleting ? "Menghapus…" : "Hapus"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Action feedback toast */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[max(20px,env(safe-area-inset-bottom))] z-[80] flex justify-center px-4"
      >
        {toast ? (
          <span
            key={toast.id}
            className="inline-flex max-w-full items-center gap-2 rounded-[999px] bg-[var(--ws-ink)] px-4 py-2 text-[13px] font-medium text-[var(--ws-surface)] shadow-[0_10px_24px_-10px_rgba(0,0,0,0.45)]"
          >
            {toast.error ? (
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{toast.message}</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function AssistantSessionListView({
  data,
  initialContext,
  initialSimulation,
  initialTool = "chat",
  compareAutoSave = false,
  compareInitialMode = "pdf",
}: {
  data: {
    user: WorkspaceUser | null;
    sessions: AssistantListPageData["sessions"];
  };
  initialContext?: AssistantMockContext | null;
  initialSimulation?: AssistantSimulationMode;
  initialTool?: "chat" | "compare";
  compareAutoSave?: boolean;
  compareInitialMode?: "pdf" | "paste";
}) {
  const compareCallback = new URLSearchParams({ alat: "bandingkan" });
  if (compareAutoSave) compareCallback.set("simpan", "1");
  if (compareInitialMode === "paste") compareCallback.set("mode", "tempel");

  return (
    <AssistantWorkspace
      user={data.user}
      loginCallbackURL={
        initialTool === "compare" ? `/asisten?${compareCallback}` : "/asisten"
      }
      sessionsState={data.sessions}
      initialContext={initialContext}
      initialSimulation={initialSimulation}
      initialTool={initialTool}
      compareAutoSave={compareAutoSave}
      compareInitialMode={compareInitialMode}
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
