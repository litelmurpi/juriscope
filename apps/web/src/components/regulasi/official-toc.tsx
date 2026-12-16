"use client";

import { AlertTriangle, List, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { OfficialNodeKind, OfficialOutlineItem } from "@/lib/official-document/types";
import type { OfficialArticleRisk } from "@/lib/official-analysis";
import {
  buildOutlineTree,
  extractArticleNumber,
  type OutlineTreeItem,
} from "./official-reader-utils";
import styles from "./official-reader.module.css";

const CHAPTER_PASAL_PREVIEW_LIMIT = 10;

const KIND_FALLBACK_LABELS: Partial<Record<OfficialNodeKind, string>> = {
  title: "Judul",
  considering: "Menimbang",
  observing: "Mengingat",
  approval: "Memutuskan",
  closing: "Penutup",
  elucidation: "Penjelasan",
  "elucidation-general": "Umum",
  attachment: "Lampiran",
};

interface OfficialTocProps {
  outline: OfficialOutlineItem[];
  activeOutlineId: string | null;
  risksByNodeId: Map<string, OfficialArticleRisk[]>;
  outlineFilter: "all" | "risk";
  onChangeFilter: (next: "all" | "risk") => void;
  query: string;
  onChangeQuery: (next: string) => void;
  onSelectAnchor: (id: string) => void;
  anyRisks: boolean;
  inputId: string;
  autoScroll?: boolean;
  showHeader?: boolean;
}

function collectNodeRisks(
  node: OutlineTreeItem,
  risksByNodeId: Map<string, OfficialArticleRisk[]>,
): number {
  let total = risksByNodeId.get(node.item.id)?.length ?? 0;
  for (const child of node.children) {
    total += collectNodeRisks(child, risksByNodeId);
  }
  return total;
}

function matchesFilter(
  node: OutlineTreeItem,
  q: string,
  onlyRisk: boolean,
  risksByNodeId: Map<string, OfficialArticleRisk[]>,
): boolean {
  const selfText = [node.item.label, node.item.heading].filter(Boolean).join(" ").toLowerCase();
  const selfRisk = (risksByNodeId.get(node.item.id)?.length ?? 0) > 0;
  const selfMatch = (!q || selfText.includes(q)) && (!onlyRisk || selfRisk);
  if (selfMatch) return true;
  return node.children.some((child) => matchesFilter(child, q, onlyRisk, risksByNodeId));
}

function containsOutlineId(node: OutlineTreeItem, targetId: string | null): boolean {
  if (!targetId) return false;
  if (node.item.id === targetId) return true;
  return node.children.some((child) => containsOutlineId(child, targetId));
}

function countTreePasals(nodes: OutlineTreeItem[]): number {
  let count = 0;
  for (const n of nodes) {
    if (n.item.kind === "article") count += 1;
    count += countTreePasals(n.children);
  }
  return count;
}

export function OfficialToc({
  outline,
  activeOutlineId,
  risksByNodeId,
  outlineFilter,
  onChangeFilter,
  query,
  onChangeQuery,
  onSelectAnchor,
  anyRisks,
  inputId,
  autoScroll = true,
  showHeader = true,
}: OfficialTocProps) {
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const navRef = useRef<HTMLElement | null>(null);

  const tree = useMemo(() => {
    const rawTree = buildOutlineTree(outline);
    // Group consecutive considering/observing into a single "Pembukaan" TOC entry,
    // and ensure every non-labeled kind gets a human-readable Indonesian label.
    const grouped: OutlineTreeItem[] = [];
    let addedPembukaan = false;
    for (const node of rawTree) {
      if (node.item.kind === "considering" || node.item.kind === "observing") {
        if (!addedPembukaan) {
          addedPembukaan = true;
          grouped.push({
            item: {
              id: "pembukaan",
              kind: "considering",
              label: "Pembukaan",
              heading: "Menimbang & Mengingat",
              depth: 0,
              pageStart: node.item.pageStart,
            },
            children: [],
            articleCount: 0,
          });
        }
        continue;
      }
      grouped.push(node);
    }
    return grouped;
  }, [outline]);

  const normalizedQuery = query.trim().toLowerCase();
  const isFiltering = normalizedQuery.length > 0 || outlineFilter === "risk";

  const filteredTree = useMemo(() => {
    if (!isFiltering) return tree;
    return tree.filter((node) =>
      matchesFilter(node, normalizedQuery, outlineFilter === "risk", risksByNodeId),
    );
  }, [isFiltering, normalizedQuery, outlineFilter, risksByNodeId, tree]);

  // Auto-scroll active TOC link into view within the sticky TOC scroll container
  useEffect(() => {
    if (!autoScroll || !activeOutlineId || !navRef.current) return;
    const nav = navRef.current;
    const scrollBox = nav.closest<HTMLElement>("[data-toc-scroll]") ?? nav;
    const activeEl = nav.querySelector<HTMLElement>(
      `[data-toc-id="${CSS.escape(activeOutlineId)}"]`,
    );
    if (!activeEl) return;

    const cRect = scrollBox.getBoundingClientRect();
    const eRect = activeEl.getBoundingClientRect();
    if (eRect.top < cRect.top + 8 || eRect.bottom > cRect.bottom - 8) {
      if (cRect.top >= 0 && cRect.bottom <= window.innerHeight) {
        activeEl.scrollIntoView({ block: "nearest", inline: "nearest" });
      } else {
        const delta = eRect.top - cRect.top - scrollBox.clientHeight / 2 + eRect.height / 2;
        scrollBox.scrollTop += delta;
      }
    }
  }, [activeOutlineId, autoScroll]);

  function toggleChapter(id: string) {
    setExpandedChapters((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function renderNode(
    node: OutlineTreeItem,
    chapterQuota?: { remaining: number; hiddenCount: number; chapterId: string },
  ) {
    if (
      isFiltering &&
      !matchesFilter(node, normalizedQuery, outlineFilter === "risk", risksByNodeId)
    ) {
      return null;
    }

    const isArticle = node.item.kind === "article";
    const isChapter = node.item.kind === "chapter";
    const isActive = activeOutlineId === node.item.id;
    const isAncestor = !isActive && containsOutlineId(node, activeOutlineId);
    const riskCount = isArticle
      ? risksByNodeId.get(node.item.id)?.length ?? 0
      : 0;

    const displayLabel =
      node.item.label ??
      KIND_FALLBACK_LABELS[node.item.kind] ??
      node.item.id;

    const linkClass = [
      styles.tocLink,
      isChapter ? styles.tocLinkChapter : "",
      isActive ? styles.tocLinkActive : isAncestor ? styles.tocLinkAncestor : "",
    ]
      .filter(Boolean)
      .join(" ");

    // Handle per-BAB truncation after 10 pasals unless filtering or expanded
    const isExpanded = Boolean(expandedChapters[node.item.id]);
    const totalPasalsInBranch = isChapter ? countTreePasals(node.children) : 0;
    const shouldTruncateChapter =
      isChapter && !isFiltering && !isExpanded && totalPasalsInBranch > CHAPTER_PASAL_PREVIEW_LIMIT;

    let renderedChildren: React.ReactNode = null;
    if (node.children.length > 0) {
      if (shouldTruncateChapter) {
        // Walk children sequentially and stop after 10 pasals
        const quota = {
          remaining: CHAPTER_PASAL_PREVIEW_LIMIT,
          hiddenCount: totalPasalsInBranch - CHAPTER_PASAL_PREVIEW_LIMIT,
          chapterId: node.item.id,
        };
        const visibleNodes: React.ReactNode[] = [];
        for (const child of node.children) {
          if (quota.remaining <= 0) break;
          if (child.item.kind === "article") {
            quota.remaining -= 1;
          }
          visibleNodes.push(renderNode(child, quota));
        }
        renderedChildren = (
          <ul className={styles.tocChildren}>
            {visibleNodes}
            <li>
              <button
                type="button"
                aria-expanded={false}
                onClick={() => toggleChapter(node.item.id)}
                className={styles.tocMoreBtn}
              >
                +{quota.hiddenCount} pasal lainnya
              </button>
            </li>
          </ul>
        );
      } else {
        const visibleNodes: React.ReactNode[] = [];
        for (const child of node.children) {
          if (chapterQuota && chapterQuota.remaining <= 0) break;
          if (chapterQuota && child.item.kind === "article") {
            chapterQuota.remaining -= 1;
          }
          visibleNodes.push(renderNode(child, chapterQuota));
        }
        renderedChildren = (
          <ul className={styles.tocChildren}>
            {visibleNodes}
            {isChapter && !isFiltering && isExpanded && totalPasalsInBranch > CHAPTER_PASAL_PREVIEW_LIMIT ? (
              <li>
                <button
                  type="button"
                  aria-expanded={true}
                  onClick={() => toggleChapter(node.item.id)}
                  className={styles.tocMoreBtn}
                >
                  Sembunyikan
                </button>
              </li>
            ) : null}
          </ul>
        );
      }
    }

    return (
      <li key={node.item.id} className={styles.tocNodeGroup}>
        <a
          href={`#${node.item.id}`}
          data-toc-id={node.item.id}
          aria-current={isActive ? "location" : undefined}
          onClick={(event) => {
            event.preventDefault();
            onSelectAnchor(node.item.id);
          }}
          className={linkClass}
        >
          <span className={styles.tocLinkText}>
            <span>{displayLabel}</span>
            {node.item.heading ? (
              <span className={styles.tocSubHeading}>{node.item.heading}</span>
            ) : null}
          </span>
          {isArticle && riskCount > 0 ? (
            <span
              className={styles.tocRiskBadge}
              title={`Pasal ${extractArticleNumber(node.item.label, node.item.id)} memiliki ${riskCount} catatan Perlu Diwaspadai`}
            >
              {riskCount}
            </span>
          ) : null}
        </a>
        {renderedChildren}
      </li>
    );
  }

  return (
    <div className={styles.tocPanel}>
      {showHeader ? (
        <div className={styles.tocHeader}>
          <List className="h-4 w-4 shrink-0 text-[var(--cnl-mute)]" aria-hidden="true" />
          <h2 className={styles.tocTitle}>Daftar Isi</h2>
        </div>
      ) : null}

      <div className={styles.tocSearchWrap}>
        <Search className="h-3.5 w-3.5 shrink-0 text-[var(--cnl-mute)]" aria-hidden="true" />
        <label htmlFor={inputId} className="sr-only">
          Cari pasal atau bab
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(event) => onChangeQuery(event.target.value)}
          placeholder="Cari pasal atau bab..."
          className={styles.tocSearchInput}
        />
        {query ? (
          <button
            type="button"
            aria-label="Hapus pencarian daftar isi"
            onClick={() => onChangeQuery("")}
            className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--cnl-mute)] hover:bg-[var(--cnl-soft)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {anyRisks ? (
        <div className={styles.tocFilterRow}>
          <button
            type="button"
            aria-pressed={outlineFilter === "risk"}
            onClick={() => onChangeFilter(outlineFilter === "risk" ? "all" : "risk")}
            className={styles.tocFilterChip}
          >
            <AlertTriangle
              className={`h-3 w-3 shrink-0 ${
                outlineFilter === "risk" ? "text-current" : "text-[var(--cnl-accent)]"
              }`}
              aria-hidden="true"
            />
            <span>Perlu Diwaspadai</span>
          </button>
        </div>
      ) : null}

      <nav ref={navRef} aria-label="Daftar Isi peraturan">
        {filteredTree.length === 0 ? (
          <p className="py-4 text-[13px] text-[var(--ws-ink-muted)]">
            Tidak ada pasal atau bab yang cocok.
          </p>
        ) : (
          <ul className={styles.tocList}>{filteredTree.map((item) => renderNode(item))}</ul>
        )}
      </nav>
    </div>
  );
}
