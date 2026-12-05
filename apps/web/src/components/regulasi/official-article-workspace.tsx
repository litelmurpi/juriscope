"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bookmark,
  Check,
  ExternalLink,
  FileText,
  GitFork,
  List,
  Loader2,
  MessageSquare,
  RotateCw,
  Search,
  User,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FactCardPngButton, RdpuPdfButton } from "@/components/export/download-buttons";
import {
  clearPendingIntent,
  readPendingIntent,
  savePendingIntent,
} from "@/components/workspace/pending-intent";
import {
  getOfficialArticleConnections,
  getOfficialArticleRisks,
  type OfficialArticleItem,
  type OfficialArticleRisk,
} from "@/lib/official-analysis";
import type { ChatSession } from "@/lib/workspace/contract";
import { ArticleDiscussionPanel } from "./article-discussion-panel";
import { ArticleImpactPanel } from "./article-impact-panel";
import { CitationGraphPanel } from "./citation-graph-panel";

type RightTab = "impact" | "references" | "discussion";
type MobileTab = "outline" | "article" | "analysis";

export function OfficialArticleWorkspace({
  regulationPath,
  regulationTitle,
  regulationSubtitle,
  sourcePage,
  partial,
  articles,
  isLoggedIn,
  initialSaved,
}: {
  regulationPath: string;
  regulationTitle: string;
  regulationSubtitle?: string;
  sourcePage: string | null;
  partial: boolean;
  articles: OfficialArticleItem[];
  isLoggedIn: boolean;
  initialSaved: boolean;
}) {
  const router = useRouter();
  const [activeNumber, setActiveNumber] = useState<string>(() => articles[0]?.number ?? "");
  const [rightTab, setRightTab] = useState<RightTab>("impact");
  const [mobileTab, setMobileTab] = useState<MobileTab>("article");
  const [outlineFilter, setOutlineFilter] = useState<"all" | "risk">("all");
  const [outlineQuery, setOutlineQuery] = useState("");
  const [initialDraftId, setInitialDraftId] = useState<string | undefined>(undefined);

  const [saved, setSaved] = useState(initialSaved);
  const [savingCollection, setSavingCollection] = useState(false);
  const [collectionError, setCollectionError] = useState<string | null>(null);

  const [startingChat, setStartingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const resumedRef = useRef(false);

  const articleRisks = useMemo(() => {
    const map = new Map<string, OfficialArticleRisk[]>();
    for (const item of articles) {
      map.set(item.number, getOfficialArticleRisks(item.text));
    }
    return map;
  }, [articles]);

  const anyRisks = useMemo(
    () => articles.some((item) => (articleRisks.get(item.number)?.length ?? 0) > 0),
    [articleRisks, articles],
  );

  const filteredArticles = useMemo(() => {
    const q = outlineQuery.trim().toLowerCase();
    return articles.filter((item) => {
      if (outlineFilter === "risk" && (articleRisks.get(item.number)?.length ?? 0) === 0) {
        return false;
      }
      if (!q) return true;
      return (
        `pasal ${item.number}`.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q)
      );
    });
  }, [articleRisks, articles, outlineFilter, outlineQuery]);

  const activeArticle = useMemo(
    () => articles.find((item) => item.number === activeNumber) ?? articles[0],
    [activeNumber, articles],
  );

  const activeRisks = useMemo(
    () => (activeArticle ? articleRisks.get(activeArticle.number) ?? [] : []),
    [activeArticle, articleRisks],
  );

  const activeConnections = useMemo(
    () => (activeArticle ? getOfficialArticleConnections(activeArticle.number, articles) : []),
    [activeArticle, articles],
  );

  const activeArticleRef = activeArticle
    ? `${regulationPath.replace(/^\//, "").toLowerCase()}#pasal-${activeArticle.number.toLowerCase()}`
    : "";

  const currentReturnUrl = useCallback(
    (tabOverride?: RightTab) => {
      const targetTab = tabOverride ?? rightTab;
      const anchor = activeArticle ? `#pasal-${activeArticle.number.toLowerCase()}` : "";
      if (targetTab === "discussion") {
        return `/regulasi/${regulationPath}?tab=diskusi${anchor}`;
      }
      if (targetTab === "references") {
        return `/regulasi/${regulationPath}?tab=rujukan${anchor}`;
      }
      return `/regulasi/${regulationPath}${anchor}`;
    },
    [activeArticle, regulationPath, rightTab],
  );

  // Sync URL hash (#pasal-27) & searchParams (?tab=diskusi&draft=...) on mount / hashchange
  useEffect(() => {
    function syncFromLocation() {
      const hash = window.location.hash.replace(/^#/, "").toLowerCase();
      if (hash.startsWith("pasal-")) {
        const target = hash.slice("pasal-".length);
        const match = articles.find((item) => item.number.toLowerCase() === target);
        if (match) setActiveNumber(match.number);
      }

      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      if (tab === "diskusi") {
        setRightTab("discussion");
        setMobileTab("analysis");
      } else if (tab === "rujukan") {
        setRightTab("references");
        setMobileTab("analysis");
      } else if (tab === "dampak") {
        setRightTab("impact");
        setMobileTab("analysis");
      }
      const draft = params.get("draft");
      if (draft) setInitialDraftId(draft);
    }

    syncFromLocation();
    window.addEventListener("hashchange", syncFromLocation);
    return () => window.removeEventListener("hashchange", syncFromLocation);
  }, [articles]);

  const selectArticle = useCallback((number: string, switchToArticleOnMobile = false) => {
    setActiveNumber(number);
    setChatError(null);
    if (switchToArticleOnMobile) setMobileTab("article");
    if (typeof window !== "undefined") {
      const nextHash = `#pasal-${number.toLowerCase()}`;
      if (window.location.hash.toLowerCase() !== nextHash) {
        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${nextHash}`);
      }
    }
  }, []);

  const performSaveToCollection = useCallback(async () => {
    const returnUrl = currentReturnUrl();
    if (!isLoggedIn) {
      savePendingIntent({
        kind: "save_regulation",
        frbr: regulationPath,
        title: regulationTitle,
        subtitle: regulationSubtitle,
        returnUrl,
      });
      router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
      return;
    }

    setSavingCollection(true);
    setCollectionError(null);
    try {
      const response = await fetch("/api/collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "regulation",
          frbr: regulationPath,
          title: regulationTitle.slice(0, 200),
          subtitle: regulationSubtitle?.slice(0, 300),
        }),
      });
      if (response.status === 401) {
        savePendingIntent({
          kind: "save_regulation",
          frbr: regulationPath,
          title: regulationTitle,
          subtitle: regulationSubtitle,
          returnUrl,
        });
        setSavingCollection(false);
        router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
        return;
      }
      if (!response.ok) {
        setCollectionError("Gagal menyimpan ke koleksi. Silakan coba lagi.");
        setSavingCollection(false);
        return;
      }
      setSaved(true);
    } catch {
      setCollectionError("Koneksi terganggu saat menyimpan ke koleksi.");
    } finally {
      setSavingCollection(false);
    }
  }, [currentReturnUrl, isLoggedIn, regulationPath, regulationSubtitle, regulationTitle, router]);

  const startAssistantChat = useCallback(
    async (chatTitle: string, context: { kind: "article"; ref: string; selectedText: string }) => {
      const returnUrl = currentReturnUrl();
      if (!isLoggedIn) {
        savePendingIntent({ kind: "start_chat", title: chatTitle, context, returnUrl });
        router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
        return;
      }

      setStartingChat(true);
      setChatError(null);
      try {
        const response = await fetch("/api/chat/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: chatTitle, context }),
        });
        if (response.status === 401) {
          savePendingIntent({ kind: "start_chat", title: chatTitle, context, returnUrl });
          setStartingChat(false);
          router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
          return;
        }
        if (!response.ok) {
          setChatError("Sesi asisten gagal dibuat. Teks pasal tetap bisa dibaca, silakan coba lagi.");
          setStartingChat(false);
          return;
        }
        const session = (await response.json()) as ChatSession;
        router.push(`/asisten/${session.id}`);
      } catch {
        setChatError("Koneksi terganggu saat membuka asisten. Silakan coba lagi.");
        setStartingChat(false);
      }
    },
    [currentReturnUrl, isLoggedIn, router],
  );

  // Resume pending collection/chat intent after returning from /masuk
  useEffect(() => {
    if (!isLoggedIn || resumedRef.current) return;
    const pending = readPendingIntent();
    if (!pending) return;

    if (pending.kind === "save_regulation" && pending.frbr === regulationPath) {
      resumedRef.current = true;
      clearPendingIntent();
      void performSaveToCollection();
    } else if (
      pending.kind === "start_chat" &&
      pending.context.kind === "article" &&
      "ref" in pending.context &&
      pending.context.ref.startsWith(`${regulationPath.replace(/^\//, "").toLowerCase()}#`)
    ) {
      resumedRef.current = true;
      clearPendingIntent();
      void startAssistantChat(pending.title, {
        kind: "article",
        ref: pending.context.ref,
        selectedText: pending.context.selectedText,
      });
    }
  }, [isLoggedIn, performSaveToCollection, regulationPath, startAssistantChat]);

  function handleAskAssistant() {
    if (!activeArticle || startingChat) return;
    const normalizedArticle = activeArticle.text.replace(/\s+/g, " ").trim();
    const rawSelection = typeof window !== "undefined"
      ? window.getSelection()?.toString().replace(/\s+/g, " ").trim() ?? ""
      : "";
    const selectedText =
      rawSelection && normalizedArticle.includes(rawSelection)
        ? rawSelection
        : normalizedArticle;
    if (!selectedText) return;

    const chatTitle = `${regulationTitle} — Pasal ${activeArticle.number}`.slice(0, 200);
    void startAssistantChat(chatTitle, {
      kind: "article",
      ref: activeArticleRef,
      selectedText,
    });
  }

  if (!activeArticle) return null;

  const rightPanelContent = (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Analisis dan partisipasi pasal"
        className="grid grid-cols-3 gap-1 rounded-[10px] bg-[var(--ws-surface-muted)] p-1"
      >
        {(
          [
            { key: "impact", label: "Dampaknya Buat Saya", shortLabel: "Dampak", icon: User },
            { key: "references", label: "Rujukan", shortLabel: "Rujukan", icon: GitFork },
            { key: "discussion", label: "Diskusi", shortLabel: "Diskusi", icon: MessageSquare },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const selected = rightTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-label={tab.label}
              aria-selected={selected}
              onClick={() => setRightTab(tab.key)}
              className={`ws-interactive flex min-h-[38px] items-center justify-center gap-1.5 rounded-[8px] px-2 text-center text-[12px] font-semibold ${
                selected
                  ? "bg-[var(--ws-surface)] text-[var(--ws-ink)] shadow-xs"
                  : "text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.key === "impact" ? tab.shortLabel : tab.label}</span>
            </button>
          );
        })}
      </div>

      {rightTab === "impact" ? (
        <div className="space-y-2">
          <h2 className="ws-serif text-[22px] leading-[1.2] text-[var(--ws-ink)]">
            Dampaknya Buat Saya
          </h2>
          <ArticleImpactPanel
            articleRef={activeArticleRef}
            articleNumber={activeArticle.number}
          />
        </div>
      ) : null}

      {rightTab === "references" ? (
        <div className="space-y-2">
          <h2 className="ws-serif text-[22px] leading-[1.2] text-[var(--ws-ink)]">
            Rujukan
          </h2>
          <CitationGraphPanel
            activeNumber={activeArticle.number}
            connections={activeConnections}
            onSelectArticle={(num) => selectArticle(num)}
          />
        </div>
      ) : null}

      {rightTab === "discussion" ? (
        <ArticleDiscussionPanel
          articleRef={activeArticleRef}
          articleNumber={activeArticle.number}
          regulationPath={regulationPath}
          isLoggedIn={isLoggedIn}
          initialDraftId={initialDraftId}
        />
      ) : null}
    </div>
  );

  const outlinePanelContent = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[15px] font-bold text-[var(--ws-ink)]">
          <List className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
          <h2>Daftar pasal</h2>
        </div>
        {anyRisks ? (
          <button
            type="button"
            aria-pressed={outlineFilter === "risk"}
            onClick={() => setOutlineFilter((prev) => (prev === "all" ? "risk" : "all"))}
            className={`ws-interactive min-h-[30px] rounded-[7px] px-2.5 text-[11.5px] font-semibold ${
              outlineFilter === "risk"
                ? "bg-[var(--ws-ink)] text-white"
                : "bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
            }`}
          >
            Perlu Diwaspadai
          </button>
        ) : null}
      </div>

      {articles.length > 8 ? (
        <div className="ws-search-box flex h-[38px] items-center gap-2 rounded-[8px] border border-[var(--ws-border)] bg-[var(--ws-bg)] px-2.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
          <label htmlFor="outline-article-search" className="sr-only">
            Cari pasal
          </label>
          <input
            id="outline-article-search"
            type="search"
            value={outlineQuery}
            onChange={(event) => setOutlineQuery(event.target.value)}
            placeholder="Cari pasal..."
            className="min-w-0 flex-1 bg-transparent text-[16px] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] lg:text-[13px]"
          />
        </div>
      ) : null}

      <ul className="max-h-[520px] divide-y divide-[var(--ws-border)] overflow-y-auto">
        {filteredArticles.length === 0 ? (
          <li className="py-4 text-[13px] text-[var(--ws-ink-muted)]">
            Tidak ada pasal yang cocok.
          </li>
        ) : (
          filteredArticles.map((item) => {
            const selected = item.number === activeArticle.number;
            const risks = articleRisks.get(item.number) ?? [];
            return (
              <li key={item.number}>
                <button
                  type="button"
                  aria-current={selected ? "true" : undefined}
                  onClick={() => selectArticle(item.number, true)}
                  className={`ws-interactive flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2.5 text-left ${
                    selected ? "bg-[#f0f0ee]" : "hover:bg-[#f7f7f7]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[var(--ws-ink)]">
                      Pasal {item.number}
                    </p>
                    <p className="ws-tabular text-[12px] text-[var(--ws-ink-muted)]">
                      Hlm. {item.page}
                    </p>
                  </div>
                  {risks.length > 0 ? (
                    <span
                      title="Perlu Diwaspadai"
                      className="shrink-0 rounded-full bg-[var(--diff-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[#111211]"
                    >
                      {risks.length}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );

  const centerArticleCard = (
    <section
      aria-label={`Isi Pasal ${activeArticle.number}`}
      className="min-w-0 space-y-4 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="ws-serif text-[28px] leading-[1.18] tracking-[-0.02em] text-[var(--ws-ink)]">
            Pasal {activeArticle.number}
          </h2>
          <p className="ws-tabular mt-0.5 text-[13px] text-[var(--ws-ink-muted)]">
            Halaman {activeArticle.page} pada naskah resmi
          </p>
        </div>

        <button
          type="button"
          onClick={handleAskAssistant}
          disabled={startingChat}
          className="ws-interactive inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-4 text-[13px] font-semibold text-white hover:bg-[#2a2a2a] disabled:opacity-60"
        >
          {startingChat ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{startingChat ? "Membuka asisten..." : "Tanya Asisten"}</span>
        </button>
      </div>

      {chatError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--diff-del-ink)]"
        >
          <span>{chatError}</span>
          <button
            type="button"
            onClick={handleAskAssistant}
            className="ws-interactive inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[var(--ws-ink)] px-3 text-[11.5px] font-semibold text-white"
          >
            <RotateCw className="h-3 w-3" aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      ) : null}

      <div className="h-px bg-[var(--ws-border)]" />

      {/* Article text */}
      <div className="max-w-[68ch] whitespace-pre-line break-words text-[15px] leading-[1.75] text-[var(--ws-ink)]">
        {activeArticle.text}
      </div>

      {/* Export actions per pasal (public, zero-login) */}
      <div className="flex flex-wrap items-start gap-2.5">
        <RdpuPdfButton targets={[activeArticleRef]} />
        <FactCardPngButton articleRef={activeArticleRef} />
      </div>

      {/* Deterministic Perlu Diwaspadai section */}
      <div
        aria-label="Perlu Diwaspadai"
        className="rounded-[12px] border border-[var(--ws-border)] bg-[#fcfbfa] p-4"
      >
        <div className="flex items-center gap-2 text-[14px] font-bold text-[var(--ws-ink)]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#b45309]" aria-hidden="true" />
          <h3>Perlu Diwaspadai</h3>
        </div>
        {activeRisks.length === 0 ? (
          <p className="mt-1.5 text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">
            Tidak ada frasa multitafsir yang terdeteksi otomatis pada Pasal {activeArticle.number}.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2">
            {activeRisks.map((flag, idx) => (
              <li
                key={`${flag.code}-${idx}`}
                className="rounded-[8px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-2.5"
              >
                <span className="inline-flex rounded-full bg-[var(--diff-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[#111211]">
                  {flag.severity === "high" ? "Kritis" : flag.severity === "medium" ? "Sedang" : "Rendah"}
                </span>
                <p className="mt-1 text-[13px] leading-[1.45] text-[var(--ws-ink)]">
                  {flag.message}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );

  return (
    <div data-official-workspace="true" className="ws-embedded space-y-5">
      {/* Toolbar: note, save to collection, source link */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-3">
        <p className="text-[13px] text-[var(--ws-ink-muted)]">
          Hasil ekstraksi naskah resmi{partial ? ", ditampilkan sebagian" : ""}.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {saved ? (
            <Link
              href="/koleksi"
              className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--ws-ink)] bg-[var(--ws-surface-muted)] px-3.5 text-[12.5px] font-semibold text-[var(--ws-ink)]"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tersimpan di koleksi</span>
            </Link>
          ) : (
            <button
              type="button"
              disabled={savingCollection}
              onClick={() => void performSaveToCollection()}
              className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)] disabled:opacity-60"
            >
              {savingCollection ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{savingCollection ? "Menyimpan..." : "Simpan ke koleksi"}</span>
            </button>
          )}

          {sourcePage ? (
            <a
              href={sourcePage}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Naskah resmi (buka di tab baru)"
              className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              <span>Naskah resmi</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </div>

      {collectionError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-2.5 text-[13px] text-[var(--diff-del-ink)]"
        >
          <span>{collectionError}</span>
          <button
            type="button"
            onClick={() => void performSaveToCollection()}
            className="ws-interactive inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[var(--ws-ink)] px-3 text-[12px] font-semibold text-white"
          >
            <RotateCw className="h-3 w-3" aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      ) : null}

      {/* Mobile (< 1024px) tab layout */}
      <div className="space-y-4 lg:hidden">
        <div
          role="tablist"
          aria-label="Bagian workspace pasal"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { key: "outline", label: "Daftar pasal", icon: List },
              { key: "article", label: "Isi pasal", icon: FileText },
              { key: "analysis", label: "Analisis & Diskusi", icon: MessageSquare },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const selected = mobileTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setMobileTab(tab.key)}
                className={`ws-interactive inline-flex min-h-[40px] items-center gap-1.5 rounded-[9px] border px-3 text-[12.5px] font-semibold ${
                  selected
                    ? "border-[var(--ws-ink)] bg-[var(--ws-ink)] text-white"
                    : "border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {mobileTab === "outline" ? (
          <section className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4">
            {outlinePanelContent}
          </section>
        ) : null}

        {mobileTab === "article" ? (
          <div className="space-y-3">
            {centerArticleCard}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setRightTab("impact");
                  setMobileTab("analysis");
                }}
                className="ws-interactive inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12.5px] font-semibold text-[var(--ws-ink)]"
              >
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dampaknya Buat Saya</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRightTab("discussion");
                  setMobileTab("analysis");
                }}
                className="ws-interactive inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12.5px] font-semibold text-[var(--ws-ink)]"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lihat diskusi</span>
              </button>
            </div>
          </div>
        ) : null}

        {mobileTab === "analysis" ? (
          <section className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4">
            {rightPanelContent}
          </section>
        ) : null}
      </div>

      {/* Desktop (>= 1024px) 3-pane workspace */}
      <div className="hidden items-start gap-4 lg:grid lg:grid-cols-[210px_minmax(0,1fr)_360px] xl:grid-cols-[230px_minmax(0,1fr)_400px]">
        <aside
          aria-label="Daftar pasal"
          className="sticky top-20 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-3.5"
        >
          {outlinePanelContent}
        </aside>

        {centerArticleCard}

        <aside
          aria-label="Panel analisis dan diskusi"
          className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
        >
          {rightPanelContent}
        </aside>
      </div>
    </div>
  );
}
