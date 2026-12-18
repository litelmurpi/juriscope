"use client";

import { AlertTriangle, GitFork, Lock, MessageSquare, Unlock, User } from "lucide-react";
import { FactCardPngButton, RdpuPdfButton } from "@/components/export/download-buttons";
import type {
  OfficialArticleConnection,
  OfficialArticleRisk,
} from "@/lib/official-analysis";
import type { FlattenedOfficialArticle } from "./official-reader-utils";
import { ArticleDiscussionPanel } from "./article-discussion-panel";
import { ArticleImpactPanel, type ExplainResponse } from "./article-impact-panel";
import { CitationGraphPanel } from "./citation-graph-panel";
import styles from "./official-reader.module.css";

export type RightTab = "impact" | "references" | "discussion";

interface OfficialRightPanelProps {
  visibleArticle: FlattenedOfficialArticle | null;
  settledArticle: FlattenedOfficialArticle | null;
  lockedArticle: FlattenedOfficialArticle | null;
  isLocked: boolean;
  onToggleLock: () => void;
  rightTab: RightTab;
  onChangeTab: (tab: RightTab) => void;
  displayRisks: OfficialArticleRisk[];
  displayConnections: OfficialArticleConnection[];
  regulationPath: string;
  isLoggedIn: boolean;
  initialDraftId?: string;
  onJumpToArticleNumber: (articleNumber: string) => void;
  onJumpToAnchor: (anchorId: string) => void;
  impactCache?: Record<string, ExplainResponse>;
  onStoreImpactCache?: (key: string, payload: ExplainResponse) => void;
}

export function OfficialRightPanel({
  visibleArticle,
  settledArticle,
  lockedArticle,
  isLocked,
  onToggleLock,
  rightTab,
  onChangeTab,
  displayRisks,
  displayConnections,
  regulationPath,
  isLoggedIn,
  initialDraftId,
  onJumpToArticleNumber,
  onJumpToAnchor,
  impactCache,
  onStoreImpactCache,
}: OfficialRightPanelProps) {
  const normalizedPath = regulationPath.replace(/^\//, "").toLowerCase();

  // Instant display target for deterministic features (label, Perlu Diwaspadai, Rujukan)
  const instantTarget = isLocked ? lockedArticle : visibleArticle;
  // Settled target for AI & comments (debounced ~700ms when unlocked, pinned when locked)
  const asyncTarget = isLocked ? lockedArticle : settledArticle ?? visibleArticle;

  if (!instantTarget || !asyncTarget) {
    return (
      <div className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-4 text-[13px] text-[var(--ws-ink-muted)]">
        Gulir ke salah satu pasal untuk melihat dampaknya, catatan Perlu Diwaspadai, rujukan, dan diskusi warga.
      </div>
    );
  }

  const instantRef = `${normalizedPath}#${instantTarget.id.toLowerCase()}`;
  const asyncRef = `${normalizedPath}#${asyncTarget.id.toLowerCase()}`;
  const isWaitingToSettle = !isLocked && visibleArticle && settledArticle && visibleArticle.id !== settledArticle.id;

  return (
    <div className="space-y-4">
      {/* Live article indicator + Kunci pasal ini */}
      <div className={styles.rightHeader}>
        <div className={styles.rightStatusRow}>
          <div className={styles.kickerBadge}>
            <span aria-hidden="true" className={styles.kickerDot} />
            <span>
              {isLocked
                ? `Dikunci: Pasal ${instantTarget.number}`
                : `Sedang dibaca: Pasal ${instantTarget.number}`}
            </span>
          </div>

          <button
            type="button"
            aria-pressed={isLocked}
            onClick={onToggleLock}
            className={styles.lockBtn}
            title={
              isLocked
                ? "Buka kunci agar panel kanan mengikuti guliran"
                : "Kunci pasal ini agar panel tidak berpindah saat menggulir"
            }
          >
            {isLocked ? (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isLocked ? "Pasal dikunci" : "Kunci pasal ini"}</span>
          </button>
        </div>

        {isLocked && visibleArticle && visibleArticle.id !== instantTarget.id ? (
          <div className={styles.lockSyncBanner}>
            <span>Layar sedang di Pasal {visibleArticle.number}</span>
            <button
              type="button"
              onClick={() => onJumpToAnchor(instantTarget.id)}
              className={styles.lockSyncBtn}
            >
              Kembali ke Pasal {instantTarget.number}
            </button>
          </div>
        ) : null}
      </div>

      {/* Deterministic Perlu Diwaspadai (instant, non-AI) */}
      <section aria-label="Ringkasan Perlu Diwaspadai" className={styles.riskSummaryBox}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--ws-ink)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--cnl-accent)]" aria-hidden="true" />
            <h3>Perlu Diwaspadai · Pasal {instantTarget.number}</h3>
          </div>
          {displayRisks.length > 0 ? (
            <span className="rounded-full bg-[var(--diff-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--diff-warn-ink)] ws-tabular">
              {displayRisks.length} temuan
            </span>
          ) : null}
        </div>
        {displayRisks.length === 0 ? (
          <p className="text-[12.5px] leading-[1.45] text-[var(--ws-ink-muted)]">
            Tidak ada frasa multitafsir yang terdeteksi otomatis pada Pasal {instantTarget.number}.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {displayRisks.map((flag, idx) => (
              <li
                key={`${flag.code}-${idx}`}
                className="rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-2.5"
              >
                <span className="inline-flex rounded-full bg-[var(--diff-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--diff-warn-ink)]">
                  {flag.severity === "high" ? "Kritis" : flag.severity === "medium" ? "Sedang" : "Rendah"}
                </span>
                <p className="mt-1 text-[12.5px] leading-[1.45] text-[var(--ws-ink)]">
                  {flag.message}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Panel Tabs */}
      <div
        role="tablist"
        aria-label="Analisis dan partisipasi pasal"
        className="grid grid-cols-3 gap-1 rounded-[9px] bg-[var(--ws-surface-muted)] p-1"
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
              onClick={() => onChangeTab(tab.key)}
              className={`ws-interactive flex min-h-[38px] items-center justify-center gap-1.5 rounded-[7px] px-2 text-center text-[12px] font-semibold ${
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
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="ws-serif text-[21px] leading-[1.2] text-[var(--ws-ink)]">
              Dampaknya Buat Saya
            </h2>
            {isWaitingToSettle ? (
              <span className="text-[11px] text-[var(--ws-ink-muted)]">Menyelaraskan...</span>
            ) : null}
          </div>
          <ArticleImpactPanel
            articleRef={asyncRef}
            articleNumber={asyncTarget.number}
            sharedCache={impactCache}
            onStoreCache={onStoreImpactCache}
          />
        </div>
      ) : null}

      {rightTab === "references" ? (
        <div className="space-y-2">
          <h2 className="ws-serif text-[21px] leading-[1.2] text-[var(--ws-ink)]">
            Rujukan
          </h2>
          <CitationGraphPanel
            activeNumber={instantTarget.number}
            connections={displayConnections}
            onSelectArticle={onJumpToArticleNumber}
          />
        </div>
      ) : null}

      {rightTab === "discussion" ? (
        <ArticleDiscussionPanel
          articleRef={asyncRef}
          articleNumber={asyncTarget.number}
          regulationPath={regulationPath}
          isLoggedIn={isLoggedIn}
          initialDraftId={initialDraftId}
        />
      ) : null}

      {/* Citizen export actions (zero-login) */}
      <div className="space-y-2 border-t border-[var(--ws-border)] pt-3">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ws-ink-muted)]">
          Ekspor Pasal {instantTarget.number}
        </p>
        <div className="flex flex-wrap gap-2">
          <RdpuPdfButton targets={[instantRef]} />
          <FactCardPngButton articleRef={instantRef} />
        </div>
      </div>
    </div>
  );
}
