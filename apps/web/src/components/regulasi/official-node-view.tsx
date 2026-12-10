"use client";

import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Link2,
  Loader2,
  MessageSquare,
} from "lucide-react";
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import type { OfficialNode } from "@/lib/official-document/types";
import type { OfficialArticleRisk } from "@/lib/official-analysis";
import {
  extractArticleNumber,
  groupArticleLines,
  groupAttachmentLines,
  isStubRootNode,
  mergeWrappedOfficialLines,
  nodePlainText,
  type OfficialLineWithFurniture,
} from "./official-reader-utils";
import styles from "./official-reader.module.css";

interface OfficialNodeViewProps {
  node: OfficialNode;
  depth?: number;
  activeArticleId: string | null;
  risksByNodeId: Map<string, OfficialArticleRisk[]>;
  articleAnchorByNumber: Map<string, string>;
  startingChatArticleId: string | null;
  penutupOpen: boolean;
  showOriginalMarkers: boolean;
  onTogglePenutup: () => void;
  onJumpToAnchor: (anchorId: string) => void;
  onCopyLink: (nodeId: string, articleNumber: string) => void;
  onFocusRisks: (articleNumber: string, nodeId: string) => void;
  onAskJuris: (articleNumber: string, nodeId: string, text: string) => void;
  onLoadStub: (nodeId: string) => void;
  loadingNodeIds: Set<string>;
  failedNodeIds?: Set<string>;
}

const INLINE_PASAL_RE = /\bPasal\s+(\d{1,4}(?:\s*[A-Z])?)\b/g;

function renderLineWithInlineRefs(
  text: string,
  ownNumber: string | null,
  articleAnchorByNumber: Map<string, string>,
  onJumpToAnchor: (anchorId: string) => void,
): ReactNode {
  if (!articleAnchorByNumber.size) return text;
  const parts: ReactNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(INLINE_PASAL_RE)) {
    const idx = match.index ?? 0;
    const rawNum = match[1].replace(/\s+/g, "").toUpperCase();
    const targetId = articleAnchorByNumber.get(rawNum);
    if (!targetId || (ownNumber && rawNum === ownNumber.toUpperCase())) {
      continue;
    }

    if (idx > lastIndex) {
      parts.push(text.slice(lastIndex, idx));
    }
    parts.push(
      <a
        key={`${idx}-${rawNum}`}
        href={`#${targetId}`}
        onClick={(event) => {
          event.preventDefault();
          onJumpToAnchor(targetId);
        }}
        className={styles.inlineRefLink}
      >
        {match[0]}
      </a>,
    );
    lastIndex = idx + match[0].length;
  }

  if (lastIndex === 0) return text;
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

function PageBreakDivider({ page }: { page: number }) {
  return (
    <div className={styles.pageBreakMarker} aria-label={`Halaman ${page}`}>
      <span className={styles.pageBreakRule} aria-hidden="true" />
      <span className={styles.pageBreakLabel}>hlm. {page}</span>
      <span className={styles.pageBreakRule} aria-hidden="true" />
    </div>
  );
}

function OfficialLineRow({
  line,
  ownNumber,
  articleAnchorByNumber,
  onJumpToAnchor,
  className,
}: {
  line: OfficialLineWithFurniture;
  ownNumber: string | null;
  articleAnchorByNumber: Map<string, string>;
  onJumpToAnchor: (anchorId: string) => void;
  className?: string;
}) {
  if (line.furniture) {
    return (
      <p className={styles.furnitureLine} data-furniture={line.furniture}>
        {line.text}
      </p>
    );
  }
  const cappedIndent = Math.max(0, Math.min(line.indent, 3));
  const resolvedAlign = line.align === "justify" ? "left" : line.align;
  const style = {
    textAlign: resolvedAlign,
    "--line-indent": cappedIndent,
  } as CSSProperties;

  const classes = [
    styles.lineText,
    line.emphasis === "bold" ? styles.lineBold : "",
    line.emphasis === "italic" ? styles.lineItalic : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <p style={style} className={classes}>
      {renderLineWithInlineRefs(line.text, ownNumber, articleAnchorByNumber, onJumpToAnchor)}
    </p>
  );
}

function renderLinesWithPageBreaks(
  rawLines: OfficialLineWithFurniture[],
  options: {
    ownNumber: string | null;
    articleAnchorByNumber: Map<string, string>;
    onJumpToAnchor: (anchorId: string) => void;
    showOriginalMarkers: boolean;
    initialPage: number;
    preserveLineBreaks?: boolean;
    className?: string;
  },
) {
  const visible = options.showOriginalMarkers
    ? rawLines
    : rawLines.filter((line) => !line.furniture);
  const merged = mergeWrappedOfficialLines(visible, Boolean(options.preserveLineBreaks));
  let lastPage = options.initialPage;

  return merged.map((line, idx) => {
    const showPageBreak = !line.furniture && line.page > lastPage;
    if (!line.furniture && line.page > lastPage) {
      lastPage = line.page;
    }
    return (
      <Fragment key={idx}>
        {showPageBreak ? <PageBreakDivider page={line.page} /> : null}
        <OfficialLineRow
          line={line}
          ownNumber={options.ownNumber}
          articleAnchorByNumber={options.articleAnchorByNumber}
          onJumpToAnchor={options.onJumpToAnchor}
          className={options.className}
        />
      </Fragment>
    );
  });
}

function HeadingTag({
  level,
  className,
  title,
  children,
}: {
  level: 3 | 4 | 5;
  className?: string;
  title?: string;
  children: ReactNode;
}) {
  if (level === 3) return <h3 className={className} title={title}>{children}</h3>;
  if (level === 4) return <h4 className={className} title={title}>{children}</h4>;
  return <h5 className={className} title={title}>{children}</h5>;
}

export function OfficialNodeView({
  node,
  depth = 0,
  activeArticleId,
  risksByNodeId,
  articleAnchorByNumber,
  startingChatArticleId,
  penutupOpen,
  showOriginalMarkers,
  onTogglePenutup,
  onJumpToAnchor,
  onCopyLink,
  onFocusRisks,
  onAskJuris,
  onLoadStub,
  loadingNodeIds,
  failedNodeIds,
}: OfficialNodeViewProps) {
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const headingLevel: 3 | 4 | 5 = depth === 0 ? 3 : depth === 1 ? 4 : 5;
  const isStub = isStubRootNode(node);
  const isLoading = loadingNodeIds.has(node.id);
  const isFailed = Boolean(failedNodeIds?.has(node.id));

  const renderChildNodes = (children: OfficialNode[]) =>
    children.map((child) => (
      <OfficialNodeView
        key={child.id}
        node={child}
        depth={depth + 1}
        activeArticleId={activeArticleId}
        risksByNodeId={risksByNodeId}
        articleAnchorByNumber={articleAnchorByNumber}
        startingChatArticleId={startingChatArticleId}
        penutupOpen={penutupOpen}
        showOriginalMarkers={showOriginalMarkers}
        onTogglePenutup={onTogglePenutup}
        onJumpToAnchor={onJumpToAnchor}
        onCopyLink={onCopyLink}
        onFocusRisks={onFocusRisks}
        onAskJuris={onAskJuris}
        onLoadStub={onLoadStub}
        loadingNodeIds={loadingNodeIds}
        failedNodeIds={failedNodeIds}
      />
    ));

  if (isStub) {
    return (
      <section
        id={node.id}
        data-stub-root-id={node.id}
        className={`${styles.stubCard} ${styles.anchorTarget}`}
        aria-label={node.label ?? "Bagian peraturan"}
      >
        <div>
          <p className={styles.stubTitle}>
            {[node.label, node.heading].filter(Boolean).join(" — ") || "Bagian peraturan"}
          </p>
          <p className={styles.stubSub}>
            Halaman {node.pageStart}
            {node.pageEnd > node.pageStart ? `–${node.pageEnd}` : ""} ·{" "}
            {isFailed
              ? "Gagal memuat bagian ini. Periksa koneksi lalu coba lagi."
              : "Memuat otomatis saat digulir"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onLoadStub(node.id)}
          disabled={isLoading}
          className={styles.pillButton}
        >
          {isLoading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Memuat...</span>
            </>
          ) : (
            <span>{isFailed ? "Coba lagi" : "Muat bagian ini"}</span>
          )}
        </button>
      </section>
    );
  }

  if (node.kind === "title") {
    return (
      <header id={node.id} className={`${styles.titleBlock} ${styles.anchorTarget}`}>
        {renderLinesWithPageBreaks(node.lines, {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
          preserveLineBreaks: true,
          className: styles.titleLine,
        })}
      </header>
    );
  }

  if (node.kind === "approval") {
    return (
      <div id={node.id} className={`${styles.approvalBlock} ${styles.anchorTarget}`}>
        {renderLinesWithPageBreaks(node.lines, {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
          preserveLineBreaks: true,
        })}
      </div>
    );
  }

  if (node.kind === "closing") {
    return (
      <section id={node.id} className={`${styles.collapsibleBlock} ${styles.anchorTarget}`} aria-label="Penutup peraturan">
        <button
          type="button"
          aria-expanded={penutupOpen}
          onClick={onTogglePenutup}
          className={styles.collapsibleTrigger}
        >
          <span className="inline-flex items-center gap-2">
            {penutupOpen ? (
              <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>Penutup (Pengesahan & Pengundangan)</span>
          </span>
          <span className={styles.collapsibleSub}>
            Hlm. {node.pageStart}
          </span>
        </button>
        {penutupOpen ? (
          <div className={styles.collapsibleBody}>
            {renderLinesWithPageBreaks(node.lines as OfficialLineWithFurniture[], {
              ownNumber: null,
              articleAnchorByNumber,
              onJumpToAnchor,
              showOriginalMarkers,
              initialPage: node.pageStart,
            })}
          </div>
        ) : null}
      </section>
    );
  }

  if (node.kind === "chapter") {
    const bodyLines = node.lines.filter(
      (line) =>
        line.text.trim() !== (node.label ?? "").trim() &&
        line.text.trim() !== (node.heading ?? "").trim(),
    );
    return (
      <section
        id={node.id}
        data-reader-node={node.id}
        className={`${styles.chapterSection} ${styles.anchorTarget}`}
      >
        <div className={styles.chapterHeader}>
          {node.label ? <span className={styles.chapterLabel}>{node.label}</span> : null}
          {node.heading ? (
            <HeadingTag level={headingLevel} className={styles.chapterHeading}>
              {node.heading}
            </HeadingTag>
          ) : null}
        </div>
        {renderLinesWithPageBreaks(bodyLines as OfficialLineWithFurniture[], {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
        })}
        {renderChildNodes(node.children)}
      </section>
    );
  }

  if (node.kind === "part" || node.kind === "paragraph") {
    const bodyLines = node.lines.filter(
      (line) =>
        line.text.trim() !== (node.label ?? "").trim() &&
        line.text.trim() !== (node.heading ?? "").trim(),
    );
    return (
      <section
        id={node.id}
        data-reader-node={node.id}
        className={`${node.kind === "part" ? styles.partSection : styles.paragraphSection} ${styles.anchorTarget}`}
      >
        <div className={styles.partHeader}>
          <HeadingTag
            level={headingLevel}
            className={node.kind === "part" ? styles.partHeading : styles.paragraphHeading}
          >
            {[node.label, node.heading].filter(Boolean).join(" — ")}
          </HeadingTag>
        </div>
        {renderLinesWithPageBreaks(bodyLines as OfficialLineWithFurniture[], {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
        })}
        {renderChildNodes(node.children)}
      </section>
    );
  }

  if (node.kind === "amendment-item") {
    return (
      <section
        id={node.id}
        data-reader-node={node.id}
        className={`${styles.amendmentItem} ${styles.anchorTarget}`}
      >
        {node.label ? <span className={styles.amendmentKicker}>{node.label}</span> : null}
        {renderLinesWithPageBreaks(node.lines as OfficialLineWithFurniture[], {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
        })}
        {renderChildNodes(node.children)}
      </section>
    );
  }

  if (node.kind === "article") {
    const articleNumber = extractArticleNumber(node.label, node.id);
    const plainText = nodePlainText(node, true);
    const bodyLines =
      node.lines.length > 0 && node.label && node.lines[0].text.trim() === node.label.trim()
        ? node.lines.slice(1)
        : node.lines;
    const ayatGroups = groupArticleLines(bodyLines as OfficialLineWithFurniture[], showOriginalMarkers);
    const risks = risksByNodeId.get(node.id) ?? [];
    const isActive = activeArticleId === node.id;
    const isStartingChat = startingChatArticleId === node.id;
    let lastArticlePage = node.pageStart;

    const isNormalizedLabel =
      (node as OfficialNode & { labelSource?: "normalized" }).labelSource === "normalized";
    const rawHeadingAlign = node.lines[0]?.align;
    const headingAlign =
      rawHeadingAlign === "left" || rawHeadingAlign === "right" ? rawHeadingAlign : "center";
    const titleRowStyle = {
      "--article-text-align": headingAlign,
      "--article-align-items":
        headingAlign === "center"
          ? "center"
          : headingAlign === "right"
            ? "flex-end"
            : "flex-start",
    } as CSSProperties;

    return (
      <article
        id={node.id}
        data-article-id={node.id}
        data-article-number={articleNumber}
        data-pdf-page={node.pageStart}
        className={`${styles.articleBlock} ${styles.anchorTarget} ${styles.lazyBlock} ${
          isActive ? styles.articleBlockActive : ""
        }`}
      >
        <header className={styles.articleHeader}>
          <div className={styles.articleTitleRow} style={titleRowStyle}>
            <HeadingTag
              level={headingLevel}
              className={styles.articleTitle}
              title={isNormalizedLabel ? "Nomor dibaca ulang dari naskah sumber" : undefined}
            >
              {node.label ?? `Pasal ${articleNumber}`}
            </HeadingTag>
            <div className={styles.articleMetaRow}>
              <span className={styles.articlePageTag}>Hlm. {node.pageStart}</span>
              {risks.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onFocusRisks(articleNumber, node.id)}
                  className={styles.articleWarnBtn}
                  title="Lihat detail Perlu Diwaspadai di panel kanan"
                >
                  <AlertTriangle className="h-3 w-3 text-[#d9480f]" aria-hidden="true" />
                  <span>{risks.length} Perlu Diwaspadai</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className={styles.articleControls}>
            <button
              type="button"
              onClick={() => {
                onCopyLink(node.id, articleNumber);
                setCopiedLink(true);
                window.setTimeout(() => setCopiedLink(false), 1800);
              }}
              aria-label={`Salin tautan ${node.label ?? `Pasal ${articleNumber}`}`}
              title={`Salin tautan ${node.label ?? `Pasal ${articleNumber}`}`}
              className={`${styles.articleCtrlBtn} ${styles.articleCtrlIconBtn}`}
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-[var(--cnl-ink)]" aria-hidden="true" />
              ) : (
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="lg:sr-only">{copiedLink ? "Disalin" : "Tautan"}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                const copyPayload = `${node.label ?? `Pasal ${articleNumber}`}\n${plainText}`;
                try {
                  await navigator.clipboard.writeText(copyPayload);
                  setCopiedText(true);
                  window.setTimeout(() => setCopiedText(false), 1800);
                } catch {
                  // Clipboard blocked in restricted contexts; fail quietly.
                }
              }}
              aria-label={`Salin teks ${node.label ?? `Pasal ${articleNumber}`}`}
              title={`Salin teks ${node.label ?? `Pasal ${articleNumber}`}`}
              className={`${styles.articleCtrlBtn} ${styles.articleCtrlIconBtn}`}
            >
              {copiedText ? (
                <Check className="h-3.5 w-3.5 text-[var(--cnl-ink)]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="lg:sr-only">{copiedText ? "Tersalin" : "Salin"}</span>
            </button>

            <button
              type="button"
              disabled={isStartingChat}
              onClick={() => onAskJuris(articleNumber, node.id, plainText)}
              className={`${styles.articleCtrlBtn} ${styles.articleJurisBtn}`}
            >
              {isStartingChat ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isStartingChat ? "Membuka..." : "Tanya Juris"}</span>
            </button>
          </div>
        </header>

        {ayatGroups.length > 0 ? (
          <div className={styles.articleBody}>
            {ayatGroups.map((group, gIdx) => (
              <Fragment key={gIdx}>
                {gIdx > 0 && group.isAyatStart ? (
                  <hr aria-hidden="true" className={styles.ayatDivider} />
                ) : null}
                <div className={styles.ayatGroup}>
                  {group.lines.map((line, lIdx) => {
                    const showPageBreak = !line.furniture && line.page > lastArticlePage;
                    if (!line.furniture && line.page > lastArticlePage) {
                      lastArticlePage = line.page;
                    }
                    return (
                      <Fragment key={lIdx}>
                        {showPageBreak ? <PageBreakDivider page={line.page} /> : null}
                        <OfficialLineRow
                          line={line}
                          ownNumber={articleNumber}
                          articleAnchorByNumber={articleAnchorByNumber}
                          onJumpToAnchor={onJumpToAnchor}
                        />
                      </Fragment>
                    );
                  })}
                </div>
              </Fragment>
            ))}
          </div>
        ) : null}

        {renderChildNodes(node.children)}
      </article>
    );
  }

  if (node.kind === "elucidation") {
    return (
      <section
        id={node.id}
        data-reader-node={node.id}
        className={`${styles.elucidationSection} ${styles.anchorTarget}`}
      >
        <div className={styles.chapterHeader}>
          <span className={styles.chapterLabel}>Penjelasan Resmi</span>
          <HeadingTag level={headingLevel} className={styles.chapterHeading}>
            {node.label ?? "PENJELASAN"}
          </HeadingTag>
        </div>
        {renderLinesWithPageBreaks(
          node.lines.filter((l) => l.text.trim() !== (node.label ?? "").trim()) as OfficialLineWithFurniture[],
          {
            ownNumber: null,
            articleAnchorByNumber,
            onJumpToAnchor,
            showOriginalMarkers,
            initialPage: node.pageStart,
          },
        )}
        {renderChildNodes(node.children)}
      </section>
    );
  }

  if (node.kind === "elucidation-general" || node.kind === "elucidation-article") {
    const bodyLines =
      node.lines.length > 0 && node.label && node.lines[0].text.trim() === node.label.trim()
        ? node.lines.slice(1)
        : node.lines;
    return (
      <section
        id={node.id}
        data-reader-node={node.id}
        className={`${styles.elucidationArticle} ${styles.anchorTarget}`}
      >
        {node.label ? (
          <HeadingTag level={headingLevel} className="text-[14.5px] font-bold text-[var(--ws-ink)]">
            {node.label}
          </HeadingTag>
        ) : null}
        {renderLinesWithPageBreaks(bodyLines as OfficialLineWithFurniture[], {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
        })}
      </section>
    );
  }

  if (node.kind === "attachment") {
    const filteredLines = node.lines.filter(
      (l) =>
        Boolean(l.cells?.length) ||
        (l.text.trim() !== (node.label ?? "").trim() &&
          l.text.trim() !== (node.heading ?? "").trim()),
    );
    const blocks = groupAttachmentLines(filteredLines as OfficialLineWithFurniture[]);
    return (
      <section
        id={node.id}
        data-reader-node={node.id}
        className={`${styles.attachmentSection} ${styles.anchorTarget}`}
      >
        <div className={styles.chapterHeader}>
          <span className={styles.chapterLabel}>Lampiran</span>
          <HeadingTag level={headingLevel} className={styles.chapterHeading}>
            {[node.label, node.heading].filter(Boolean).join(" — ") || "LAMPIRAN"}
          </HeadingTag>
        </div>

        {blocks.map((block, bIdx) =>
          block.type === "lines" ? (
            <div key={bIdx} className={styles.articleBody}>
              {renderLinesWithPageBreaks(block.lines, {
                ownNumber: null,
                articleAnchorByNumber,
                onJumpToAnchor,
                showOriginalMarkers,
                initialPage: node.pageStart,
              })}
            </div>
          ) : (
            <div key={bIdx} className={styles.tableScroll}>
              <table
                className={styles.attachmentTable}
                aria-label={`${node.label ?? "Lampiran"} tabel halaman ${block.page}`}
              >
                {block.rows.length > 0 ? (
                  <thead>
                    <tr>
                      {block.rows[0].map((cell, cIdx) => (
                        <th key={cIdx} scope="col">
                          {cell}
                        </th>
                      ))}
                    </tr>
                  </thead>
                ) : null}
                <tbody>
                  {block.rows.slice(1).map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ),
        )}
        {renderChildNodes(node.children)}
      </section>
    );
  }

  // Fallback for "considering", "observing", "text", etc.
  return (
    <section id={node.id} data-reader-node={node.id} className={`${styles.articleBody} ${styles.anchorTarget}`}>
      {renderLinesWithPageBreaks(node.lines as OfficialLineWithFurniture[], {
        ownNumber: null,
        articleAnchorByNumber,
        onJumpToAnchor,
        showOriginalMarkers,
        initialPage: node.pageStart,
      })}
      {renderChildNodes(node.children)}
    </section>
  );
}
