"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  BellRing,
  Bookmark,
  Calendar,
  ChevronDown,
  ExternalLink,
  FileText,
  GitCompare,
  Link2,
  Loader2,
  Minus,
  MoreVertical,
  Plus,
  Scale,
  User,
} from "lucide-react";
import { LoginPromptModal } from "@/components/auth/login-prompt-modal";
import {
  clearPendingIntent,
  readPendingIntent,
  savePendingIntent,
} from "@/components/workspace/pending-intent";
import { useSession } from "@/lib/auth-client";
import type { RegulationChangeStatus } from "@/lib/regulation-catalog";
import {
  buildArticleLinesBySide,
  parseArticleIdFromText,
  previewArticleNumber,
} from "@/lib/regulation-preview-data";
import type {
  OriginalSheetVersion,
  PreviewDiffHunk,
  PreviewTreeArticle,
  PreviewTreeChapter,
  RegulationPreviewDoc,
} from "@/lib/regulation-preview-data";
import { ActionToast, useActionToast } from "./official-pasal-view";
import styles from "./pasal.module.css";

const ArticleDiscussionPanel = dynamic(
  () =>
    import("@/components/regulasi/article-discussion-panel").then(
      (mod) => mod.ArticleDiscussionPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <div className={styles.personaStatusBox} role="status">
        <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <span>Memuat panel diskusi publik...</span>
      </div>
    ),
  },
);

const SAVED_DOCS_KEY_PREFIX = "juriscope:saved-previews:";
const NOTIFICATIONS_KEY_PREFIX = "juriscope:notifications:";

type TopTab = "ringkasan" | "isi" | "riwayat" | "terkait" | "diskusi";
type ViewMode = "unified" | "split";
type PageMode = "baca" | "perubahan";
type PersonaKey = keyof RegulationPreviewDoc["perspectives"];
type LoginPromptReason = "save" | "notify" | null;

const ZOOM_STEPS = [75, 90, 100, 110, 125, 150] as const;

const PERSONA_LABELS: {
  key: keyof RegulationPreviewDoc["perspectives"];
  label: string;
}[] = [
  { key: "warga", label: "Warga Umum" },
  { key: "umkm", label: "Pelaku UMKM" },
  { key: "pekerja", label: "Pekerja Digital" },
  { key: "mahasiswa", label: "Mahasiswa & Peneliti" },
];

const STATUS_CLASS: Record<RegulationChangeStatus, string> = {
  Diubah: styles.statusDiubah,
  Baru: styles.statusBaru,
  Berlaku: styles.statusBerlaku,
  Rancangan: styles.statusRancangan,
  Dicabut: styles.statusRancangan,
};

function StatusPill({ status }: { status: RegulationChangeStatus }) {
  return (
    <span className={`${styles.statusBadge} ${STATUS_CLASS[status]}`}>
      {status === "Rancangan" ? "Perlu Diwaspadai" : status}
    </span>
  );
}

function readStoredList(prefix: string, userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${prefix}${userId}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function writeStoredList(prefix: string, userId: string, values: string[]): void {
  try {
    window.localStorage.setItem(`${prefix}${userId}`, JSON.stringify(values));
  } catch {
    // Ignore storage write errors
  }
}

function hunkContainsArticle(hunk: PreviewDiffHunk, targetArticleId: string): boolean {
  if (hunk.articleId === targetArticleId) return true;
  let currentArticleId = hunk.articleId;
  for (const line of hunk.lines) {
    const plainText = line.segments.map((seg) => seg.text).join("");
    const detectedId = parseArticleIdFromText(plainText);
    if (detectedId) {
      currentArticleId = detectedId;
    }
    if (currentArticleId === targetArticleId) return true;
  }
  return false;
}

function resolveInitialTab(initialTab?: string): TopTab {
  if (initialTab === "diskusi") return "diskusi";
  if (initialTab === "rujukan") return "terkait";
  if (initialTab === "dampak" || initialTab === "ringkasan" || initialTab === "pdf") {
    return "ringkasan";
  }
  return "isi";
}

function splitArticleLabel(label: string): { title: string; topic: string } {
  const parts = label.split("·").map((part) => part.trim());
  const title = parts[0] || label;
  const topic = parts.slice(1).join(" · ");
  return { title, topic };
}

function formatChapterHeading(chapterTitle: string, hunkChapterHeading?: string): string {
  if (hunkChapterHeading) return hunkChapterHeading;
  return chapterTitle.replace(/\s*·\s*/g, " — ").toUpperCase();
}

function buildFallbackNote(
  article: PreviewTreeArticle,
  chapterTitle: string,
  shortCode: string,
  side: "old" | "new",
): string {
  const { title, topic } = splitArticleLabel(article.label);
  const subject = topic || title;
  if (side === "new" && article.badge === "D") {
    return `Ketentuan mengenai ${subject} pada ${chapterTitle} dicabut pada naskah ${shortCode}. Lihat naskah resmi JDIH untuk rincian ketentuan sebelumnya.`;
  }
  if (article.badge) {
    return `Ringkasan topik ${subject} (${chapterTitle}) tercatat pada daftar isi ${shortCode}. Naskah pasal lengkap tersedia pada dokumen resmi JDIH.`;
  }
  return `Ketentuan pokok mengenai ${subject} (${chapterTitle}) tidak berubah pada pratinjau perbandingan ini. Naskah lengkap tersedia pada dokumen resmi JDIH.`;
}

function EditorialPageIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 1.75h5.5L13 5.25v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10.5a1 1 0 0 1 1-1Z" />
      <path d="M9.5 1.75v3.5H13" />
      <path d="M5.5 8h5" />
      <path d="M5.5 10.75h3.75" />
    </svg>
  );
}

function OriginalDocumentPaper({
  version,
  hunks,
  chapters,
  shortCode,
  jdihUrl,
  side,
  activeArticleId,
}: {
  version: OriginalSheetVersion;
  hunks: PreviewDiffHunk[];
  chapters: PreviewTreeChapter[];
  shortCode: string;
  jdihUrl: string;
  side: "old" | "new";
  activeArticleId: string;
}) {
  const articleMap = React.useMemo(() => buildArticleLinesBySide(hunks, side), [hunks, side]);

  const chapterBlocks = React.useMemo(() => {
    const renderedIds = new Set<string>();
    const blocks = chapters
      .map((chapter) => {
        const items = chapter.articles
          .map((article) => {
            const entry = articleMap.get(article.id);
            const lines = entry?.lines ?? [];
            if (side === "old" && article.badge === "A" && lines.length === 0) {
              return null;
            }
            renderedIds.add(article.id);
            return {
              article,
              lines,
              chapterHeading: entry?.chapterHeading,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        if (items.length === 0) return null;
        const firstHunkChapter = items.find((item) => item.chapterHeading)?.chapterHeading;
        return {
          id: chapter.id,
          title: chapter.title,
          heading: formatChapterHeading(chapter.title, firstHunkChapter),
          items,
        };
      })
      .filter((block): block is NonNullable<typeof block> => block !== null);

    // Append any hunk articles not explicitly listed in workingTree.chapters
    const orphanItems: {
      article: PreviewTreeArticle;
      lines: string[];
      chapterHeading: string | undefined;
    }[] = [];
    for (const [articleId, entry] of articleMap.entries()) {
      if (!renderedIds.has(articleId)) {
        orphanItems.push({
          article: { id: articleId, label: articleId.replace("-", " ").toUpperCase() },
          lines: entry.lines,
          chapterHeading: entry.chapterHeading,
        });
      }
    }
    if (orphanItems.length > 0) {
      blocks.push({
        id: "lainnya",
        title: "Ketentuan Lainnya",
        heading: "KETENTUAN LAINNYA",
        items: orphanItems,
      });
    }

    return blocks;
  }, [articleMap, chapters, side]);

  const firstChapter = chapterBlocks[0]?.heading;

  return (
    <div className={styles.paperSheet}>
      <div className={styles.paperHeader}>
        <p className={styles.paperState}>{version.stateHeader}</p>
        <h2 className={styles.paperFormalTitle}>{version.formalTitle}</h2>
        <p className={styles.paperFormalAbout}>{version.formalAbout}</p>
        {firstChapter && <p className={styles.paperChapter}>{firstChapter}</p>}
      </div>

      <div className={styles.originalBody}>
        {chapterBlocks.map((chapter, chapterIdx) => (
          <React.Fragment key={`${side}-${chapter.id}`}>
            {chapterIdx > 0 && (
              <p className={styles.originalInlineChapter}>{chapter.heading}</p>
            )}

            {chapter.items.map(({ article, lines }) => {
              const { title, topic } = splitArticleLabel(article.label);
              const isFocused = activeArticleId === article.id;

              return (
                <div
                  key={`${side}-${article.id}`}
                  id={side === "new" ? `hunk-${article.id}` : undefined}
                  className={`${styles.originalSection} ${
                    isFocused ? styles.hunkBlockFocused : ""
                  }`}
                >
                  {lines.length > 0 ? (
                    lines.map((text, lineIdx) => (
                      <p key={lineIdx} className={styles.originalParagraph}>
                        {text}
                      </p>
                    ))
                  ) : (
                    <>
                      <p className={styles.originalParagraph}>
                        <strong>{title}</strong>
                        {topic ? ` — ${topic}` : ""}
                      </p>
                      <p className={styles.originalUnchangedNote}>
                        {buildFallbackNote(article, chapter.title, shortCode, side)}{" "}
                        <a
                          href={jdihUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.originalUnchangedLink}
                        >
                          Buka naskah resmi JDIH
                        </a>
                        .
                      </p>
                    </>
                  )}
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>

      <footer className={styles.paperFooter}>
        <span>{version.footerLeft}</span>
        <span>{version.footerPage}</span>
      </footer>
    </div>
  );
}

export function RegulationPreviewView({
  doc,
  slug,
  initialArticleId,
  initialUserId = null,
  initialMode = "perubahan",
  initialTab,
}: {
  doc: RegulationPreviewDoc;
  slug: string;
  initialArticleId: string;
  initialUserId?: string | null;
  initialMode?: PageMode;
  initialTab?: string;
}) {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const activeUserId = isPending ? initialUserId : (session?.user?.id ?? null);
  const isLoggedIn = Boolean(activeUserId);

  const [pageMode, setPageMode] = React.useState<PageMode>(initialMode);
  const [selectedPersona, setSelectedPersona] = React.useState<PersonaKey>("warga");
  const [activeTab, setActiveTab] = React.useState<TopTab>(() => resolveInitialTab(initialTab));
  const [viewMode, setViewMode] = React.useState<ViewMode>("unified");
  const [zoomIndex, setZoomIndex] = React.useState<number>(2); // 100%
  const [activeArticleId, setActiveArticleId] = React.useState<string>(initialArticleId);
  const [collapsedChapters, setCollapsedChapters] = React.useState<Record<string, boolean>>({});
  const [isSaved, setIsSaved] = React.useState(false);
  const [isWatched, setIsWatched] = React.useState(false);
  const [loginPrompt, setLoginPrompt] = React.useState<LoginPromptReason>(null);
  const { toast, showToast } = useActionToast();
  const allArticles = React.useMemo(
    () => doc.workingTree.chapters.flatMap((chapter) => chapter.articles),
    [doc.workingTree.chapters],
  );
  const [discussionArticleId, setDiscussionArticleId] = React.useState<string>(initialArticleId);
  const [discussionMounted, setDiscussionMounted] = React.useState(
    () => resolveInitialTab(initialTab) === "diskusi",
  );
  const [hasActiveDiscussionDraft, setHasActiveDiscussionDraft] = React.useState(false);
  const [pendingDiscussionSwitchId, setPendingDiscussionSwitchId] = React.useState<string | null>(
    null,
  );

  // Login return URLs carry the discussed pasal in the hash (?tab=diskusi#pasal-4).
  React.useEffect(() => {
    if (resolveInitialTab(initialTab) !== "diskusi") return;
    const hashId = decodeURIComponent(window.location.hash.slice(1)).toLowerCase();
    if (hashId && allArticles.some((article) => article.id === hashId)) {
      setDiscussionArticleId(hashId);
    }
  }, [allArticles, initialTab]);

  React.useEffect(() => {
    setPageMode(initialMode);
  }, [initialMode]);

  const scrollToArticle = React.useCallback((articleId: string) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(`hunk-${articleId}`);
        if (!el) return;
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
      });
    });
  }, []);

  const switchPageMode = React.useCallback(
    (nextMode: PageMode) => {
      setPageMode(nextMode);
      setActiveTab("isi");
      router.replace(nextMode === "baca" ? `/pasal/${slug}?mode=baca` : `/pasal/${slug}`, {
        scroll: false,
      });
      if (nextMode === "baca") {
        scrollToArticle(activeArticleId);
      }
    },
    [activeArticleId, router, scrollToArticle, slug],
  );

  const resumedRef = React.useRef(false);

  const zoomPercent = ZOOM_STEPS[zoomIndex] ?? 100;
  const zoomScale = zoomPercent / 100;

  React.useEffect(() => {
    if (!activeUserId) {
      setIsSaved(false);
      setIsWatched(false);
      return;
    }
    setIsSaved(readStoredList(SAVED_DOCS_KEY_PREFIX, activeUserId).includes(doc.docKey));
    setIsWatched(
      readStoredList(NOTIFICATIONS_KEY_PREFIX, activeUserId).includes(doc.catalogId),
    );
  }, [activeUserId, doc.catalogId, doc.docKey]);

  React.useEffect(() => {
    if (!activeUserId || resumedRef.current) return;
    const pending = readPendingIntent();
    if (!pending) return;

    if (pending.kind === "save_preview_doc" && pending.docKey === doc.docKey) {
      resumedRef.current = true;
      clearPendingIntent();
      const current = readStoredList(SAVED_DOCS_KEY_PREFIX, activeUserId);
      const next = current.includes(doc.docKey) ? current : [...current, doc.docKey];
      writeStoredList(SAVED_DOCS_KEY_PREFIX, activeUserId, next);
      setIsSaved(true);
      showToast("Dokumen disimpan");
    } else if (
      pending.kind === "enable_notification" &&
      pending.regulationId === doc.catalogId
    ) {
      resumedRef.current = true;
      clearPendingIntent();
      const current = readStoredList(NOTIFICATIONS_KEY_PREFIX, activeUserId);
      const next = current.includes(doc.catalogId) ? current : [...current, doc.catalogId];
      writeStoredList(NOTIFICATIONS_KEY_PREFIX, activeUserId, next);
      setIsWatched(true);
      showToast("Notifikasi peraturan diaktifkan");
    }
  }, [activeUserId, doc.catalogId, doc.docKey, showToast]);

  const handleToggleSave = () => {
    if (!activeUserId) {
      setLoginPrompt("save");
      return;
    }
    const current = readStoredList(SAVED_DOCS_KEY_PREFIX, activeUserId);
    const exists = current.includes(doc.docKey);
    const next = exists
      ? current.filter((key) => key !== doc.docKey)
      : [...current, doc.docKey];
    writeStoredList(SAVED_DOCS_KEY_PREFIX, activeUserId, next);
    setIsSaved(!exists);
    showToast(exists ? "Dokumen dihapus dari simpanan" : "Dokumen disimpan");
  };

  const handleToggleNotification = () => {
    if (!activeUserId) {
      setLoginPrompt("notify");
      return;
    }
    const current = readStoredList(NOTIFICATIONS_KEY_PREFIX, activeUserId);
    const exists = current.includes(doc.catalogId);
    const next = exists
      ? current.filter((id) => id !== doc.catalogId)
      : [...current, doc.catalogId];
    writeStoredList(NOTIFICATIONS_KEY_PREFIX, activeUserId, next);
    setIsWatched(!exists);
    showToast(exists ? "Notifikasi peraturan dinonaktifkan" : "Notifikasi peraturan diaktifkan");
  };

  const loginReturnUrl = `/pasal/${slug}`;
  // Saves the pending intent; LoginPromptModal's link then navigates to /masuk.
  const handleConfirmLogin = () => {
    const returnUrl = loginReturnUrl;
    if (loginPrompt === "save") {
      savePendingIntent({
        kind: "save_preview_doc",
        docKey: doc.docKey,
        returnUrl,
      });
    } else if (loginPrompt === "notify") {
      savePendingIntent({
        kind: "enable_notification",
        regulationId: doc.catalogId,
        regulationTitle: doc.title,
        returnUrl,
      });
    }
    setLoginPrompt(null);
  };

  const openDiscussionTab = () => {
    if (!hasActiveDiscussionDraft) {
      setDiscussionArticleId(activeArticleId);
      setPendingDiscussionSwitchId(null);
    }
    setDiscussionMounted(true);
    setActiveTab("diskusi");
  };

  const [quickMenuOpen, setQuickMenuOpen] = React.useState(false);
  const quickMenuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!quickMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!quickMenuRef.current?.contains(event.target as Node)) {
        setQuickMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuickMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [quickMenuOpen]);

  const openPdfSectionInSummary = () => {
    setActiveTab("ringkasan");
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const el = document.getElementById("dokumen-resmi-pdf");
        if (el) {
          const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        }
      }, 40);
    });
  };

  const handleCopyPageLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast("Tautan peraturan berhasil disalin.");
    } catch {
      showToast("Gagal menyalin tautan peraturan.");
    }
  };

  const applyDiscussionArticleChange = (nextId: string) => {
    setPendingDiscussionSwitchId(null);
    setHasActiveDiscussionDraft(false);
    setDiscussionArticleId(nextId);
    setActiveArticleId(nextId);
  };

  const handleSelectArticle = (articleId: string) => {
    setActiveArticleId(articleId);
    if (activeTab !== "isi") {
      setActiveTab("isi");
    }
    scrollToArticle(articleId);
  };

  const toggleChapter = (chapterId: string) => {
    setCollapsedChapters((prev) => ({ ...prev, [chapterId]: !prev[chapterId] }));
  };

  const handleZoomOut = () => {
    setZoomIndex((prev) => Math.max(0, prev - 1));
  };

  const handleZoomIn = () => {
    setZoomIndex((prev) => Math.min(ZOOM_STEPS.length - 1, prev + 1));
  };

  const handleZoomReset = () => {
    setZoomIndex(2);
  };

  const firstChapterHeading = doc.documentSheet.hunks[0]?.chapterHeading;
  const activeArticleMeta = React.useMemo(() => {
    for (const chapter of doc.workingTree.chapters) {
      const found = chapter.articles.find((article) => article.id === activeArticleId);
      if (found) {
        return { chapterTitle: chapter.title, article: found };
      }
    }
    return null;
  }, [activeArticleId, doc.workingTree.chapters]);
  const activeArticleInHunks = React.useMemo(
    () => doc.documentSheet.hunks.some((hunk) => hunkContainsArticle(hunk, activeArticleId)),
    [activeArticleId, doc.documentSheet.hunks],
  );

  return (
    <div className={styles.shell}>
      <ActionToast toast={toast} />
      <div className={styles.container}>
        {/* Top Row: Breadcrumb (Kiri) + Simpan & Notifikasi (Pojok Kanan Atas) */}
        <div className={styles.headerTopRow}>
          <nav aria-label="Jejak navigasi" className={styles.breadcrumb}>
            <ol>
              <li>
                <Link href="/jelajah">Jelajah</Link>
              </li>
              <li>
                <Link href={`/jelajah?jenis=${encodeURIComponent(doc.kindCode)}`}>
                  {doc.kindLabel}
                </Link>
              </li>
              <li aria-current="page">{doc.shortCode}</li>
            </ol>
          </nav>

          <div className={styles.headerCornerActions}>
            <button
              type="button"
              className={`${styles.watchBtn} ${
                isLoggedIn && isWatched ? styles.watchBtnActive : ""
              }`}
              aria-pressed={isLoggedIn ? isWatched : undefined}
              aria-label={
                isLoggedIn && isWatched
                  ? `Nonaktifkan notifikasi untuk ${doc.title}`
                  : `Aktifkan notifikasi untuk ${doc.title}`
              }
              title={
                !isLoggedIn
                  ? "Masuk terlebih dahulu untuk mengaktifkan notifikasi peraturan ini"
                  : isWatched
                    ? "Notifikasi aktif — klik untuk menonaktifkan"
                    : "Aktifkan notifikasi tentang peraturan ini"
              }
              onClick={handleToggleNotification}
            >
              {isLoggedIn && isWatched ? (
                <BellRing size={18} aria-hidden="true" />
              ) : (
                <Bell size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Regulation Header */}
        <header className={styles.header}>
          <h1 className={styles.title}>{doc.title}</h1>

          <div className={styles.metaBar}>
            <div className={styles.metaLeft}>
              <StatusPill status={doc.status} />

              <span className={styles.metaItem}>
                <Scale size={14} aria-hidden="true" />
                <span>{doc.kindLabel}</span>
              </span>

              <span className={styles.metaItem}>
                <FileText size={14} aria-hidden="true" />
                <span>{doc.headerMeta.numberYear.replace(/\s+Tahun\s+\d{4}\b/i, "")}</span>
              </span>

              <span className={styles.metaItem}>
                <Calendar size={14} aria-hidden="true" />
                <span>{doc.headerMeta.dateInfo}</span>
              </span>

              <span className={styles.metaItem}>
                <GitCompare size={14} aria-hidden="true" />
                <span>{doc.headerMeta.changeRelation}</span>
              </span>
            </div>

            <div className={styles.metaActions}>
              <div
                className={styles.modeSwitch}
                role="group"
                aria-label="Pilih mode tampilan peraturan"
              >
                <button
                  type="button"
                  aria-pressed={pageMode === "baca"}
                  className={`${styles.modeSwitchBtn} ${
                    pageMode === "baca" ? styles.modeSwitchBtnActive : ""
                  }`}
                  onClick={() => switchPageMode("baca")}
                >
                  <EditorialPageIcon />
                  <span>Mode Baca</span>
                </button>
                <button
                  type="button"
                  aria-pressed={pageMode === "perubahan"}
                  className={`${styles.modeSwitchBtn} ${
                    pageMode === "perubahan" ? styles.modeSwitchBtnActive : ""
                  }`}
                  onClick={() => switchPageMode("perubahan")}
                >
                  <GitCompare size={14} aria-hidden="true" />
                  <span>Mode Perubahan</span>
                </button>
              </div>

              <div className={styles.quickMenuWrap} ref={quickMenuRef}>
                <button
                  type="button"
                  className={styles.quickMenuTrigger}
                  aria-label="Menu akses cepat"
                  aria-haspopup="menu"
                  aria-expanded={quickMenuOpen}
                  title="Akses cepat"
                  onClick={() => setQuickMenuOpen((prev) => !prev)}
                >
                  <MoreVertical size={17} aria-hidden="true" />
                </button>

                {quickMenuOpen && (
                  <div className={styles.quickMenuDropdown} role="menu" aria-label="Akses cepat peraturan">
                    <a
                      href={doc.identity.jdihUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      className={styles.quickMenuItem}
                      onClick={() => setQuickMenuOpen(false)}
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      <span>Buka Dokumen Resmi PDF</span>
                    </a>
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.quickMenuItem}
                      onClick={() => {
                        setQuickMenuOpen(false);
                        openPdfSectionInSummary();
                      }}
                    >
                      <FileText size={14} aria-hidden="true" />
                      <span>Info PDF &amp; Sumber Resmi</span>
                    </button>
                    <div className={styles.quickMenuDivider} role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.quickMenuItem}
                      onClick={() => {
                        setQuickMenuOpen(false);
                        void handleCopyPageLink();
                      }}
                    >
                      <Link2 size={14} aria-hidden="true" />
                      <span>Salin Tautan Peraturan</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Sub-Navigation Tabs */}
        <div className={styles.tabsBar} role="tablist" aria-label="Bagian dokumen">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "ringkasan"}
            className={`${styles.tabBtn} ${activeTab === "ringkasan" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("ringkasan")}
          >
            Ringkasan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "isi"}
            className={`${styles.tabBtn} ${activeTab === "isi" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("isi")}
          >
            Isi Peraturan ({doc.totalArticlesCount} Pasal)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "riwayat"}
            className={`${styles.tabBtn} ${activeTab === "riwayat" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("riwayat")}
          >
            Riwayat Perubahan ({doc.history.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "terkait"}
            className={`${styles.tabBtn} ${activeTab === "terkait" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("terkait")}
          >
            Peraturan Terkait ({doc.relations.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "diskusi"}
            className={`${styles.tabBtn} ${activeTab === "diskusi" ? styles.tabBtnActive : ""}`}
            onClick={openDiscussionTab}
          >
            Diskusi
          </button>
        </div>

        {/* Tab Panel: Isi Peraturan */}
        {activeTab === "isi" && (
          <div className={styles.workspaceGrid}>
            {/* Left Sidebar: Daftar Pasal */}
            <aside
              className={styles.treeCard}
              aria-label={pageMode === "baca" ? "Daftar pasal" : "Daftar pasal berubah"}
            >
              <div className={`${styles.treeBody} ${styles.treeBodyScroll}`}>
                {doc.workingTree.chapters.map((chapter) => {
                  const isCollapsed = Boolean(collapsedChapters[chapter.id]);
                  return (
                    <div key={chapter.id} className={styles.chapterGroup}>
                      <button
                        type="button"
                        className={styles.chapterBtn}
                        aria-expanded={!isCollapsed}
                        onClick={() => toggleChapter(chapter.id)}
                      >
                        <ChevronDown
                          size={12}
                          aria-hidden="true"
                          className={isCollapsed ? styles.chevronCollapsed : undefined}
                        />
                        <span>{chapter.title}</span>
                      </button>

                      {!isCollapsed && (
                        <ul className={styles.articleList}>
                          {chapter.articles.map((article) => {
                            const isActive = activeArticleId === article.id;
                            const isUnchanged = !article.badge;
                            return (
                              <li key={article.id}>
                                <button
                                  type="button"
                                  className={`${styles.articleItem} ${
                                    isActive ? styles.articleItemActive : ""
                                  } ${isUnchanged ? styles.articleItemMuted : ""}`}
                                  onClick={() => handleSelectArticle(article.id)}
                                >
                                  <span className={styles.articleLabel}>{article.label}</span>
                                  {pageMode === "perubahan" && article.badge && (
                                    <span className={styles.articleDiffMeta}>
                                      {typeof article.added === "number" && (
                                        <span className={styles.statAdd}>+{article.added}</span>
                                      )}
                                      {typeof article.removed === "number" && (
                                        <span className={styles.statDel}>-{article.removed}</span>
                                      )}
                                      <span
                                        className={`${styles.dot} ${
                                          article.badge === "M"
                                            ? styles.dotMod
                                            : article.badge === "A"
                                              ? styles.dotAdd
                                              : styles.dotDel
                                        }`}
                                        aria-hidden="true"
                                      />
                                      <span className="sr-only">
                                        {article.badge === "M"
                                          ? "Diubah"
                                          : article.badge === "A"
                                            ? "Ditambah"
                                            : "Dicabut"}
                                      </span>
                                    </span>
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>

              {pageMode === "perubahan" && (
                <div className={styles.treeLegend}>
                  <span>
                    <span className={`${styles.dot} ${styles.dotMod}`} aria-hidden="true" /> Diubah
                  </span>
                  <span>
                    <span className={`${styles.dot} ${styles.dotAdd}`} aria-hidden="true" /> Ditambah
                  </span>
                  <span>
                    <span className={`${styles.dot} ${styles.dotDel}`} aria-hidden="true" /> Dicabut
                  </span>
                </div>
              )}
            </aside>

            {/* Center Column: Document Reader Frame */}
            <section
              className={styles.docFrame}
              aria-label={pageMode === "baca" ? "Naskah isi peraturan" : "Naskah perbandingan pasal"}
            >
              <div className={styles.docToolbar}>
                <div className={styles.docToolbarLeft}>
                  <span className={styles.docFileName}>
                    {pageMode === "baca"
                      ? doc.documentSheet.newVersion.fileName
                      : viewMode === "unified"
                        ? doc.documentSheet.fileName
                        : `${doc.documentSheet.oldVersion.fileName} ↔ ${doc.documentSheet.newVersion.fileName}`}
                  </span>
                  <span className={styles.docPageMeta}>
                    · {pageMode === "baca" ? "Naskah Utuh" : doc.documentSheet.pageLabel}
                  </span>
                </div>

                <div className={styles.docToolbarRight}>
                  {pageMode === "perubahan" && (
                    <>
                      <div
                        className={styles.viewModeGroup}
                        role="group"
                        aria-label="Mode tampilan dokumen"
                      >
                        <button
                          type="button"
                          className={`${styles.docModeBtn} ${
                            viewMode === "unified" ? styles.docModeBtnActive : ""
                          }`}
                          aria-pressed={viewMode === "unified"}
                          onClick={() => setViewMode("unified")}
                        >
                          Unified View
                        </button>
                        <button
                          type="button"
                          className={`${styles.docModeBtn} ${
                            viewMode === "split" ? styles.docModeBtnActive : ""
                          }`}
                          aria-pressed={viewMode === "split"}
                          onClick={() => setViewMode("split")}
                        >
                          Split View
                        </button>
                      </div>

                      <span className={styles.toolbarDivider} aria-hidden="true" />
                    </>
                  )}

                  <div className={styles.zoomControls} role="group" aria-label="Kontrol perbesaran dokumen">
                    <button
                      type="button"
                      className={styles.zoomBtn}
                      aria-label="Perkecil dokumen"
                      title="Perkecil"
                      disabled={zoomIndex === 0}
                      onClick={handleZoomOut}
                    >
                      <Minus size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={styles.zoomLabelBtn}
                      title="Kembalikan ke ukuran 100%"
                      onClick={handleZoomReset}
                    >
                      {zoomPercent}%
                    </button>
                    <button
                      type="button"
                      className={styles.zoomBtn}
                      aria-label="Perbesar dokumen"
                      title="Perbesar"
                      disabled={zoomIndex === ZOOM_STEPS.length - 1}
                      onClick={handleZoomIn}
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              <div className={styles.docViewport}>
                <div
                  className={styles.docScaleStage}
                  style={
                    {
                      "--doc-scale": zoomScale,
                      width: `${zoomPercent}%`,
                    } as React.CSSProperties
                  }
                >
                  {pageMode === "baca" ? (
                    <OriginalDocumentPaper
                      version={doc.documentSheet.newVersion}
                      hunks={doc.documentSheet.hunks}
                      chapters={doc.workingTree.chapters}
                      shortCode={doc.shortCode}
                      jdihUrl={doc.identity.jdihUrl}
                      side="new"
                      activeArticleId={activeArticleId}
                    />
                  ) : viewMode === "unified" ? (
                    <div className={styles.paperSheet}>
                      <div className={styles.paperHeader}>
                        <p className={styles.paperState}>{doc.documentSheet.stateHeader}</p>
                        <h2 className={styles.paperFormalTitle}>{doc.documentSheet.formalTitle}</h2>
                        <p className={styles.paperFormalAbout}>{doc.documentSheet.formalAbout}</p>
                        {firstChapterHeading && (
                          <p className={styles.paperChapter}>{firstChapterHeading}</p>
                        )}
                      </div>

                      <div className={styles.hunksWrap}>
                        {!activeArticleInHunks && activeArticleMeta && (
                          <div
                            id={`hunk-${activeArticleId}`}
                            className={`${styles.unchangedArticleCard} ${styles.hunkBlockFocused}`}
                          >
                            <div className={styles.unchangedArticleCopy}>
                              <p className={styles.unchangedArticleTitle}>
                                {activeArticleMeta.article.label} ({activeArticleMeta.chapterTitle})
                              </p>
                              <p className={styles.unchangedArticleDesc}>
                                Pasal ini tidak berada dalam cuplikan perbandingan di bawah. Buka
                                mode Baca Isi Regulasi untuk melihat posisinya di naskah utuh.
                              </p>
                            </div>
                            <button
                              type="button"
                              className={styles.actionBtn}
                              onClick={() => switchPageMode("baca")}
                            >
                              <EditorialPageIcon />
                              <span>Baca Isi Regulasi</span>
                            </button>
                          </div>
                        )}

                        {doc.documentSheet.hunks.map((hunk, hunkIdx) => {
                          const isFocused = hunkContainsArticle(hunk, activeArticleId);
                          let currentRowArticleId = hunk.articleId;
                          const anchoredSubIds = new Set<string>([hunk.articleId]);

                          return (
                            <div
                              key={hunk.id}
                              id={`hunk-${hunk.articleId}`}
                              className={`${styles.hunkBlock} ${
                                isFocused ? styles.hunkBlockFocused : ""
                              }`}
                            >
                              {hunkIdx > 0 && hunk.chapterHeading && (
                                <div className={styles.inlineChapterRow}>{hunk.chapterHeading}</div>
                              )}

                              <div className={styles.hunkHeader}>
                                <span className={styles.hunkDots}>···</span>
                                <span className={styles.hunkHeaderText}>{hunk.header}</span>
                              </div>

                              <div className={styles.diffLines}>
                                {hunk.lines.map((line, lineIdx) => {
                                  const plainText = line.segments.map((seg) => seg.text).join("");
                                  const detectedId = parseArticleIdFromText(plainText);
                                  if (detectedId) {
                                    currentRowArticleId = detectedId;
                                  }
                                  let rowAnchorId: string | undefined;
                                  if (!anchoredSubIds.has(currentRowArticleId)) {
                                    anchoredSubIds.add(currentRowArticleId);
                                    rowAnchorId = `hunk-${currentRowArticleId}`;
                                  }

                                  const rowClass =
                                    line.type === "del"
                                      ? styles.lineDel
                                      : line.type === "add"
                                        ? styles.lineAdd
                                        : styles.lineContext;

                                  const sign =
                                    line.type === "del"
                                      ? "-"
                                      : line.type === "add"
                                        ? "+"
                                        : "";

                                  return (
                                    <div
                                      key={lineIdx}
                                      id={rowAnchorId}
                                      className={`${styles.diffRow} ${rowClass}`}
                                    >
                                      <span className={styles.lineNum} aria-hidden="true">
                                        {line.oldLine ?? ""}
                                      </span>
                                      <span className={styles.lineNum} aria-hidden="true">
                                        {line.newLine ?? ""}
                                      </span>
                                      <span className={styles.lineSign} aria-hidden="true">
                                        {sign}
                                      </span>
                                      <p className={styles.lineText}>
                                        {line.segments.map((seg, segIdx) => {
                                          if (seg.highlight === "del") {
                                            return (
                                              <del key={segIdx} className={styles.wordDel}>
                                                {seg.text}
                                              </del>
                                            );
                                          }
                                          if (seg.highlight === "add") {
                                            return (
                                              <ins key={segIdx} className={styles.wordAdd}>
                                                {seg.text}
                                              </ins>
                                            );
                                          }
                                          return (
                                            <React.Fragment key={segIdx}>{seg.text}</React.Fragment>
                                          );
                                        })}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <footer className={styles.paperFooter}>
                        <span>{doc.documentSheet.footerLeft}</span>
                        <span>{doc.documentSheet.footerPage}</span>
                      </footer>
                    </div>
                  ) : (
                    <div className={styles.splitSheetsGrid}>
                      <div className={styles.splitColumn}>
                        <div className={styles.splitColumnLabel}>
                          <span>Peraturan Lama</span>
                          <span>{doc.documentSheet.oldVersion.fileName}</span>
                        </div>
                        <OriginalDocumentPaper
                          version={doc.documentSheet.oldVersion}
                          hunks={doc.documentSheet.hunks}
                          chapters={doc.workingTree.chapters}
                          shortCode={doc.shortCode}
                          jdihUrl={doc.identity.jdihUrl}
                          side="old"
                          activeArticleId={activeArticleId}
                        />
                      </div>

                      <div className={styles.splitColumn}>
                        <div className={styles.splitColumnLabel}>
                          <span>Peraturan Baru</span>
                          <span>{doc.documentSheet.newVersion.fileName}</span>
                        </div>
                        <OriginalDocumentPaper
                          version={doc.documentSheet.newVersion}
                          hunks={doc.documentSheet.hunks}
                          chapters={doc.workingTree.chapters}
                          shortCode={doc.shortCode}
                          jdihUrl={doc.identity.jdihUrl}
                          side="new"
                          activeArticleId={activeArticleId}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Tab Panel: Ringkasan (Kiri: Inti Perubahan, Dampak, PDF | Kanan: Identitas Resmi) */}
        {activeTab === "ringkasan" && (
          <section className={styles.altPanel} aria-label="Ringkasan perubahan, identitas resmi, dan dampak">
            <div className={styles.summaryLayout}>
              <div className={styles.summaryMainCol}>
                <div className={styles.summaryCard}>
                  <span className={styles.cardHeading}>INTI PERUBAHAN</span>
                  <p className={styles.summaryLead}>{doc.summary}</p>
                </div>

                <section className={styles.summaryCard} aria-label="Dampaknya Buat Saya">
                  <h3 className={styles.cardHeading}>DAMPAKNYA BUAT SAYA</h3>
                  <div
                    role="tablist"
                    aria-label="Pilih peran terdampak"
                    className={styles.personaTabs}
                  >
                    {PERSONA_LABELS.map((persona) => {
                      const isSelected = selectedPersona === persona.key;
                      return (
                        <button
                          key={persona.key}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          className={`${styles.personaTab} ${
                            isSelected ? styles.personaTabActive : ""
                          }`}
                          onClick={() => setSelectedPersona(persona.key)}
                        >
                          <User size={12} aria-hidden="true" />
                          <span>{persona.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className={styles.personaBody}>{doc.perspectives[selectedPersona]}</p>
                  <p className={styles.personaDisclaimer}>
                    Ringkasan ini bersifat informatif dan bukan nasihat hukum resmi.
                  </p>
                </section>
              </div>

              <aside className={styles.summarySideCol} aria-label="Identitas resmi dan dokumen PDF">
                <div className={styles.summaryCard}>
                  <h3 className={styles.cardHeading}>IDENTITAS RESMI</h3>
                  <dl className={styles.identityList}>
                    <div>
                      <dt>Jenis</dt>
                      <dd>{doc.identity.jenis}</dd>
                    </div>
                    <div>
                      <dt>Nomor &amp; Tahun</dt>
                      <dd>{doc.identity.nomorTahun}</dd>
                    </div>
                    <div>
                      <dt>Diundangkan</dt>
                      <dd>{doc.identity.diundangkan}</dd>
                    </div>
                    <div>
                      <dt>Instansi</dt>
                      <dd>{doc.identity.instansi}</dd>
                    </div>
                    <div>
                      <dt>Sumber Resmi</dt>
                      <dd>{doc.identity.sumberResmi}</dd>
                    </div>
                  </dl>
                </div>

                <div id="dokumen-resmi-pdf" className={styles.pdfInfoCard}>
                  <FileText size={20} aria-hidden="true" />
                  <div>
                    <span className={styles.cardHeading}>DOKUMEN RESMI PDF</span>
                    <h2 className={styles.pdfInfoTitle}>{doc.documentSheet.fileName}</h2>
                    <p className={styles.pdfInfoDesc}>
                      Sumber rujukan resmi: {doc.identity.sumberResmi} ({doc.identity.instansi}). Buka
                      dokumen asli di portal JDIH untuk melihat berkas PDF sumber.
                    </p>
                    <div className={styles.pdfInfoActions}>
                      <a
                        href={doc.identity.jdihUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.actionBtnPrimary}
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                        <span>Buka di Portal JDIH</span>
                      </a>
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </section>
        )}

        {/* Tab Panel: Riwayat Perubahan */}
        {activeTab === "riwayat" && (
          <section className={styles.altPanel} aria-label="Riwayat perubahan peraturan">
            <div className={styles.timelineList}>
              {doc.history.map((entry, idx) => (
                <div key={idx} className={styles.timelineCard}>
                  <div className={styles.timelineTop}>
                    <strong>{entry.code}</strong>
                    <span className={styles.timelineStatus}>{entry.status}</span>
                    <span className={styles.timelineDate}>{entry.date}</span>
                  </div>
                  <p>{entry.summary}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab Panel: Peraturan Terkait */}
        {activeTab === "terkait" && (
          <section className={styles.altPanel} aria-label="Daftar peraturan terkait">
            <div className={styles.personaGrid}>
              {doc.relations.map((rel, idx) => (
                <div key={idx} className={styles.personaCard}>
                  <span className={styles.relationKind}>{rel.kind}</span>
                  <strong className={styles.relationCode}>{rel.code}</strong>
                  <p>{rel.description}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab Panel: Diskusi (tetap mounted setelah dibuka agar ketikan draf tidak hilang saat pindah tab) */}
        {(discussionMounted || activeTab === "diskusi") && (() => {
          const discussionNumber = previewArticleNumber(discussionArticleId);
          const pendingNumber = pendingDiscussionSwitchId
            ? previewArticleNumber(pendingDiscussionSwitchId)
            : null;
          const discussionRef = `preview/${doc.docKey}#${discussionArticleId}`;
          return (
            <section
              className={styles.altPanel}
              aria-label="Diskusi publik pasal"
              hidden={activeTab !== "diskusi"}
            >
              <div className={`ws-embedded ${styles.summaryCard}`}>
                <div className={styles.discussionArticleBar}>
                  <div>
                    <span className={styles.cardHeading}>PASAL YANG DIDISKUSIKAN</span>
                    <p className={styles.discussionArticleSubtitle}>
                      {doc.shortCode} · Pasal {discussionNumber}
                    </p>
                  </div>
                  {allArticles.length > 1 ? (
                    <div className={styles.discussionPickerWrap}>
                      <label
                        htmlFor="preview-discussion-article-select"
                        className={styles.discussionPickerLabel}
                      >
                        Pilih pasal:
                      </label>
                      <select
                        id="preview-discussion-article-select"
                        value={discussionArticleId}
                        onChange={(event) => {
                          const nextId = event.target.value;
                          if (nextId === discussionArticleId) {
                            setPendingDiscussionSwitchId(null);
                            return;
                          }
                          if (hasActiveDiscussionDraft) {
                            setPendingDiscussionSwitchId(nextId);
                            return;
                          }
                          applyDiscussionArticleChange(nextId);
                        }}
                        className={styles.discussionSelect}
                      >
                        {allArticles.map((article) => (
                          <option key={article.id} value={article.id}>
                            {article.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>

                {pendingDiscussionSwitchId && pendingNumber ? (
                  <div role="alert" className={styles.discussionSwitchConfirm}>
                    <div className={styles.discussionSwitchConfirmText}>
                      <AlertTriangle size={15} aria-hidden="true" />
                      <span>
                        Ada draf komentar yang belum disimpan pada Pasal {discussionNumber}. Pindah
                        ke Pasal {pendingNumber} dan buang ketikan sementara?
                      </span>
                    </div>
                    <div className={styles.discussionSwitchConfirmActions}>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        onClick={() => setPendingDiscussionSwitchId(null)}
                      >
                        Tetap di Pasal {discussionNumber}
                      </button>
                      <button
                        type="button"
                        className={styles.actionBtnPrimary}
                        onClick={() => applyDiscussionArticleChange(pendingDiscussionSwitchId)}
                      >
                        Buang &amp; Pindah
                      </button>
                    </div>
                  </div>
                ) : null}

                <ArticleDiscussionPanel
                  key={discussionRef}
                  articleRef={discussionRef}
                  articleNumber={discussionNumber}
                  regulationPath={slug}
                  isLoggedIn={isLoggedIn}
                  returnPathPrefix="/pasal"
                  onDraftStateChange={setHasActiveDiscussionDraft}
                />
              </div>
            </section>
          );
        })()}
      </div>

      <LoginPromptModal
        open={loginPrompt !== null}
        icon={loginPrompt === "notify" ? <Bell size={18} /> : <Bookmark size={18} />}
        title={
          loginPrompt === "notify"
            ? "Masuk untuk mengaktifkan notifikasi"
            : "Masuk untuk menyimpan peraturan"
        }
        description={
          loginPrompt === "notify" ? (
            <>
              Kamu perlu masuk ke akun Juriscope terlebih dahulu untuk mengaktifkan notifikasi
              perubahan tentang <strong>“{doc.title}”</strong>.
            </>
          ) : (
            <>
              Kamu perlu masuk ke akun Juriscope terlebih dahulu untuk menyimpan{" "}
              <strong>“{doc.title}”</strong> ke daftar simpananmu.
            </>
          )
        }
        loginHref={`/masuk?callbackURL=${encodeURIComponent(loginReturnUrl)}`}
        onLogin={handleConfirmLogin}
        onClose={() => setLoginPrompt(null)}
      />
    </div>
  );
}
