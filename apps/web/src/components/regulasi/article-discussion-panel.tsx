"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Edit3,
  History,
  List,
  Loader2,
  MessageSquare,
  RotateCw,
  Send,
  Sparkles,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { z } from "zod";
import { LoginPromptModal } from "@/components/auth/login-prompt-modal";
import {
  clearPendingIntent,
  readPendingIntent,
  savePendingIntent,
} from "@/components/workspace/pending-intent";
import type {
  aiPolishResponseSchema,
  Comment,
  commentThreadResponseSchema,
  commentToggleVoteResponseSchema,
  WorkspaceError,
} from "@/lib/workspace/contract";

type ThreadData = z.infer<typeof commentThreadResponseSchema>;
type PolishResponse = z.infer<typeof aiPolishResponseSchema>;
type Stance = Comment["stance"];
type FilterStance = Stance | "all";

const STANCE_OPTIONS: { key: Stance; label: string }[] = [
  { key: "support", label: "Dukung" },
  { key: "suggestion", label: "Usul Revisi" },
  { key: "oppose", label: "Tolak" },
];

const STANCE_LABELS: Record<Stance, string> = {
  support: "Dukung",
  suggestion: "Usul Revisi",
  oppose: "Tolak",
};

function formatDate(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function describeCommentError(code?: WorkspaceError["code"]): string {
  switch (code) {
    case "rate_limited":
      return "Batas pembuatan draf tercapai (maksimal 5 draf dalam 10 menit). Tunggu sebentar atau sunting draf yang sudah ada.";
    case "prohibited_content":
      return "Masukan mengandung kata atau tautan yang tidak diizinkan.";
    case "invalid_request":
      return "Periksa kembali panjang teks masukan (10–1500 karakter).";
    case "storage_unavailable":
      return "Penyimpanan diskusi sedang tidak tersedia. Coba lagi sebentar lagi.";
    case "source_unavailable":
      return "Naskah resmi sedang tidak dapat diverifikasi oleh server.";
    default:
      return "Gagal memproses masukan. Silakan coba lagi.";
  }
}

export function ArticleDiscussionPanel({
  articleRef,
  articleNumber,
  regulationPath,
  isLoggedIn,
  initialDraftId,
  returnPathPrefix = "/regulasi",
  onDraftStateChange,
}: {
  articleRef: string;
  articleNumber: string;
  regulationPath: string;
  isLoggedIn: boolean;
  initialDraftId?: string;
  returnPathPrefix?: "/pasal" | "/regulasi";
  onDraftStateChange?: (hasActiveDraft: boolean) => void;
}) {
  const router = useRouter();
  const [thread, setThread] = useState<ThreadData | null>(null);
  const [loadingThread, setLoadingThread] = useState(true);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [stanceFilter, setStanceFilter] = useState<FilterStance>("all");

  const [drafts, setDrafts] = useState<Comment[]>([]);
  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({});
  const [votingId, setVotingId] = useState<string | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [stance, setStance] = useState<Stance>("suggestion");
  const [body, setBody] = useState("");
  const [proposedText, setProposedText] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  const [polishing, setPolishing] = useState(false);
  const [polishPreview, setPolishPreview] = useState<PolishResponse | null>(null);
  const [polishText, setPolishText] = useState("");

  const [confirmingDraftId, setConfirmingDraftId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [draftActionError, setDraftActionError] = useState<string | null>(null);
  const [publishedNotice, setPublishedNotice] = useState<string | null>(null);
  const [loginPrompt, setLoginPrompt] = useState<"vote" | "compose" | null>(null);

  const resumedRef = useRef(false);
  const articleAnchor = articleRef.includes("#")
    ? articleRef.slice(articleRef.indexOf("#") + 1)
    : `pasal-${articleNumber.toLowerCase()}`;
  const returnUrl = `${returnPathPrefix}/${regulationPath}?tab=diskusi#${articleAnchor}`;

  const loadThread = useCallback(async () => {
    setLoadingThread(true);
    setThreadError(null);
    try {
      const response = await fetch(`/api/comments?target=${encodeURIComponent(articleRef)}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        const err = (await response.json().catch(() => null)) as WorkspaceError | null;
        setThreadError(describeCommentError(err?.code));
        setLoadingThread(false);
        return;
      }
      const data = (await response.json()) as ThreadData;
      setThread(data);
      setLoadingThread(false);
    } catch {
      setThreadError("Koneksi terganggu saat memuat diskusi. Coba lagi.");
      setLoadingThread(false);
    }
  }, [articleRef]);

  const loadUserDrafts = useCallback(async () => {
    if (!isLoggedIn) {
      setDrafts([]);
      return;
    }
    try {
      const response = await fetch("/api/activity", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { items: Comment[] };
      const articleDrafts = data.items.filter(
        (item) => item.status === "draft" && item.articleId === articleRef,
      );
      setDrafts(articleDrafts);

      if (initialDraftId) {
        const matched = articleDrafts.find((item) => item.id === initialDraftId);
        if (matched) {
          setEditingDraftId(matched.id);
          setStance(matched.stance);
          setBody(matched.body);
          setProposedText(matched.proposedText ?? "");
          setComposerOpen(true);
        }
      }
    } catch {
      // Non-blocking: public thread still works.
    }
  }, [articleRef, initialDraftId, isLoggedIn]);

  useEffect(() => {
    void loadThread();
    void loadUserDrafts();
  }, [loadThread, loadUserDrafts]);

  useEffect(() => {
    onDraftStateChange?.(
      composerOpen && (body.trim().length > 0 || proposedText.trim().length > 0),
    );
  }, [body, composerOpen, onDraftStateChange, proposedText]);

  const performVote = useCallback(
    async (commentId: string) => {
      if (votingId) return;
      if (!isLoggedIn) {
        savePendingIntent({ kind: "vote_comment", commentId, articleRef, returnUrl });
        setLoginPrompt("vote");
        return;
      }

      setVotingId(commentId);
      setVoteError(null);
      try {
        const response = await fetch(`/api/comments/${commentId}/upvote`, { method: "POST" });
        if (response.status === 401) {
          savePendingIntent({ kind: "vote_comment", commentId, articleRef, returnUrl });
          setVotingId(null);
          router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
          return;
        }
        if (!response.ok) {
          setVoteError("Gagal mencatat dukungan. Silakan coba lagi.");
          setVotingId(null);
          return;
        }
        const payload = (await response.json()) as z.infer<typeof commentToggleVoteResponseSchema>;
        setVotedIds((prev) => ({ ...prev, [commentId]: payload.voted }));
        setThread((prev) =>
          prev
            ? {
                ...prev,
                items: prev.items.map((item) =>
                  item.id === commentId ? { ...item, upvotes: payload.upvotes } : item,
                ),
              }
            : prev,
        );
      } catch {
        setVoteError("Koneksi terganggu saat memberi dukungan.");
      } finally {
        setVotingId(null);
      }
    },
    [articleRef, isLoggedIn, returnUrl, router, votingId],
  );

  const submitDraftRequest = useCallback(
    async (payload: {
      editingId: string | null;
      nextStance: Stance;
      nextBody: string;
      nextProposedText: string;
    }) => {
      const trimmedBody = payload.nextBody.trim();
      const trimmedProposed = payload.nextProposedText.trim();
      if (trimmedBody.length < 10) {
        setFormError("Masukan minimal 10 karakter.");
        return;
      }
      if (trimmedBody.length > 1500) {
        setFormError("Masukan maksimal 1500 karakter.");
        return;
      }
      if (trimmedProposed.length > 1500) {
        setFormError("Usulan redaksi maksimal 1500 karakter.");
        return;
      }

      setSavingDraft(true);
      setFormError(null);
      setPublishedNotice(null);

      try {
        const endpoint = payload.editingId
          ? `/api/comments/${payload.editingId}`
          : "/api/comments";
        const method = payload.editingId ? "PATCH" : "POST";
        const requestBody = payload.editingId
          ? {
              stance: payload.nextStance,
              body: trimmedBody,
              proposed_text: trimmedProposed || null,
            }
          : {
              target: articleRef,
              stance: payload.nextStance,
              body: trimmedBody,
              ...(trimmedProposed ? { proposed_text: trimmedProposed } : {}),
            };

        const response = await fetch(endpoint, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
        });

        if (response.status === 401) {
          savePendingIntent({
            kind: "open_composer",
            articleRef,
            stance: payload.nextStance,
            body: trimmedBody,
            proposedText: trimmedProposed,
            autoSubmitDraft: true,
            returnUrl,
          });
          setSavingDraft(false);
          router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
          return;
        }

        if (!response.ok) {
          const err = (await response.json().catch(() => null)) as WorkspaceError | null;
          setFormError(describeCommentError(err?.code));
          setSavingDraft(false);
          return;
        }

        const saved = (await response.json()) as Comment;
        setDrafts((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
        setComposerOpen(false);
        setEditingDraftId(null);
        setBody("");
        setProposedText("");
        setPolishPreview(null);
        setConfirmingDraftId(null);
      } catch {
        setFormError("Koneksi terganggu saat menyimpan draf. Coba lagi.");
      } finally {
        setSavingDraft(false);
      }
    },
    [articleRef, returnUrl, router],
  );

  // Resume pending intent after login (open composer, submit draft, or vote comment)
  useEffect(() => {
    if (!isLoggedIn || resumedRef.current) return;
    const pending = readPendingIntent();
    if (!pending) return;

    if (pending.kind === "open_composer" && pending.articleRef === articleRef) {
      resumedRef.current = true;
      clearPendingIntent();
      if (pending.stance) setStance(pending.stance);
      if (pending.body) setBody(pending.body);
      if (pending.proposedText) setProposedText(pending.proposedText);
      setComposerOpen(true);
      if (pending.autoSubmitDraft && pending.body) {
        void submitDraftRequest({
          editingId: null,
          nextStance: pending.stance ?? "suggestion",
          nextBody: pending.body,
          nextProposedText: pending.proposedText ?? "",
        });
      }
    } else if (pending.kind === "vote_comment" && pending.articleRef === articleRef) {
      resumedRef.current = true;
      clearPendingIntent();
      void performVote(pending.commentId);
    }
  }, [articleRef, isLoggedIn, performVote, submitDraftRequest]);

  function handleOpenComposer() {
    setFormError(null);
    setPublishedNotice(null);
    if (!isLoggedIn) {
      savePendingIntent({ kind: "open_composer", articleRef, returnUrl });
      setLoginPrompt("compose");
      return;
    }
    setEditingDraftId(null);
    setStance("suggestion");
    setBody("");
    setProposedText("");
    setPolishPreview(null);
    setComposerOpen(true);
  }

  async function handlePolishWithAi() {
    const trimmed = body.trim();
    if (trimmed.length < 10) {
      setFormError("Tulis minimal 10 karakter terlebih dahulu sebelum dirapikan.");
      return;
    }
    if (trimmed.length > 1500) {
      setFormError("Masukan maksimal 1500 karakter.");
      return;
    }
    setPolishing(true);
    setFormError(null);
    try {
      const response = await fetch("/api/ai/polish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleRef, draft: trimmed }),
      });
      if (response.status === 401) {
        savePendingIntent({
          kind: "open_composer",
          articleRef,
          stance,
          body: trimmed,
          proposedText,
          returnUrl,
        });
        setPolishing(false);
        router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
        return;
      }
      if (!response.ok) {
        const err = (await response.json().catch(() => null)) as WorkspaceError | null;
        setFormError(describeCommentError(err?.code));
        setPolishing(false);
        return;
      }
      const data = (await response.json()) as PolishResponse;
      setPolishPreview(data);
      setPolishText(data.polishedText);
    } catch {
      setFormError("Gagal merapikan draf. Draf Anda tetap tersimpan di kolom teks.");
    } finally {
      setPolishing(false);
    }
  }

  function handleSaveDraftSubmit(event: FormEvent) {
    event.preventDefault();
    void submitDraftRequest({
      editingId: editingDraftId,
      nextStance: stance,
      nextBody: body,
      nextProposedText: proposedText,
    });
  }

  async function handleDeleteDraft(draftId: string) {
    setDeletingId(draftId);
    setDraftActionError(null);
    try {
      const response = await fetch(`/api/comments/${draftId}`, { method: "DELETE" });
      if (!response.ok) {
        setDraftActionError("Draf gagal dihapus. Silakan coba lagi.");
        setDeletingId(null);
        return;
      }
      setDrafts((prev) => prev.filter((item) => item.id !== draftId));
      if (confirmingDraftId === draftId) setConfirmingDraftId(null);
      if (editingDraftId === draftId) {
        setEditingDraftId(null);
        setComposerOpen(false);
      }
    } catch {
      setDraftActionError("Koneksi terganggu saat menghapus draf.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleConfirmPublish(draftId: string) {
    setPublishingId(draftId);
    setDraftActionError(null);
    try {
      const response = await fetch(`/api/comments/${draftId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      if (!response.ok) {
        const err = (await response.json().catch(() => null)) as WorkspaceError | null;
        setDraftActionError(describeCommentError(err?.code));
        setPublishingId(null);
        return;
      }
      setDrafts((prev) => prev.filter((item) => item.id !== draftId));
      setConfirmingDraftId(null);
      setPublishedNotice(`Masukan Anda untuk Pasal ${articleNumber} telah dipublikasikan.`);
      await loadThread();
    } catch {
      setDraftActionError("Koneksi terganggu saat menerbitkan masukan.");
    } finally {
      setPublishingId(null);
    }
  }

  const filteredComments = useMemo(() => {
    if (!thread) return [];
    if (stanceFilter === "all") return thread.items;
    return thread.items.filter((item) => item.stance === stanceFilter);
  }, [stanceFilter, thread]);

  return (
    <section aria-label={`Diskusi Pasal ${articleNumber}`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 shrink-0 text-[var(--ws-ink)]" aria-hidden="true" />
          <h3 className="text-[15px] font-bold text-[var(--ws-ink)]">
            Diskusi Pasal {articleNumber}
          </h3>
        </div>
        {!composerOpen ? (
          <button
            type="button"
            onClick={handleOpenComposer}
            className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85"
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tulis masukan</span>
          </button>
        ) : null}
      </div>

      {/* Published confirmation banner (Frame 21) */}
      {publishedNotice ? (
        <div
          role="status"
          className="space-y-2.5 rounded-[12px] border border-[var(--diff-add-ink)]/25 bg-[var(--diff-add-bg)] p-3.5 text-[var(--diff-add-ink)]"
        >
          <div className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="text-[13px]">
              <p className="font-bold">Masukan dipublikasikan</p>
              <p className="mt-0.5">{publishedNotice}</p>
            </div>
          </div>
          <Link
            href="/profil?tab=aktivitas"
            className="ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-3 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buka Aktivitas di Profil</span>
          </Link>
        </div>
      ) : null}

      {/* Composer form (Frame 10 & 11) */}
      {composerOpen ? (
        <form
          onSubmit={handleSaveDraftSubmit}
          aria-label={editingDraftId ? "Sunting draf masukan" : "Tulis masukan baru"}
          className="space-y-3.5 rounded-[12px] border border-[var(--ws-ink)] bg-[var(--ws-surface)] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[14px] font-bold text-[var(--ws-ink)]">
              {editingDraftId ? "Sunting draf masukan" : "Usul redaksi"}
            </h4>
            <button
              type="button"
              onClick={() => {
                setComposerOpen(false);
                setEditingDraftId(null);
                setBody("");
                setProposedText("");
                setFormError(null);
                setPolishPreview(null);
              }}
              aria-label="Tutup form masukan"
              className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface-muted)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div role="group" aria-label="Pilih sikap" className="flex flex-wrap gap-1.5">
            {STANCE_OPTIONS.map((opt) => {
              const selected = stance === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setStance(opt.key)}
                  className={`ws-interactive min-h-[34px] rounded-[10px] border px-3 text-[12px] font-semibold ${
                    selected
                      ? "border-[var(--ws-ink)] bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                      : "border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[12px]">
              <label htmlFor="comment-body-input" className="font-semibold text-[var(--ws-ink)]">
                Masukan Anda
              </label>
              <span className="ws-tabular text-[var(--ws-ink-muted)]">
                {body.trim().length} / 1500
              </span>
            </div>
            <textarea
              id="comment-body-input"
              rows={4}
              maxLength={1500}
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Jelaskan alasan dan dampak pasal ini (minimal 10 karakter)..."
              className="w-full resize-y rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3 text-[16px] leading-[1.55] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] lg:text-[13.5px]"
            />
          </div>

          <div>
            <label htmlFor="comment-proposed-input" className="mb-1 block text-[12px] font-semibold text-[var(--ws-ink)]">
              Usulan redaksi (opsional)
            </label>
            <textarea
              id="comment-proposed-input"
              rows={2}
              maxLength={1500}
              value={proposedText}
              onChange={(event) => setProposedText(event.target.value)}
              placeholder={`Tulis usulan rumusan pengganti untuk Pasal ${articleNumber}...`}
              className="w-full resize-y rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3 text-[16px] leading-[1.55] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] lg:text-[13.5px]"
            />
          </div>

          {/* AI Polish editable preview (Frame 11) */}
          {polishPreview ? (
            <div className="space-y-2.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-[var(--ws-ink)]">
                  Hasil perapian yang bisa diedit
                </span>
                <span className="rounded-full bg-[var(--ws-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ws-ink)]">
                  {polishPreview.mode === "fallback" ? "Perapian otomatis" : "Perapian AI"}
                </span>
              </div>
              <p className="text-[11.5px] text-[var(--ws-ink-muted)]">{polishPreview.notice}</p>
              <textarea
                rows={3}
                maxLength={1500}
                aria-label="Hasil perapian yang bisa diedit"
                value={polishText}
                onChange={(event) => setPolishText(event.target.value)}
                className="w-full resize-y rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-2.5 text-[16px] leading-[1.5] text-[var(--ws-ink)] lg:text-[13px]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBody(polishText);
                    setPolishPreview(null);
                  }}
                  className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-[var(--ws-surface)]"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pakai versi ini</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPolishPreview(null)}
                  className="ws-interactive inline-flex min-h-[36px] items-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12px] font-semibold text-[var(--ws-ink)]"
                >
                  Kembali ke draf
                </button>
              </div>
            </div>
          ) : null}

          {formError ? (
            <p role="alert" className="text-[12.5px] font-semibold text-[var(--diff-del-ink)]">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handlePolishWithAi()}
              disabled={polishing || savingDraft}
              className="ws-interactive inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)] disabled:opacity-50"
            >
              {polishing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{polishing ? "Merapikan..." : "Rapikan dengan AI"}</span>
            </button>

            <button
              type="submit"
              disabled={savingDraft || polishing}
              className="ws-interactive inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[12px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:opacity-50"
            >
              {savingDraft ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {savingDraft
                  ? "Menyimpan..."
                  : editingDraftId
                    ? "Simpan perubahan draf"
                    : "Simpan sebagai draf"}
              </span>
            </button>
          </div>
        </form>
      ) : null}

      {/* User drafts for this article (Tinjau -> Terbitkan / Edit / Hapus) */}
      {drafts.length > 0 ? (
        <section aria-label="Draf masukan Anda" className="space-y-2.5">
          <p className="text-[12px] font-bold uppercase tracking-[0.04em] text-[var(--ws-ink-muted)]">
            Draf Anda ({drafts.length})
          </p>
          {draftActionError ? (
            <p role="alert" className="text-[12.5px] font-semibold text-[var(--diff-del-ink)]">
              {draftActionError}
            </p>
          ) : null}
          {drafts.map((draft) => {
            const isConfirming = confirmingDraftId === draft.id;
            return (
              <article
                key={draft.id}
                className="space-y-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-[var(--diff-warn-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--diff-warn-ink)]">
                      Draf pribadi
                    </span>
                    <span className="rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ws-ink)]">
                      {STANCE_LABELS[draft.stance]}
                    </span>
                  </div>
                </div>

                <p className="whitespace-pre-wrap break-words text-[13px] leading-[1.55] text-[var(--ws-ink)]">
                  {draft.body}
                </p>

                {draft.proposedText ? (
                  <div className="rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-2.5 text-[12.5px] text-[var(--ws-ink-muted)]">
                    <span className="font-semibold text-[var(--ws-ink)]">Usulan redaksi: </span>
                    {draft.proposedText}
                  </div>
                ) : null}

                {isConfirming ? (
                  <div
                    role="region"
                    aria-label="Konfirmasi terbitkan masukan"
                    className="space-y-2.5 rounded-[10px] border border-[var(--ws-ink)] bg-[var(--ws-surface)] p-3"
                  >
                    <p className="text-[12.5px] font-semibold text-[var(--ws-ink)]">
                      Terbitkan masukan ini secara publik pada Pasal {articleNumber}?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={publishingId === draft.id}
                        onClick={() => void handleConfirmPublish(draft.id)}
                        className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[12px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{publishingId === draft.id ? "Menerbitkan..." : "Terbitkan"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={publishingId === draft.id}
                        onClick={() => setConfirmingDraftId(null)}
                        className="ws-interactive inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12px] font-semibold text-[var(--ws-ink)]"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingDraftId(draft.id)}
                      className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85"
                    >
                      <Send className="h-3 w-3" aria-hidden="true" />
                      <span>Tinjau & terbitkan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDraftId(draft.id);
                        setStance(draft.stance);
                        setBody(draft.body);
                        setProposedText(draft.proposedText ?? "");
                        setFormError(null);
                        setPolishPreview(null);
                        setComposerOpen(true);
                      }}
                      className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 text-[12px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden="true" />
                      <span>Sunting</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === draft.id}
                      onClick={() => void handleDeleteDraft(draft.id)}
                      className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 text-[12px] font-semibold text-[var(--diff-del-ink)] hover:border-[var(--diff-del-ink)] disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>{deletingId === draft.id ? "Menghapus..." : "Hapus"}</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      ) : null}

      {/* Stance filter pills (Frame 09) */}
      <div role="group" aria-label="Filter sikap diskusi" className="flex flex-wrap gap-1.5">
        {(
          [
            { key: "all", label: "Semua" },
            ...STANCE_OPTIONS,
          ] as const
        ).map((opt) => {
          const active = stanceFilter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              aria-pressed={active}
              onClick={() => setStanceFilter(opt.key)}
              className={`ws-interactive min-h-[34px] rounded-[10px] border px-3 text-[12px] font-semibold ${
                active
                  ? "border-[var(--ws-ink)] bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                  : "border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)] hover:border-[var(--ws-ink-muted)]"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {voteError ? (
        <p role="alert" className="text-[12.5px] font-semibold text-[var(--diff-del-ink)]">
          {voteError}
        </p>
      ) : null}

      {loadingThread ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-4 text-[13px] text-[var(--ws-ink-muted)]"
        >
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          <span>Memuat diskusi publik...</span>
        </div>
      ) : threadError ? (
        <div
          role="alert"
          className="space-y-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
        >
          <p className="text-[13px] text-[var(--ws-ink-muted)]">{threadError}</p>
          <button
            type="button"
            onClick={() => void loadThread()}
            className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      ) : thread ? (
        <div className="space-y-3">
          {/* TF-IDF Cluster summary (Frame 09) */}
          {thread.clusters.length > 0 ? (
            <article className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3.5">
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--ws-ink)]">
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <h4>Rangkuman masukan</h4>
              </div>
              <ul className="mt-2 space-y-1.5">
                {thread.clusters.slice(0, 3).map((cluster, idx) => (
                  <li key={idx} className="text-[12.5px] leading-[1.45] text-[var(--ws-ink-muted)]">
                    <span className="font-semibold text-[var(--ws-ink)]">
                      {cluster.keywords.join(", ") || "Topik utama"} ({cluster.commentIds.length}):{" "}
                    </span>
                    “{cluster.excerpt}”
                  </li>
                ))}
              </ul>
            </article>
          ) : null}

          {filteredComments.length === 0 ? (
            <div className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4 text-[13px] text-[var(--ws-ink-muted)]">
              {thread.items.length === 0
                ? `Belum ada masukan terbit untuk Pasal ${articleNumber}.`
                : "Belum ada masukan dengan sikap ini."}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredComments.map((comment) => {
                const voted = Boolean(votedIds[comment.id]);
                return (
                  <article
                    key={comment.id}
                    className="space-y-2.5 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ws-ink)]">
                        {STANCE_LABELS[comment.stance]}
                      </span>
                      <span className="text-[12px] text-[var(--ws-ink-muted)]">
                        {comment.authorName} · {formatDate(comment.publishedAt ?? comment.createdAt)}
                      </span>
                    </div>

                    <p className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.55] text-[var(--ws-ink)]">
                      {comment.body}
                    </p>

                    {comment.proposedText ? (
                      <div className="rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-2.5 text-[12.5px] text-[var(--ws-ink-muted)]">
                        <span className="font-semibold text-[var(--ws-ink)]">Usulan redaksi: </span>
                        {comment.proposedText}
                      </div>
                    ) : null}

                    <div>
                      <button
                        type="button"
                        aria-pressed={voted}
                        disabled={votingId === comment.id}
                        onClick={() => void performVote(comment.id)}
                        className={`ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border px-3 text-[12px] font-semibold ${
                          voted
                            ? "border-[var(--ws-ink)] bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                            : "border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="ws-tabular">Dukung · {comment.upvotes}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
              {thread.hasMore ? (
                <p className="text-[12px] text-[var(--ws-ink-muted)]">
                  Menampilkan 200 masukan terbaru.
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
      <LoginPromptModal
        open={loginPrompt !== null}
        icon={loginPrompt === "vote" ? <ThumbsUp size={18} /> : <Edit3 size={18} />}
        title={
          loginPrompt === "vote"
            ? "Masuk untuk mendukung masukan"
            : "Masuk untuk menulis masukan"
        }
        description={
          loginPrompt === "vote" ? (
            <>
              Masuk ke akun Juriscope terlebih dahulu untuk memberi dukungan pada masukan warga di{" "}
              <strong>Pasal {articleNumber}</strong>. Dukunganmu akan dicatat setelah kamu masuk.
            </>
          ) : (
            <>
              Masuk ke akun Juriscope terlebih dahulu untuk menulis masukan atau usulan redaksi
              pada <strong>Pasal {articleNumber}</strong>. Form masukan akan terbuka setelah kamu
              masuk.
            </>
          )
        }
        loginHref={`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`}
        onClose={() => {
          clearPendingIntent();
          setLoginPrompt(null);
        }}
        onLogin={() => setLoginPrompt(null)}
      />
    </section>
  );
}
