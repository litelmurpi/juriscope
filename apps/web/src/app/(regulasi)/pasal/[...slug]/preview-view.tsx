"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  Bell,
  BellRing,
  Bookmark,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  GitCompare,
  LogIn,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  clearPendingIntent,
  readPendingIntent,
  savePendingIntent,
} from "@/components/workspace/pending-intent";
import { useSession } from "@/lib/auth-client";
import type { RegulationChangeStatus } from "@/lib/regulation-catalog";
import type {
  OriginalSheetVersion,
  PreviewDiffHunk,
  RegulationPreviewDoc,
} from "@/lib/regulation-preview-data";
import styles from "./pasal.module.css";

const SAVED_DOCS_KEY_PREFIX = "juriscope:saved-previews:";
const NOTIFICATIONS_KEY_PREFIX = "juriscope:notifications:";

type TopTab = "ringkasan" | "isi" | "riwayat" | "terkait" | "pdf";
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

function StatusPill({ status }: { status: RegulationChangeStatus }) {
  if (status === "Diubah") {
    return (
      <span className={`${styles.statusBadge} ${styles.statusDiubah}`}>
        <Pencil size={12} aria-hidden="true" />
        Diubah
      </span>
    );
  }
  if (status === "Baru") {
    return (
      <span className={`${styles.statusBadge} ${styles.statusBaru}`}>
        <Sparkles size={12} aria-hidden="true" />
        Baru
      </span>
    );
  }
  if (status === "Berlaku") {
    return (
      <span className={`${styles.statusBadge} ${styles.statusBerlaku}`}>
        <CheckCircle2 size={12} aria-hidden="true" />
        Berlaku
      </span>
    );
  }
  return (
    <span className={`${styles.statusBadge} ${styles.statusRancangan}`}>
      <AlertCircle size={12} aria-hidden="true" />
      Perlu Diwaspadai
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

function OriginalDocumentPaper({
  version,
  hunks,
  side,
  activeArticleId,
}: {
  version: OriginalSheetVersion;
  hunks: PreviewDiffHunk[];
  side: "old" | "new";
  activeArticleId: string;
}) {
  const firstChapter = hunks.find((h) =>
    h.lines.some((l) => (side === "old" ? l.type !== "add" : l.type !== "del")),
  )?.chapterHeading;

  return (
    <div className={styles.paperSheet}>
      <div className={styles.paperHeader}>
        <p className={styles.paperState}>{version.stateHeader}</p>
        <h2 className={styles.paperFormalTitle}>{version.formalTitle}</h2>
        <p className={styles.paperFormalAbout}>{version.formalAbout}</p>
        {firstChapter && <p className={styles.paperChapter}>{firstChapter}</p>}
      </div>

      <div className={styles.originalBody}>
        {hunks.map((hunk, hunkIdx) => {
          const sideLines = hunk.lines.filter((line) =>
            side === "old" ? line.type !== "add" : line.type !== "del",
          );
          if (sideLines.length === 0) return null;

          const showInlineChapter =
            hunkIdx > 0 && hunk.chapterHeading && hunk.chapterHeading !== firstChapter;

          return (
            <div
              key={`${side}-${hunk.id}`}
              id={side === "new" ? `hunk-${hunk.articleId}` : undefined}
              className={`${styles.originalSection} ${
                activeArticleId === hunk.articleId ? styles.hunkBlockFocused : ""
              }`}
            >
              {showInlineChapter && (
                <p className={styles.originalInlineChapter}>{hunk.chapterHeading}</p>
              )}

              {sideLines.map((line, lineIdx) => (
                <p key={lineIdx} className={styles.originalParagraph}>
                  {line.segments.map((seg) => seg.text).join("")}
                </p>
              ))}
            </div>
          );
        })}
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
}: {
  doc: RegulationPreviewDoc;
  slug: string;
  initialArticleId: string;
  initialUserId?: string | null;
  initialMode?: PageMode;
}) {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const activeUserId = isPending ? initialUserId : (session?.user?.id ?? null);
  const isLoggedIn = Boolean(activeUserId);

  const [pageMode, setPageMode] = React.useState<PageMode>(initialMode);
  const [selectedPersona, setSelectedPersona] = React.useState<PersonaKey>("warga");
  const [activeTab, setActiveTab] = React.useState<TopTab>("isi");
  const [viewMode, setViewMode] = React.useState<ViewMode>("unified");

  React.useEffect(() => {
    setPageMode(initialMode);
  }, [initialMode]);

  const switchPageMode = React.useCallback(
    (nextMode: PageMode) => {
      setPageMode(nextMode);
      setActiveTab("isi");
      router.replace(nextMode === "baca" ? `/pasal/${slug}?mode=baca` : `/pasal/${slug}`, {
        scroll: false,
      });
    },
    [router, slug],
  );
  const [zoomIndex, setZoomIndex] = React.useState<number>(2); // 100%
  const [activeArticleId, setActiveArticleId] = React.useState<string>(initialArticleId);
  const [collapsedChapters, setCollapsedChapters] = React.useState<Record<string, boolean>>({});
  const [isSaved, setIsSaved] = React.useState(false);
  const [isWatched, setIsWatched] = React.useState(false);
  const [loginPrompt, setLoginPrompt] = React.useState<LoginPromptReason>(null);

  const loginBtnRef = React.useRef<HTMLButtonElement>(null);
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
    }
  }, [activeUserId, doc.catalogId, doc.docKey]);

  React.useEffect(() => {
    if (!loginPrompt) return;
    const raf = window.requestAnimationFrame(() => loginBtnRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLoginPrompt(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [loginPrompt]);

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
  };

  const handleConfirmLogin = () => {
    const returnUrl = `/pasal/${slug}`;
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
    router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
  };

  const handleSelectArticle = (articleId: string) => {
    setActiveArticleId(articleId);
    if (activeTab !== "isi") {
      setActiveTab("isi");
    }
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`hunk-${articleId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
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

  return (
    <div className={styles.shell}>
      <div className={styles.container}>
        {/* Breadcrumb — Previous visual style, pointing from Jelajah */}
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

        {/* Regulation Header */}
        <header className={styles.header}>
          <p className={styles.kicker}>{doc.kicker}</p>
          <h1 className={styles.title}>{doc.title}</h1>

          <div className={styles.metaBar}>
            <div className={styles.metaLeft}>
              <StatusPill status={doc.status} />

              <span className={styles.metaItem}>
                <FileText size={14} aria-hidden="true" />
                <span>{doc.headerMeta.numberYear}</span>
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
              {pageMode === "baca" ? (
                <button
                  type="button"
                  className={styles.actionBtnPrimary}
                  onClick={() => switchPageMode("perubahan")}
                >
                  <GitCompare size={14} aria-hidden="true" />
                  <span>Lihat Perubahan</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.actionBtn}
                  onClick={() => switchPageMode("baca")}
                >
                  <BookOpen size={14} aria-hidden="true" />
                  <span>Baca Isi Regulasi</span>
                </button>
              )}

              <button
                type="button"
                className={pageMode === "baca" ? styles.actionBtn : styles.actionBtnPrimary}
                aria-pressed={isLoggedIn ? isSaved : undefined}
                onClick={handleToggleSave}
              >
                <Bookmark
                  size={14}
                  aria-hidden="true"
                  fill={isLoggedIn && isSaved ? "currentColor" : "none"}
                />
                <span>{isLoggedIn && isSaved ? "Tersimpan" : "Simpan"}</span>
              </button>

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
            aria-selected={activeTab === "pdf"}
            className={`${styles.tabBtn} ${activeTab === "pdf" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("pdf")}
          >
            Dokumen Resmi PDF
          </button>
        </div>

        {/* Tab Panel: Isi Peraturan */}
        {activeTab === "isi" && (
          <div className={styles.workspaceGrid}>
            {/* Left Sidebar: Daftar Pasal / Working Tree */}
            <aside
              className={styles.treeCard}
              aria-label={pageMode === "baca" ? "Daftar pasal" : "Struktur pasal berubah"}
            >
              <div className={styles.treeHeader}>
                <div className={styles.treeHeaderTop}>
                  <span className={styles.cardHeading}>
                    {pageMode === "baca" ? "DAFTAR PASAL" : "WORKING TREE"}
                  </span>
                  {pageMode === "perubahan" && (
                    <span className={styles.treeDiffTotals}>
                      <span className={styles.statAdd}>+{doc.workingTree.addedTotal}</span>
                      <span className={styles.statDel}>-{doc.workingTree.removedTotal}</span>
                    </span>
                  )}
                </div>
                <p className={styles.treeSubtitle}>
                  {pageMode === "baca"
                    ? `${doc.shortCode} · ${doc.totalArticlesCount} Pasal`
                    : doc.workingTree.subtitle}
                </p>
              </div>

              <div className={styles.treeBody}>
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
                                        className={
                                          article.badge === "M"
                                            ? styles.badgeM
                                            : article.badge === "A"
                                              ? styles.badgeA
                                              : styles.badgeD
                                        }
                                      >
                                        {article.badge}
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
                    <strong className={styles.badgeM}>M</strong> Diubah
                  </span>
                  <span>
                    <strong className={styles.badgeA}>A</strong> Ditambah
                  </span>
                  <span>
                    <strong className={styles.badgeD}>D</strong> Dicabut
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
                        {doc.documentSheet.hunks.map((hunk, hunkIdx) => {
                          const isFocused = activeArticleId === hunk.articleId;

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
                                    <div key={lineIdx} className={`${styles.diffRow} ${rowClass}`}>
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
                          side="new"
                          activeArticleId={activeArticleId}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Right Sidebar: Persona Impact (Diff Mode) + Identity & Relations */}
            <aside className={styles.rightRail} aria-label="Identitas dan relasi peraturan">
              {pageMode === "perubahan" && (
                <section className={styles.sideCard} aria-label="Dampaknya Buat Saya">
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
              )}

              <div className={styles.sideCard}>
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

                <a
                  href={doc.identity.jdihUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.jdihBtn}
                >
                  <ExternalLink size={13} aria-hidden="true" />
                  <span>Lihat dokumen resmi JDIH</span>
                </a>
              </div>

              <div className={styles.sideCard}>
                <h3 className={styles.cardHeading}>RELASI PERATURAN</h3>
                <div className={styles.relationStack}>
                  {doc.relations.map((rel, idx) => (
                    <div key={idx} className={styles.relationItem}>
                      <span className={styles.relationKind}>{rel.kind}</span>
                      <strong className={styles.relationCode}>{rel.code}</strong>
                      <p className={styles.relationDesc}>{rel.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* Tab Panel: Ringkasan */}
        {activeTab === "ringkasan" && (
          <section className={styles.altPanel} aria-label="Ringkasan perubahan dan dampak">
            <div className={styles.summaryCard}>
              <span className={styles.cardHeading}>INTI PERUBAHAN</span>
              <p className={styles.summaryLead}>{doc.summary}</p>
            </div>

            <div className={styles.personaGrid}>
              {PERSONA_LABELS.map((persona) => (
                <div key={persona.key} className={styles.personaCard}>
                  <span className={styles.cardHeading}>
                    DAMPAKNYA BUAT {persona.label.toUpperCase()}
                  </span>
                  <p>{doc.perspectives[persona.key]}</p>
                </div>
              ))}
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

        {/* Tab Panel: Dokumen Resmi PDF */}
        {activeTab === "pdf" && (
          <section className={styles.altPanel} aria-label="Dokumen resmi PDF">
            <div className={styles.pdfInfoCard}>
              <FileText size={24} aria-hidden="true" />
              <div>
                <h2 className={styles.pdfInfoTitle}>{doc.documentSheet.fileName}</h2>
                <p className={styles.pdfInfoDesc}>
                  Sumber rujukan resmi: {doc.identity.sumberResmi} ({doc.identity.instansi}). Kamu
                  dapat membuka dokumen asli di portal JDIH atau membandingkan draf PDF milikmu
                  sendiri di ruang kerja perbandingan.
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
                  <Link href="/bandingkan" className={styles.actionBtn}>
                    <ArrowLeftRight size={14} aria-hidden="true" />
                    <span>Uji Draf PDF Sendiri</span>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Login Gate Modal (Masuk Sekarang & Nanti saja) */}
      {loginPrompt && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setLoginPrompt(null)}
          role="presentation"
        >
          <div
            className={styles.modalCard}
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-auth-dialog-title"
            aria-describedby="preview-auth-dialog-desc"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalTop}>
              <span className={styles.modalIconWrap} aria-hidden="true">
                {loginPrompt === "notify" ? <Bell size={18} /> : <Bookmark size={18} />}
              </span>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Tutup dialog"
                onClick={() => setLoginPrompt(null)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <h2 id="preview-auth-dialog-title" className={styles.modalTitle}>
              {loginPrompt === "notify"
                ? "Masuk untuk mengaktifkan notifikasi"
                : "Masuk untuk menyimpan peraturan"}
            </h2>

            <p id="preview-auth-dialog-desc" className={styles.modalDesc}>
              {loginPrompt === "notify" ? (
                <>
                  Kamu perlu masuk ke akun Juriscope terlebih dahulu untuk mengaktifkan
                  notifikasi perubahan tentang <strong>“{doc.title}”</strong>.
                </>
              ) : (
                <>
                  Kamu perlu masuk ke akun Juriscope terlebih dahulu untuk menyimpan{" "}
                  <strong>“{doc.title}”</strong> ke daftar simpananmu.
                </>
              )}
            </p>

            <div className={styles.modalActions}>
              <button
                ref={loginBtnRef}
                type="button"
                className={styles.modalPrimaryBtn}
                onClick={handleConfirmLogin}
              >
                <LogIn size={15} aria-hidden="true" />
                <span>Masuk Sekarang</span>
              </button>
              <button
                type="button"
                className={styles.modalCancelBtn}
                onClick={() => setLoginPrompt(null)}
              >
                Nanti saja
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
