"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Bell,
  BellRing,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  GitCompare,
  Link2,
  List,
  Loader2,
  MessageSquare,
  Minus,
  Pencil,
  Plus,
  RotateCw,
  Search,
  User,
  X,
} from "lucide-react";
import type { z } from "zod";
import { FactCardPngButton, RdpuPdfButton } from "@/components/export/download-buttons";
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
const CitationGraphPanel = dynamic(
  () =>
    import("@/components/regulasi/citation-graph-panel").then(
      (mod) => mod.CitationGraphPanel,
    ),
  {
    ssr: false,
    loading: () => <p className={styles.personaBody}>Memuat peta keterkaitan...</p>,
  },
);
import {
  buildOutlineTree,
  collectStubNodeIds,
  deriveTitleFromDocument,
  extractArticleNumber,
  extractArticlesFromNodes,
  findInlinePasalRefs,
  groupArticleLines,
  groupAttachmentLines,
  hasInternalPasalMention,
  isStubRootNode,
  mergeFetchedNodes,
  mergeWrappedOfficialLines,
  nodePlainText,
  pairSplitDiffLines,
  resolveAnchorTarget,
  type FlattenedOfficialArticle,
  type OfficialLineWithFurniture,
  type OutlineTreeItem,
} from "@/components/regulasi/official-reader-utils";
import {
  clearPendingIntent,
  readPendingIntent,
  savePendingIntent,
} from "@/components/workspace/pending-intent";
import { useSession } from "@/lib/auth-client";
import { LoginPromptModal } from "@/components/auth/login-prompt-modal";
import {
  createOfficialConnectionsIndex,
  getOfficialArticleConnections,
  getOfficialArticleRisks,
  type OfficialArticleRisk,
} from "@/lib/official-analysis";
import type {
  OfficialDiffApiResponse,
  OfficialDiffUnitPayload,
  OfficialDiffVersionCandidate,
} from "@/lib/official-document/diff-types";
import { FAILED_REASON_COPY, type FailedReason, type InitialReaderResult } from "@/lib/official-document/initial-document";
import type {
  OfficialDocument,
  OfficialDocumentResult,
  OfficialNode,
  OfficialOutlineItem,
} from "@/lib/official-document/types";
import type { RegulationKindCode } from "@/lib/regulation-catalog";
import { articleRefPattern } from "@/lib/workspace/article-reference";
import type {
  aiExplainResponseSchema,
  ChatSession,
  personaSchema,
} from "@/lib/workspace/contract";
import {
  buildDiffExplainRequestBody,
  createClientDiffCache,
  orderPairChronologically,
  resolveClientDiffCacheHit,
  shouldApplyDiffScrollspy,
  storeClientDiffCacheEntry,
} from "./official-diff-helpers";
import {
  AutoRecheck,
  DocumentStatusBox,
  EXTRACTION_CEILING_S,
} from "./extraction-status";
import styles from "./pasal.module.css";

const NOTIFICATIONS_KEY_PREFIX = "juriscope:notifications:";
const ZOOM_STEPS = [75, 90, 100, 110, 125, 150] as const;
const CHAPTER_PREVIEW_LIMIT = 12;
const LOAD_ALL_BATCH_SIZE = 4;

const VALID_KINDS = new Set<RegulationKindCode>([
  "uu",
  "pp",
  "perpres",
  "perppu",
  "permen",
  "perda",
]);

type TopTab = "ringkasan" | "isi" | "riwayat" | "terkait" | "diskusi" | "pdf";
type PageMode = "baca" | "perubahan";
type DiffViewMode = "unified" | "split" | "original";
type PersonaKey = z.infer<typeof personaSchema>;
type ExplainResponse = z.infer<typeof aiExplainResponseSchema>;
type LoginPromptReason = "save" | "notify" | "compare" | null;
type AuthPromptReason = LoginPromptReason | "juris";

function getLoginPromptContent(
  reason: Exclude<AuthPromptReason, null>,
  title: string,
): { icon: React.ReactNode; title: string; description: React.ReactNode } {
  switch (reason) {
    case "notify":
      return {
        icon: <Bell size={18} />,
        title: "Masuk untuk mengaktifkan notifikasi",
        description: (
          <>
            Kamu perlu masuk ke akun Juriscope terlebih dahulu untuk mengaktifkan
            notifikasi perubahan tentang <strong>“{title}”</strong>.
          </>
        ),
      };
    case "compare":
      return {
        icon: <ArrowLeftRight size={18} />,
        title: "Masuk untuk mengunggah & membandingkan draf PDF",
        description: (
          <>
            Kamu perlu masuk ke akun Juriscope terlebih dahulu untuk mengunggah dan
            membandingkan draf PDF di ruang kerja.
          </>
        ),
      };
    case "save":
      return {
        icon: <Bookmark size={18} />,
        title: "Masuk untuk menyimpan peraturan",
        description: (
          <>
            Kamu perlu masuk ke akun Juriscope terlebih dahulu untuk menyimpan{" "}
            <strong>“{title}”</strong> ke koleksi pribadimu.
          </>
        ),
      };
    case "juris":
      return {
        icon: <MessageSquare size={18} />,
        title: "Masuk untuk bertanya ke Tanya Juris",
        description: (
          <>
            Masuk terlebih dahulu agar kamu bisa mendiskusikan pasal ini bersama
            Tanya Juris.
          </>
        ),
      };
  }
}
type OfficialStatusCode = "diubah" | "dicabut" | "berlaku" | "uncertain";

interface CompareSearchCandidate {
  id: string;
  title: string;
  kicker?: string;
  year: number | null;
  status?: string;
}

export interface InitialDiffHydration {
  requestKey: string;
  data: OfficialDiffApiResponse;
}

// Failures that can clear on their own: the page re-checks instead of leaving a dead end.
const RECHECK_SECONDS: Partial<Record<FailedReason, number>> = {
  "rate-limited": 15,
  timeout: 30,
  "source-unreachable": 45,
};

interface ActiveArticleStore {
  get: () => string | null;
  set: (next: string | null) => void;
  subscribe: (listener: () => void) => () => void;
}

function createActiveArticleStore(initial: string | null): ActiveArticleStore {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (next) => {
      if (current === next) return;
      current = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function normalizeArticleNumKey(raw: string): string {
  return raw.replace(/^Pasal\s+/i, "").replace(/\s+/g, "").toUpperCase();
}

function resolveInitialTab(initialTab?: string): TopTab {
  if (initialTab === "diskusi") return "diskusi";
  if (initialTab === "rujukan") return "terkait";
  if (initialTab === "dampak") return "isi";
  return "isi";
}

function formatOfficialStatus(
  status?: string | null,
  statusUncertain?: boolean,
): { code: OfficialStatusCode; label: string } {
  if (!statusUncertain) {
    const normalized = status?.trim().toLowerCase();
    if (normalized === "diubah") return { code: "diubah", label: "Diubah" };
    if (normalized === "dicabut") return { code: "dicabut", label: "Dicabut" };
    if (normalized === "berlaku") return { code: "berlaku", label: "Berlaku" };
  }
  return { code: "uncertain", label: "Belum dipastikan" };
}

export interface OfficialWorkMetadata {
  title: string;
  type: string;
  type_name?: string | null;
  number?: string | null;
  year?: number | null;
  status?: string | null;
  status_uncertain?: boolean;
  issuing_body?: { name: string } | null;
  source_url?: string | null;
}

const PERSONA_LABELS: { key: PersonaKey; label: string }[] = [
  { key: "warga", label: "Warga Umum" },
  { key: "umkm", label: "Pelaku UMKM" },
  { key: "pekerja", label: "Pekerja Digital" },
  { key: "mahasiswa", label: "Mahasiswa & Peneliti" },
];

const KIND_DISPLAY_NAMES: Record<RegulationKindCode, string> = {
  uu: "Undang-Undang",
  pp: "Peraturan Pemerintah",
  perpres: "Peraturan Presiden",
  perppu: "Perppu",
  permen: "Peraturan Menteri",
  perda: "Peraturan Daerah",
};

function readStoredNotifications(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${NOTIFICATIONS_KEY_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((entry) => typeof entry === "string")) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function writeStoredNotifications(userId: string, ids: string[]): void {
  try {
    window.localStorage.setItem(`${NOTIFICATIONS_KEY_PREFIX}${userId}`, JSON.stringify(ids));
  } catch {
    // Ignore storage write errors
  }
}

export type ActionToastState = { id: number; message: string } | null;

/** Short-lived feedback for header/article actions (save, copy, download). */
export function useActionToast() {
  const [toast, setToast] = React.useState<ActionToastState>(null);
  const timerRef = React.useRef<number | null>(null);
  const showToast = React.useCallback((message: string) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, message }));
    timerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);
  React.useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );
  return { toast, showToast };
}

export function ActionToast({ toast }: { toast: ActionToastState }) {
  // Live region stays mounted so screen readers announce every new message.
  return (
    <div className={styles.actionToastRegion} role="status" aria-live="polite" aria-atomic="true">
      {toast ? (
        <div key={toast.id} className={styles.actionToast}>
          <Check size={14} aria-hidden="true" />
          <span>{toast.message}</span>
        </div>
      ) : null}
    </div>
  );
}

/** Announce downloads started from export buttons we don't own (capture phase). */
function downloadClickToast(showToast: (message: string) => void) {
  return (event: React.MouseEvent<HTMLElement>) => {
    const button = (event.target as HTMLElement).closest("button");
    if (button && !button.disabled) showToast("Menyiapkan unduhan…");
  };
}

function StatusPill({
  status,
  statusUncertain,
}: {
  status?: string | null;
  statusUncertain?: boolean;
}) {
  const resolved = formatOfficialStatus(status, statusUncertain);
  const tone =
    resolved.code === "uncertain"
      ? styles.statusBaru
      : resolved.code === "diubah"
        ? styles.statusDiubah
        : resolved.code === "dicabut"
          ? styles.statusRancangan
          : styles.statusBerlaku;
  return <span className={`${styles.statusBadge} ${tone}`}>{resolved.label}</span>;
}

function parseFrbrMeta(frbrPath: string) {
  const parts = frbrPath.split("/");
  const rawType = (parts[3] ?? "").toLowerCase();
  const year = parts[4] && /^\d{4}$/.test(parts[4]) ? parts[4] : null;
  const num = parts[5] ?? null;
  return { rawType, year, num };
}

function buildShortCode(frbrPath: string, work: OfficialWorkMetadata | null): string {
  const fallback = parseFrbrMeta(frbrPath);
  const typeCode = (work?.type ?? fallback.rawType ?? "REG").toUpperCase();
  const number = work?.number ?? fallback.num;
  const year = work?.year ? String(work.year) : fallback.year;
  if (number && year) return `${typeCode} No. ${number}/${year}`;
  if (number) return `${typeCode} No. ${number}`;
  return typeCode;
}

function collectAmendmentArticleIds(nodes: OfficialNode[]): Set<string> {
  const ids = new Set<string>();
  function walk(node: OfficialNode, insideAmendment: boolean) {
    const nextAmendment = insideAmendment || node.kind === "amendment-item";
    if (node.kind === "article" && nextAmendment) {
      ids.add(node.id);
    }
    for (const child of node.children) {
      walk(child, nextAmendment);
    }
  }
  for (const root of nodes) walk(root, false);
  return ids;
}

function findNodeById(nodes: OfficialNode[], targetId: string): OfficialNode | null {
  for (const node of nodes) {
    if (node.id === targetId) return node;
    if (node.children.length > 0) {
      const found = findNodeById(node.children, targetId);
      if (found) return found;
    }
  }
  return null;
}

function renderInlinePasalRefs(
  text: string,
  ownNumber: string | null,
  articleAnchorByNumber: Map<string, string>,
  onJumpToAnchor: (id: string) => void,
): React.ReactNode {
  const segments = findInlinePasalRefs(text, ownNumber, articleAnchorByNumber);
  if (segments.length === 0) return text;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;

  for (const seg of segments) {
    if (seg.start > lastIndex) {
      parts.push(text.slice(lastIndex, seg.start));
    }
    parts.push(
      <a
        key={`${seg.start}-${seg.normalizedNumber}`}
        href={`#${seg.targetId}`}
        className={styles.officialInlineRef}
        onClick={(event) => {
          event.preventDefault();
          onJumpToAnchor(seg.targetId);
        }}
      >
        {seg.rawText}
      </a>,
    );
    lastIndex = seg.end;
  }

  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

function PaperLineRow({
  line,
  ownNumber,
  articleAnchorByNumber,
  onJumpToAnchor,
  className,
}: {
  line: OfficialLineWithFurniture;
  ownNumber: string | null;
  articleAnchorByNumber: Map<string, string>;
  onJumpToAnchor: (id: string) => void;
  className?: string;
}) {
  if (line.furniture) {
    return (
      <p className={styles.officialFurnitureLine} data-furniture={line.furniture}>
        {line.text}
      </p>
    );
  }

  const cappedIndent = Math.max(0, Math.min(line.indent, 3));
  const resolvedAlign = line.align === "justify" ? "left" : line.align;
  const style = {
    textAlign: resolvedAlign,
    "--line-indent": cappedIndent,
  } as React.CSSProperties;

  const classes = [
    styles.officialLineText,
    line.emphasis === "bold" ? styles.officialLineBold : "",
    line.emphasis === "italic" ? styles.officialLineItalic : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <p style={style} className={classes}>
      {renderInlinePasalRefs(line.text, ownNumber, articleAnchorByNumber, onJumpToAnchor)}
    </p>
  );
}

function PaperPageBreak({ page }: { page: number }) {
  return (
    <div className={styles.officialPageBreak} aria-label={`Halaman ${page}`}>
      <span className={styles.officialPageBreakRule} aria-hidden="true" />
      <span className={styles.officialPageBreakLabel}>hlm. {page}</span>
      <span className={styles.officialPageBreakRule} aria-hidden="true" />
    </div>
  );
}

function renderScaledLines(
  rawLines: OfficialLineWithFurniture[],
  options: {
    ownNumber: string | null;
    articleAnchorByNumber: Map<string, string>;
    onJumpToAnchor: (id: string) => void;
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
      <React.Fragment key={idx}>
        {showPageBreak ? <PaperPageBreak page={line.page} /> : null}
        <PaperLineRow
          line={line}
          ownNumber={options.ownNumber}
          articleAnchorByNumber={options.articleAnchorByNumber}
          onJumpToAnchor={options.onJumpToAnchor}
          className={options.className}
        />
      </React.Fragment>
    );
  });
}

function getExplainStatusLabel(mode: ExplainResponse["mode"]): string {
  if (mode === "fallback") return "Ringkasan otomatis (non-AI)";
  if (mode === "cache") return "Ringkasan tersimpan berbasis pasal";
  return "Penjelasan AI berbasis naskah resmi";
}

interface OfficialPaperNodeProps {
  node: OfficialNode;
  depth?: number;
  pageMode: PageMode;
  activeArticleStore: ActiveArticleStore;
  risksByNodeId: Map<string, OfficialArticleRisk[]>;
  amendmentArticleIds: Set<string>;
  articleAnchorByNumber: Map<string, string>;
  startingChatNodeId: string | null;
  penutupOpen: boolean;
  showOriginalMarkers: boolean;
  onTogglePenutup: () => void;
  onJumpToAnchor: (id: string) => void;
  onCopyLink: (id: string) => Promise<boolean>;
  onCopyText: (payload: string) => Promise<boolean>;
  onAskJuris: (articleNumber: string, nodeId: string, text: string) => void;
  onLoadStub: (id: string) => void;
  loadingNodeIds: Set<string>;
  failedNodeIds: Set<string>;
}

const OfficialPaperArticle = React.memo(function OfficialPaperArticle({
  node,
  depth = 0,
  pageMode,
  activeArticleStore,
  risksByNodeId,
  amendmentArticleIds,
  articleAnchorByNumber,
  startingChatNodeId,
  penutupOpen,
  showOriginalMarkers,
  onTogglePenutup,
  onJumpToAnchor,
  onCopyLink,
  onCopyText,
  onAskJuris,
  onLoadStub,
  loadingNodeIds,
  failedNodeIds,
}: OfficialPaperNodeProps) {
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [copiedText, setCopiedText] = React.useState(false);
  const isActive = React.useSyncExternalStore(
    activeArticleStore.subscribe,
    () => activeArticleStore.get() === node.id,
    () => false,
  );
  const articleNumber = extractArticleNumber(node.label, node.id);
  const plainText = nodePlainText(node, true);
  const bodyLines =
    node.lines.length > 0 && node.label && node.lines[0].text.trim() === node.label.trim()
      ? node.lines.slice(1)
      : node.lines;
  const ayatGroups = groupArticleLines(bodyLines, showOriginalMarkers);
  const risks = risksByNodeId.get(node.id) ?? [];
  const isAmendment = amendmentArticleIds.has(node.id);
  const isFlagged = pageMode === "perubahan" && (risks.length > 0 || isAmendment);
  const isStartingChat = startingChatNodeId === node.id;
  const articleHeading = node.label ?? `Pasal ${articleNumber}`;
  let lastArticlePage = node.pageStart;

  return (
    <article
      id={node.id}
      data-article-id={node.id}
      data-article-number={articleNumber}
      className={`${styles.officialArticle} ${styles.officialAnchorTarget} ${
        isFlagged ? styles.officialArticleFlagged : ""
      } ${isActive ? styles.officialArticleFocused : ""}`}
    >
      <header className={styles.officialArticleHeader}>
        <h4 className={styles.officialArticleTitle}>{articleHeading}</h4>
        <div className={styles.officialArticleMeta}>
          <span className={styles.officialArticlePageTag}>Hlm. {node.pageStart}</span>
          {risks.length > 0 ? (
            <span className={styles.officialWarnPill}>
              <AlertTriangle size={11} aria-hidden="true" />
              <span>{risks.length} Perlu Diwaspadai</span>
            </span>
          ) : null}
          {isAmendment && pageMode === "perubahan" ? (
            <span className={styles.officialWarnPill}>
              <Pencil size={11} aria-hidden="true" />
              <span>Ketentuan Perubahan</span>
            </span>
          ) : null}
        </div>

        <div className={styles.officialArticleActions} role="group" aria-label={`Aksi ${articleHeading}`}>
          <button
            type="button"
            className={styles.officialArticleActionBtn}
            aria-label={`Salin tautan ${articleHeading}`}
            onClick={async () => {
              const ok = await onCopyLink(node.id);
              if (ok) {
                setCopiedLink(true);
                window.setTimeout(() => setCopiedLink(false), 1800);
              }
            }}
          >
            {copiedLink ? (
              <Check size={12} aria-hidden="true" />
            ) : (
              <Link2 size={12} aria-hidden="true" />
            )}
            <span>{copiedLink ? "Tersalin" : "Salin tautan"}</span>
          </button>

          <button
            type="button"
            className={styles.officialArticleActionBtn}
            aria-label={`Salin teks ${articleHeading}`}
            onClick={async () => {
              const payload = `${articleHeading}\n${plainText}`.trim();
              const ok = await onCopyText(payload);
              if (ok) {
                setCopiedText(true);
                window.setTimeout(() => setCopiedText(false), 1800);
              }
            }}
          >
            {copiedText ? (
              <Check size={12} aria-hidden="true" />
            ) : (
              <Copy size={12} aria-hidden="true" />
            )}
            <span>{copiedText ? "Tersalin" : "Salin teks"}</span>
          </button>

          <button
            type="button"
            disabled={isStartingChat}
            className={styles.officialArticleJurisBtn}
            onClick={() => onAskJuris(articleNumber, node.id, plainText)}
          >
            {isStartingChat ? (
              <Loader2 size={12} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <MessageSquare size={12} aria-hidden="true" />
            )}
            <span>{isStartingChat ? "Membuka..." : "Tanya Juris"}</span>
          </button>
        </div>
      </header>

      {ayatGroups.length > 0 ? (
        <div className={styles.officialArticleBody}>
          {ayatGroups.map((group, gIdx) => (
            <React.Fragment key={gIdx}>
              {gIdx > 0 && group.isAyatStart ? (
                <hr aria-hidden="true" className={styles.officialAyatDivider} />
              ) : null}
              <div className={styles.officialAyatGroup}>
                {group.lines.map((line, lIdx) => {
                  const showPageBreak = !line.furniture && line.page > lastArticlePage;
                  if (!line.furniture && line.page > lastArticlePage) {
                    lastArticlePage = line.page;
                  }
                  return (
                    <React.Fragment key={lIdx}>
                      {showPageBreak ? <PaperPageBreak page={line.page} /> : null}
                      <PaperLineRow
                        line={line}
                        ownNumber={articleNumber}
                        articleAnchorByNumber={articleAnchorByNumber}
                        onJumpToAnchor={onJumpToAnchor}
                      />
                    </React.Fragment>
                  );
                })}
              </div>
            </React.Fragment>
          ))}
        </div>
      ) : null}

      {node.children.map((child) => (
        <OfficialPaperNode
          key={child.id}
          node={child}
          depth={depth + 1}
          pageMode={pageMode}
          activeArticleStore={activeArticleStore}
          risksByNodeId={risksByNodeId}
          amendmentArticleIds={amendmentArticleIds}
          articleAnchorByNumber={articleAnchorByNumber}
          startingChatNodeId={startingChatNodeId}
          penutupOpen={penutupOpen}
          showOriginalMarkers={showOriginalMarkers}
          onTogglePenutup={onTogglePenutup}
          onJumpToAnchor={onJumpToAnchor}
          onCopyLink={onCopyLink}
          onCopyText={onCopyText}
          onAskJuris={onAskJuris}
          onLoadStub={onLoadStub}
          loadingNodeIds={loadingNodeIds}
          failedNodeIds={failedNodeIds}
        />
      ))}
    </article>
  );
});

const OfficialPaperNode = React.memo(function OfficialPaperNode({
  node,
  depth = 0,
  pageMode,
  activeArticleStore,
  risksByNodeId,
  amendmentArticleIds,
  articleAnchorByNumber,
  startingChatNodeId,
  penutupOpen,
  showOriginalMarkers,
  onTogglePenutup,
  onJumpToAnchor,
  onCopyLink,
  onCopyText,
  onAskJuris,
  onLoadStub,
  loadingNodeIds,
  failedNodeIds,
}: OfficialPaperNodeProps) {
  const isStub = isStubRootNode(node);
  const isLoading = loadingNodeIds.has(node.id);
  const isFailed = failedNodeIds.has(node.id);

  const renderChildren = (children: OfficialNode[]) =>
    children.map((child) => (
      <OfficialPaperNode
        key={child.id}
        node={child}
        depth={depth + 1}
        pageMode={pageMode}
        activeArticleStore={activeArticleStore}
        risksByNodeId={risksByNodeId}
        amendmentArticleIds={amendmentArticleIds}
        articleAnchorByNumber={articleAnchorByNumber}
        startingChatNodeId={startingChatNodeId}
        penutupOpen={penutupOpen}
        showOriginalMarkers={showOriginalMarkers}
        onTogglePenutup={onTogglePenutup}
        onJumpToAnchor={onJumpToAnchor}
        onCopyLink={onCopyLink}
        onCopyText={onCopyText}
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
        className={`${styles.officialStubCard} ${styles.officialAnchorTarget}`}
        aria-label={node.label ?? "Bagian peraturan"}
      >
        <div>
          <p className={styles.officialStubTitle}>
            {[node.label, node.heading].filter(Boolean).join(" — ") || "Bagian peraturan"}
          </p>
          <p className={styles.officialStubSub}>
            Halaman {node.pageStart}
            {node.pageEnd > node.pageStart ? `–${node.pageEnd}` : ""} ·{" "}
            {isFailed
              ? "Gagal memuat bagian ini. Coba lagi."
              : "Memuat otomatis saat digulir"}
          </p>
        </div>
        <button
          type="button"
          className={styles.actionBtn}
          disabled={isLoading}
          onClick={() => onLoadStub(node.id)}
        >
          {isLoading ? (
            <>
              <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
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
      <header id={node.id} className={`${styles.officialTitleBlock} ${styles.officialAnchorTarget}`}>
        {renderScaledLines(node.lines, {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
          preserveLineBreaks: true,
          className: styles.officialTitleLine,
        })}
      </header>
    );
  }

  if (node.kind === "approval") {
    return (
      <div id={node.id} className={`${styles.officialApprovalBlock} ${styles.officialAnchorTarget}`}>
        {renderScaledLines(node.lines, {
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
      <section
        id={node.id}
        className={`${styles.officialCollapsible} ${styles.officialAnchorTarget}`}
        aria-label="Penutup peraturan"
      >
        <button
          type="button"
          aria-expanded={penutupOpen}
          onClick={onTogglePenutup}
          className={styles.officialCollapsibleTrigger}
        >
          <span className="inline-flex items-center gap-2">
            {penutupOpen ? (
              <ChevronDown size={15} aria-hidden="true" />
            ) : (
              <ChevronRight size={15} aria-hidden="true" />
            )}
            <span>Penutup (Pengesahan &amp; Pengundangan)</span>
          </span>
          <span className={styles.officialCollapsibleSub}>Hlm. {node.pageStart}</span>
        </button>
        {penutupOpen ? (
          <div className={styles.officialCollapsibleBody}>
            {renderScaledLines(node.lines, {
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
      <section id={node.id} className={`${styles.officialChapter} ${styles.officialAnchorTarget}`}>
        <div className={styles.officialChapterHeader}>
          {node.label ? <span className={styles.officialChapterLabel}>{node.label}</span> : null}
          {node.heading ? (
            <h3 className={styles.officialChapterHeading}>{node.heading}</h3>
          ) : null}
        </div>
        {renderScaledLines(bodyLines, {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
        })}
        {renderChildren(node.children)}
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
      <section id={node.id} className={`${styles.officialPartSection} ${styles.officialAnchorTarget}`}>
        <div className={styles.officialPartHeader}>
          <h4
            className={
              node.kind === "part" ? styles.officialPartHeading : styles.officialParagraphHeading
            }
          >
            {[node.label, node.heading].filter(Boolean).join(" — ")}
          </h4>
        </div>
        {renderScaledLines(bodyLines, {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
        })}
        {renderChildren(node.children)}
      </section>
    );
  }

  if (node.kind === "amendment-item") {
    return (
      <section id={node.id} className={`${styles.officialAmendmentItem} ${styles.officialAnchorTarget}`}>
        {node.label ? (
          <span className={styles.officialAmendmentKicker}>{node.label}</span>
        ) : null}
        {renderScaledLines(node.lines, {
          ownNumber: null,
          articleAnchorByNumber,
          onJumpToAnchor,
          showOriginalMarkers,
          initialPage: node.pageStart,
        })}
        {renderChildren(node.children)}
      </section>
    );
  }

  if (node.kind === "article") {
    return (
      <OfficialPaperArticle
        node={node}
        depth={depth}
        pageMode={pageMode}
        activeArticleStore={activeArticleStore}
        risksByNodeId={risksByNodeId}
        amendmentArticleIds={amendmentArticleIds}
        articleAnchorByNumber={articleAnchorByNumber}
        startingChatNodeId={startingChatNodeId}
        penutupOpen={penutupOpen}
        showOriginalMarkers={showOriginalMarkers}
        onTogglePenutup={onTogglePenutup}
        onJumpToAnchor={onJumpToAnchor}
        onCopyLink={onCopyLink}
        onCopyText={onCopyText}
        onAskJuris={onAskJuris}
        onLoadStub={onLoadStub}
        loadingNodeIds={loadingNodeIds}
        failedNodeIds={failedNodeIds}
      />
    );
  }

  if (node.kind === "elucidation") {
    return (
      <section id={node.id} className={`${styles.officialChapter} ${styles.officialAnchorTarget}`}>
        <div className={styles.officialChapterHeader}>
          <span className={styles.officialChapterLabel}>Penjelasan Resmi</span>
          <h3 className={styles.officialChapterHeading}>{node.label ?? "PENJELASAN"}</h3>
        </div>
        {renderScaledLines(
          node.lines.filter((l) => l.text.trim() !== (node.label ?? "").trim()),
          {
            ownNumber: null,
            articleAnchorByNumber,
            onJumpToAnchor,
            showOriginalMarkers,
            initialPage: node.pageStart,
          },
        )}
        {renderChildren(node.children)}
      </section>
    );
  }

  if (node.kind === "elucidation-general" || node.kind === "elucidation-article") {
    const bodyLines =
      node.lines.length > 0 && node.label && node.lines[0].text.trim() === node.label.trim()
        ? node.lines.slice(1)
        : node.lines;
    return (
      <section id={node.id} className={`${styles.officialPartSection} ${styles.officialAnchorTarget}`}>
        {node.label ? <h4 className={styles.officialParagraphHeading}>{node.label}</h4> : null}
        <div className={styles.officialArticleBody}>
          {renderScaledLines(bodyLines, {
            ownNumber: null,
            articleAnchorByNumber,
            onJumpToAnchor,
            showOriginalMarkers,
            initialPage: node.pageStart,
          })}
        </div>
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
    const blocks = groupAttachmentLines(filteredLines);
    return (
      <section id={node.id} className={`${styles.officialChapter} ${styles.officialAnchorTarget}`}>
        <div className={styles.officialChapterHeader}>
          <span className={styles.officialChapterLabel}>Lampiran</span>
          <h3 className={styles.officialChapterHeading}>
            {[node.label, node.heading].filter(Boolean).join(" — ") || "LAMPIRAN"}
          </h3>
        </div>
        {blocks.map((block, bIdx) =>
          block.type === "lines" ? (
            <div key={bIdx} className={styles.officialArticleBody}>
              {renderScaledLines(block.lines, {
                ownNumber: null,
                articleAnchorByNumber,
                onJumpToAnchor,
                showOriginalMarkers,
                initialPage: node.pageStart,
              })}
            </div>
          ) : (
            <div key={bIdx} className={styles.officialTableScroll}>
              <table
                className={styles.officialTable}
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
        {renderChildren(node.children)}
      </section>
    );
  }

  return (
    <section id={node.id} className={`${styles.officialArticleBody} ${styles.officialAnchorTarget}`}>
      {renderScaledLines(node.lines, {
        ownNumber: null,
        articleAnchorByNumber,
        onJumpToAnchor,
        showOriginalMarkers,
        initialPage: node.pageStart,
      })}
      {renderChildren(node.children)}
    </section>
  );
});

const OUTLINE_FALLBACK_LABELS: Record<string, string> = {
  title: "Judul",
  considering: "Menimbang",
  observing: "Mengingat",
  approval: "Memutuskan",
  closing: "Penutup",
  elucidation: "Penjelasan",
  "elucidation-general": "Umum",
  attachment: "Lampiran",
};

function nodeSelfMatchesQuery(node: OutlineTreeItem, query: string): boolean {
  if (!query) return true;
  const selfText = [node.item.label, node.item.heading].filter(Boolean).join(" ").toLowerCase();
  return selfText.includes(query);
}

function treeMatchesFilter(
  node: OutlineTreeItem,
  query: string,
  riskOnly: boolean,
  risksByNodeId: Map<string, OfficialArticleRisk[]>,
): boolean {
  const selfQueryMatch = nodeSelfMatchesQuery(node, query);
  const hasRisk = (risksByNodeId.get(node.item.id)?.length ?? 0) > 0;
  if (selfQueryMatch && (!riskOnly || hasRisk)) return true;
  const childQuery = selfQueryMatch ? "" : query;
  return node.children.some((child) =>
    treeMatchesFilter(child, childQuery, riskOnly, risksByNodeId),
  );
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useAccessibleDialog(
  isOpen: boolean,
  dialogRef: React.RefObject<HTMLDivElement | null>,
  closeBtnRef: React.RefObject<HTMLButtonElement | null>,
  backgroundRef: React.RefObject<HTMLDivElement | null>,
  onClose: () => void,
) {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!isOpen) return;

    const triggerEl = window.document.activeElement as HTMLElement | null;
    const prevOverflow = window.document.body.style.overflow;
    const bgEl = backgroundRef.current;

    window.document.body.style.overflow = "hidden";
    if (bgEl) {
      bgEl.inert = true;
    }

    const focusRaf = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.getClientRects().length > 0);

      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = window.document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusRaf);
      window.removeEventListener("keydown", handleKeyDown);
      window.document.body.style.overflow = prevOverflow;
      if (bgEl) {
        bgEl.inert = false;
      }
      if (triggerEl && triggerEl.isConnected) {
        triggerEl.focus({ preventScroll: true });
      }
    };
  }, [backgroundRef, closeBtnRef, dialogRef, isOpen]);
}

function buildDeterministicFallback(
  article: FlattenedOfficialArticle,
  persona: PersonaKey,
  risks: OfficialArticleRisk[],
): ExplainResponse {
  const label = PERSONA_LABELS.find((p) => p.key === persona)?.label ?? "Warga Umum";
  const cleanText = article.text.replace(/\s+/g, " ").trim();
  const excerpt = cleanText.length > 260 ? `${cleanText.slice(0, 260)}…` : cleanText;
  return {
    mode: "fallback",
    sourceKind: "official",
    summary: excerpt || `Pasal ${article.number} mengatur ketentuan pokok pada peraturan ini.`,
    impact: `Dampak spesifik untuk ${label} belum tersedia dari layanan AI; tinjau langsung bunyi Pasal ${article.number} di kolom utama.`,
    watchOut: risks.map((r) => r.message),
    citations: excerpt
      ? [
          {
            unitId: article.id,
            label: `Pasal ${article.number}`,
            href: `#${article.id}`,
            side: "after",
            quote: excerpt,
          },
        ]
      : [],
    changes: [],
    risks,
    notice: "Ringkasan ini disusun otomatis dari teks pasal, tanpa AI.",
  };
}

function buildDiffDeterministicFallback(
  unit: OfficialDiffUnitPayload,
  persona: PersonaKey,
): ExplainResponse {
  const label = PERSONA_LABELS.find((p) => p.key === persona)?.label ?? "Warga Umum";
  const oldClean = unit.oldText.replace(/\s+/g, " ").trim();
  const newClean = unit.newText.replace(/\s+/g, " ").trim();
  const statusDesc =
    unit.status === "added"
      ? `${unit.label} merupakan ketentuan baru (+${unit.addedLines} baris).`
      : unit.status === "deleted"
        ? `${unit.label} tidak termuat / dihapus pada versi pembanding (-${unit.removedLines} baris).`
        : `${unit.label} mengalami penyesuaian teks (+${unit.addedLines} / -${unit.removedLines} baris).`;

  const citations: ExplainResponse["citations"] = [];
  if (oldClean && unit.beforeRef) {
    citations.push({
      unitId: unit.beforeRef,
      label: `${unit.label} (Versi Lama)`,
      href: `#diff-${unit.id}`,
      side: "before",
      quote: oldClean.length > 220 ? `${oldClean.slice(0, 220)}…` : oldClean,
    });
  }
  if (newClean && unit.afterRef) {
    citations.push({
      unitId: unit.afterRef,
      label: `${unit.label} (Versi Baru)`,
      href: `#diff-${unit.id}`,
      side: "after",
      quote: newClean.length > 220 ? `${newClean.slice(0, 220)}…` : newClean,
    });
  }

  return {
    mode: "fallback",
    sourceKind: "official",
    summary: statusDesc,
    impact: `Periksa dampak perubahan ${unit.label} bagi ${label} melalui sorotan baris merah/hijau pada dokumen utama.`,
    watchOut: unit.riskFlags.map((r) => r.message),
    citations,
    changes: [],
    risks: unit.riskFlags,
    notice: "Ringkasan ini disusun otomatis dari perbandingan dua versi pasal, tanpa AI.",
  };
}

export interface StreamedOfficialMetadata {
  work: OfficialWorkMetadata;
  sourceFallback: string | null;
}

function StreamedMetadataBridge({
  metadataPromise,
  onResolved,
}: {
  metadataPromise: Promise<StreamedOfficialMetadata | null>;
  onResolved: (meta: StreamedOfficialMetadata) => void;
}) {
  const meta = React.use(metadataPromise);
  React.useEffect(() => {
    if (meta) {
      onResolved(meta);
    }
  }, [meta, onResolved]);
  return null;
}

type OfficialPasalViewProps = {
  frbrPath: string;
  work: OfficialWorkMetadata | null;
  sourceFallback: string | null;
  metadataPromise?: Promise<StreamedOfficialMetadata | null>;
  documentResult: OfficialDocumentResult;
  initialUserId?: string | null;
  initialSaved?: boolean;
  initialMode?: PageMode;
  initialTab?: string;
  initialDraft?: string;
  initialCompareFrbr?: string | null;
  initialDiffData?: InitialDiffHydration | null;
};

export function OfficialPasalView({
  documentResult,
  ...props
}: Omit<OfficialPasalViewProps, "documentResult"> & { documentResult: InitialReaderResult }) {
  if (documentResult.state === "deferred") {
    return <DeferredOfficialPasalView key={props.frbrPath} {...props} />;
  }
  return <OfficialPasalViewContent {...props} documentResult={documentResult} />;
}

function DeferredOfficialPasalView(props: Omit<OfficialPasalViewProps, "documentResult">) {
  const { frbrPath, sourceFallback } = props;
  const [result, setResult] = React.useState<OfficialDocumentResult | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ frbr: frbrPath, view: "outline" });
    fetch(`/api/regulasi/nodes?${query}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout((EXTRACTION_CEILING_S + 5) * 1000)]),
    }).then(async (response) => {
      const document = (await response.json()) as OfficialDocumentResult;
      if (!response.ok || document.state !== "ready") throw new Error("Reader outline request failed");
      if (!controller.signal.aborted) setResult(document);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt, frbrPath]);

  if (result) return <OfficialPasalViewContent {...props} documentResult={result} />;
  if (!failed) return <p role="status">Memuat daftar pasal…</p>;
  return (
    <DocumentStatusBox heading="Daftar pasal gagal dimuat" message="Coba muat kembali daftar pasal." officialSourceHref={sourceFallback}>
      <button type="button" className={styles.recheckBtn} onClick={() => {
        setFailed(false);
        setAttempt((previous) => previous + 1);
      }}>
        Coba lagi
      </button>
    </DocumentStatusBox>
  );
}

function OfficialPasalViewContent({
  frbrPath,
  work: initialWork,
  sourceFallback: initialSourceFallback,
  metadataPromise,
  documentResult,
  initialUserId = null,
  initialSaved = false,
  initialMode = "baca",
  initialTab,
  initialDraft,
  initialCompareFrbr = null,
  initialDiffData = null,
}: OfficialPasalViewProps) {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const activeUserId = isPending ? initialUserId : (session?.user?.id ?? null);
  const isLoggedIn = Boolean(activeUserId);

  const [resolvedWork, setResolvedWork] = React.useState<OfficialWorkMetadata | null>(initialWork);
  const [resolvedSourceFallback, setResolvedSourceFallback] = React.useState<string | null>(
    initialSourceFallback,
  );

  React.useEffect(() => {
    if (initialWork !== null || !metadataPromise) {
      setResolvedWork(initialWork);
    }
  }, [initialWork, metadataPromise]);

  React.useEffect(() => {
    if (initialSourceFallback !== null || !metadataPromise) {
      setResolvedSourceFallback(initialSourceFallback);
    }
  }, [initialSourceFallback, metadataPromise]);

  const handleMetadataResolved = React.useCallback((meta: StreamedOfficialMetadata) => {
    setResolvedWork(meta.work);
    setResolvedSourceFallback(meta.sourceFallback);
  }, []);

  const work = resolvedWork;
  const sourceFallback = resolvedSourceFallback;

  const initialDoc: OfficialDocument | null =
    documentResult.state === "ready" ? documentResult.document : null;
  const outline: OfficialOutlineItem[] = React.useMemo(
    () => (documentResult.state === "ready" ? documentResult.outline : []),
    [documentResult],
  );

  const [nodes, setNodes] = React.useState<OfficialNode[]>(() => initialDoc?.nodes ?? []);
  const [loadingNodeIds, setLoadingNodeIds] = React.useState<Set<string>>(() => new Set());
  const [fetchedNodeIds, setFetchedNodeIds] = React.useState<Set<string>>(() => new Set());
  const [failedNodeIds, setFailedNodeIds] = React.useState<Set<string>>(() => new Set());
  const [loadingAll, setLoadingAll] = React.useState(false);

  const syncedDocRef = React.useRef<OfficialDocument | null>(initialDoc);
  React.useEffect(() => {
    if (syncedDocRef.current === initialDoc) return;
    syncedDocRef.current = initialDoc;
    setNodes(initialDoc?.nodes ?? []);
    setFetchedNodeIds(new Set());
    setLoadingNodeIds(new Set());
    setFailedNodeIds(new Set());
  }, [initialDoc]);

  const resolvedInitialMode: PageMode = initialTab === "dampak" ? "perubahan" : initialMode;
  const [pageMode, setPageMode] = React.useState<PageMode>(resolvedInitialMode);
  const [diffViewMode, setDiffViewMode] = React.useState<DiffViewMode>("unified");
  // Berdampingan keeps the impact rail; the article list is opt-in there to leave room for two columns.
  const [showSplitTree, setShowSplitTree] = React.useState(false);
  const [isNarrowViewport, setIsNarrowViewport] = React.useState(false);
  const [selectedCompareFrbr, setSelectedCompareFrbr] = React.useState<string | null>(
    () => (initialCompareFrbr ? initialCompareFrbr.replace(/^\//, "").toLowerCase() : null),
  );
  const [customSwapOrder, setCustomSwapOrder] = React.useState<{
    beforeFrbr: string;
    afterFrbr: string;
  } | null>(null);
  const diffCacheRef = React.useRef<Map<string, OfficialDiffApiResponse>>(
    createClientDiffCache(initialDiffData),
  );
  React.useEffect(() => {
    if (initialDiffData) {
      storeClientDiffCacheEntry(
        diffCacheRef.current,
        initialDiffData.requestKey,
        initialDiffData.data,
      );
    }
  }, [initialDiffData]);
  const lastHandledReloadNonceRef = React.useRef(0);
  const [diffState, setDiffState] = React.useState<{
    status: "idle" | "loading" | "loaded" | "error";
    data: OfficialDiffApiResponse | null;
    requestKey?: string;
    errorMessage?: string;
  }>(() =>
    initialDiffData
      ? {
          status: "loaded",
          data: initialDiffData.data,
          requestKey: initialDiffData.requestKey,
        }
      : { status: "idle", data: null },
  );
  const [discoveredCandidates, setDiscoveredCandidates] = React.useState<
    OfficialDiffVersionCandidate[]
  >(() =>
    initialDiffData &&
    "candidates" in initialDiffData.data &&
    initialDiffData.data.candidates.length > 0
      ? initialDiffData.data.candidates
      : [],
  );
  const [diffReloadNonce, setDiffReloadNonce] = React.useState(0);
  const [activeDiffUnitId, setActiveDiffUnitId] = React.useState<string | null>(() =>
    initialDiffData?.data.state === "ready"
      ? initialDiffData.data.units[0]?.id ?? null
      : null,
  );
  const [compareSearchOpen, setCompareSearchOpen] = React.useState(false);
  const [compareSearchQuery, setCompareSearchQuery] = React.useState("");
  const [compareSearchLoading, setCompareSearchLoading] = React.useState(false);
  const [compareSearchResults, setCompareSearchResults] = React.useState<CompareSearchCandidate[]>(
    [],
  );
  const [compareSearchError, setCompareSearchError] = React.useState<string | null>(null);
  const [compareMetaMap, setCompareMetaMap] = React.useState<
    Record<string, { title: string; year: number | null; amendmentOrder?: number }>
  >(() => {
    const initial: Record<string, { title: string; year: number | null; amendmentOrder?: number }> =
      {};
    if (initialDiffData && "candidates" in initialDiffData.data) {
      for (const c of initialDiffData.data.candidates) {
        initial[c.frbr] = {
          title: c.title,
          year: c.year,
          amendmentOrder: c.amendmentOrder,
        };
      }
    }
    return initial;
  });

  const [activeTab, setActiveTab] = React.useState<TopTab>(() => resolveInitialTab(initialTab));
  const [zoomIndex, setZoomIndex] = React.useState<number>(2); // 100%
  const [showOriginalMarkers, setShowOriginalMarkers] = React.useState(false);
  const [pembukaanOpen, setPembukaanOpen] = React.useState(false);
  const [penutupOpen, setPenutupOpen] = React.useState(false);
  const [extractionIssuesOpen, setExtractionIssuesOpen] = React.useState(false);

  const [treeQuery, setTreeQuery] = React.useState("");
  const [outlineRiskOnly, setOutlineRiskOnly] = React.useState(false);
  const [collapsedChapters, setCollapsedChapters] = React.useState<Record<string, boolean>>({});
  const [expandedChapters, setExpandedChapters] = React.useState<Record<string, boolean>>({});

  const [selectedPersona, setSelectedPersona] = React.useState<PersonaKey>("warga");
  const [impactCache, setImpactCache] = React.useState<Record<string, ExplainResponse>>({});
  const [impactLoadingKeys, setImpactLoadingKeys] = React.useState<Record<string, boolean>>({});
  const [impactErrorKeys, setImpactErrorKeys] = React.useState<Record<string, boolean>>({});
  const [requestedExplainRefs, setRequestedExplainRefs] = React.useState<Set<string>>(() => new Set());
  const [activeInitialDraft, setActiveInitialDraft] = React.useState<string | undefined>(initialDraft);
  const [draftTargetId, setDraftTargetId] = React.useState<string | null>(null);

  const [isSaved, setIsSaved] = React.useState(initialSaved);
  const [savingCollection, setSavingCollection] = React.useState(false);
  const [collectionError, setCollectionError] = React.useState<string | null>(null);
  const [savedItemId, setSavedItemId] = React.useState<string | null>(null);
  const [isWatched, setIsWatched] = React.useState(false);
  const [loginPrompt, setLoginPrompt] = React.useState<AuthPromptReason>(null);
  const [startingChatNodeId, setStartingChatNodeId] = React.useState<string | null>(null);
  const [chatError, setChatError] = React.useState<string | null>(null);
  const [clipboardError, setClipboardError] = React.useState<string | null>(null);
  const { toast, showToast } = useActionToast();
  const [hasActiveDiscussionDraft, setHasActiveDiscussionDraft] = React.useState(false);
  const [pendingDiscussionSwitchId, setPendingDiscussionSwitchId] = React.useState<string | null>(
    null,
  );
  const [discussionMounted, setDiscussionMounted] = React.useState(
    () => resolveInitialTab(initialTab) === "diskusi",
  );
  const [resolvingLinkedArticle, setResolvingLinkedArticle] = React.useState(
    () => Boolean(initialDoc) && resolveInitialTab(initialTab) === "diskusi",
  );
  const [failedLinkedAnchor, setFailedLinkedAnchor] = React.useState<{
    rawAnchor: string;
    targetId: string;
    rootId: string;
  } | null>(null);
  const [mobileTocOpen, setMobileTocOpen] = React.useState(false);
  const [mobileAnalysisOpen, setMobileAnalysisOpen] = React.useState(false);

  const backgroundContentRef = React.useRef<HTMLDivElement | null>(null);
  const tocDialogRef = React.useRef<HTMLDivElement | null>(null);
  const tocCloseBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const analysisDialogRef = React.useRef<HTMLDivElement | null>(null);
  const analysisCloseBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const streamRef = React.useRef<HTMLDivElement | null>(null);
  const diffStreamRef = React.useRef<HTMLDivElement | null>(null);
  const pinnedDiffUnitIdRef = React.useRef<string | null>(null);
  const isPointerInRightRailRef = React.useRef(false);
  const sideRailInteractedUntilRef = React.useRef(0);
  const resumedRef = React.useRef(false);
  const nodesRef = React.useRef(nodes);
  nodesRef.current = nodes;
  const loadingRef = React.useRef(loadingNodeIds);
  loadingRef.current = loadingNodeIds;
  const fetchedRef = React.useRef(fetchedNodeIds);
  fetchedRef.current = fetchedNodeIds;
  const failedRef = React.useRef(failedNodeIds);
  failedRef.current = failedNodeIds;
  const inFlightFetchesRef = React.useRef<Map<string, Promise<boolean>>>(new Map());
  const suppressScrollspyUntilRef = React.useRef(0);
  const pendingJumpRef = React.useRef<{ targetId: string; instant: boolean } | null>(null);
  const explainControllersRef = React.useRef<Map<string, AbortController>>(new Map());
  const impactCacheRef = React.useRef(impactCache);
  impactCacheRef.current = impactCache;

  React.useEffect(() => {
    setPageMode(resolvedInitialMode);
  }, [resolvedInitialMode]);

  const articles = React.useMemo(() => extractArticlesFromNodes(nodes), [nodes]);
  const articlesRef = React.useRef(articles);
  articlesRef.current = articles;
  const [activeArticleId, setActiveArticleId] = React.useState<string | null>(
    () => articles[0]?.id ?? null,
  );
  const activeArticleIdRef = React.useRef(activeArticleId);
  activeArticleIdRef.current = activeArticleId;
  const [discussionArticleId, setDiscussionArticleId] = React.useState<string | null>(
    () => articles[0]?.id ?? null,
  );
  const [graphArticleId, setGraphArticleId] = React.useState<string | null>(
    () => articles[0]?.id ?? null,
  );
  const [activeOutlineId, setActiveOutlineId] = React.useState<string | null>(
    () => articles[0]?.id ?? outline[0]?.id ?? null,
  );

  React.useEffect(() => {
    if (!activeArticleId && articles.length > 0) {
      setActiveArticleId(articles[0].id);
      setActiveOutlineId(articles[0].id);
    }
  }, [activeArticleId, articles]);

  React.useEffect(() => {
    if (!discussionArticleId && articles.length > 0) {
      setDiscussionArticleId(articles[0].id);
    }
  }, [articles, discussionArticleId]);

  React.useEffect(() => {
    if (!graphArticleId && articles.length > 0) {
      setGraphArticleId(articles[0].id);
    }
  }, [articles, graphArticleId]);

  const activeArticle: FlattenedOfficialArticle | null = React.useMemo(
    () =>
      activeArticleId
        ? articles.find((a) => a.id === activeArticleId) ?? null
        : articles[0] ?? null,
    [activeArticleId, articles],
  );

  const targetDiscussionArticle: FlattenedOfficialArticle | null = React.useMemo(
    () =>
      discussionArticleId
        ? articles.find((a) => a.id === discussionArticleId) ?? null
        : null,
    [articles, discussionArticleId],
  );

  const discussionArticle: FlattenedOfficialArticle | null = React.useMemo(
    () =>
      discussionArticleId
        ? targetDiscussionArticle
        : activeArticle ?? (activeArticleId ? null : articles[0] ?? null),
    [activeArticle, activeArticleId, articles, discussionArticleId, targetDiscussionArticle],
  );

  const isActiveArticleMissing = Boolean(activeArticleId && !activeArticle);
  const targetGraphArticle: FlattenedOfficialArticle | null = React.useMemo(
    () =>
      graphArticleId
        ? articles.find((a) => a.id === graphArticleId) ?? null
        : null,
    [articles, graphArticleId],
  );

  const graphArticle: FlattenedOfficialArticle | null = React.useMemo(
    () =>
      targetGraphArticle ??
      activeArticle ??
      (isActiveArticleMissing ? null : articles[0] ?? null),
    [activeArticle, articles, isActiveArticleMissing, targetGraphArticle],
  );
  const activeTargetResolution = React.useMemo(
    () =>
      isActiveArticleMissing && activeArticleId
        ? resolveAnchorTarget(activeArticleId, outline, nodes)
        : null,
    [activeArticleId, isActiveArticleMissing, nodes, outline],
  );
  const activeTargetRootId =
    failedLinkedAnchor?.targetId === activeArticleId
      ? failedLinkedAnchor.rootId
      : activeTargetResolution?.rootId ?? null;
  const isWaitingForLinkedArticle =
    isActiveArticleMissing &&
    (resolvingLinkedArticle ||
      loadingNodeIds.size > 0 ||
      Boolean(activeTargetRootId && loadingNodeIds.has(activeTargetRootId)));
  const isTargetArticleFailed =
    isActiveArticleMissing &&
    !isWaitingForLinkedArticle &&
    Boolean(
      (failedLinkedAnchor && failedLinkedAnchor.targetId === activeArticleId) ||
        (activeTargetRootId && failedNodeIds.has(activeTargetRootId)),
    );
  const isTargetArticleUnloaded =
    isActiveArticleMissing && !isWaitingForLinkedArticle && !isTargetArticleFailed;

  const pendingArticleNumber = React.useMemo(() => {
    if (activeArticle) return activeArticle.number;
    if (!activeArticleId) return null;
    const outlineArticle = outline.find(
      (item) => item.id === activeArticleId && item.kind === "article",
    );
    if (outlineArticle) {
      return extractArticleNumber(outlineArticle.label, outlineArticle.id);
    }
    const extracted = extractArticleNumber(null, activeArticleId);
    return extracted !== "—" ? extracted : null;
  }, [activeArticle, activeArticleId, outline]);

  const isDiscussionTargetMissing = !discussionArticle && Boolean(discussionArticleId);
  const discussionTargetResolution = React.useMemo(
    () =>
      isDiscussionTargetMissing && discussionArticleId
        ? resolveAnchorTarget(discussionArticleId, outline, nodes)
        : null,
    [discussionArticleId, isDiscussionTargetMissing, nodes, outline],
  );
  const discussionTargetRootId =
    failedLinkedAnchor?.targetId === discussionArticleId
      ? failedLinkedAnchor.rootId
      : discussionTargetResolution?.rootId ?? null;
  const isWaitingForDiscussionArticle =
    activeTab === "diskusi" &&
    !discussionArticle &&
    (resolvingLinkedArticle ||
      (isDiscussionTargetMissing &&
        (loadingNodeIds.size > 0 ||
          Boolean(discussionTargetRootId && loadingNodeIds.has(discussionTargetRootId)))));
  const failedDiscussionAnchor =
    activeTab === "diskusi" &&
    !discussionArticle &&
    isDiscussionTargetMissing &&
    !isWaitingForDiscussionArticle &&
    ((failedLinkedAnchor && failedLinkedAnchor.targetId === discussionArticleId) ||
      (discussionTargetRootId && failedNodeIds.has(discussionTargetRootId)))
      ? failedLinkedAnchor ?? {
          rawAnchor: `#${discussionArticleId}`,
          targetId: discussionArticleId!,
          rootId: discussionTargetRootId!,
        }
      : null;
  const discussionPendingNumber = React.useMemo(() => {
    if (discussionArticle) return discussionArticle.number;
    if (!discussionArticleId) return null;
    const outlineArticle = outline.find(
      (item) => item.id === discussionArticleId && item.kind === "article",
    );
    if (outlineArticle) {
      return extractArticleNumber(outlineArticle.label, outlineArticle.id);
    }
    const extracted = extractArticleNumber(null, discussionArticleId);
    return extracted !== "—" ? extracted : null;
  }, [discussionArticle, discussionArticleId, outline]);

  const risksByNodeId = React.useMemo(() => {
    const map = new Map<string, OfficialArticleRisk[]>();
    for (const art of articles) {
      map.set(art.id, getOfficialArticleRisks(art.text));
    }
    return map;
  }, [articles]);

  const amendmentArticleIds = React.useMemo(() => collectAmendmentArticleIds(nodes), [nodes]);
  const amendmentOutlineItems = React.useMemo(
    () => outline.filter((item) => item.kind === "amendment-item"),
    [outline],
  );

  const totalRiskFindings = React.useMemo(() => {
    let count = 0;
    for (const list of risksByNodeId.values()) count += list.length;
    return count;
  }, [risksByNodeId]);

  const riskArticleCount = React.useMemo(
    () => articles.filter((art) => (risksByNodeId.get(art.id)?.length ?? 0) > 0).length,
    [articles, risksByNodeId],
  );

  const activeRisks = React.useMemo(
    () => (activeArticle ? risksByNodeId.get(activeArticle.id) ?? [] : []),
    [activeArticle, risksByNodeId],
  );

  const analysisArticleItems = React.useMemo(
    () => articles.map((a) => ({ number: a.number, text: a.text, page: a.page })),
    [articles],
  );

  const connectionsIndex = React.useMemo(
    () => createOfficialConnectionsIndex(analysisArticleItems),
    [analysisArticleItems],
  );

  const outlineNumberMap = React.useMemo(() => {
    const map = new Map<string, { id: string; number: string }>();
    for (const item of outline) {
      if (item.kind !== "article") continue;
      const num = extractArticleNumber(item.label, item.id);
      const key = num.replace(/\s+/g, "").toUpperCase();
      if (!map.has(key)) {
        map.set(key, { id: item.id, number: num });
      }
    }
    return map;
  }, [outline]);

  const outlineNumberToId = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const [key, entry] of outlineNumberMap) {
      map.set(key, entry.id);
    }
    return map;
  }, [outlineNumberMap]);

  const computeArticleConnections = React.useCallback(
    (article: FlattenedOfficialArticle | null) => {
      if (!article) return [];
      const raw = getOfficialArticleConnections(
        article.number,
        analysisArticleItems,
        connectionsIndex,
      );
      return raw.map((conn) => {
        if (conn.relationType !== "explicit") return conn;
        const numKey = conn.key.replace(/^explicit-/i, "").trim().toUpperCase();
        const hasInternal = hasInternalPasalMention(article.text, numKey);
        if (conn.targetNumber === null) {
          if (hasInternal) {
            const outlineTarget = outlineNumberMap.get(numKey);
            if (outlineTarget) {
              return {
                ...conn,
                targetNumber: outlineTarget.number,
                targetLabel: `Pasal ${outlineTarget.number}`,
              };
            }
          }
          return conn;
        }
        if (!hasInternal) {
          return {
            ...conn,
            targetNumber: null,
          };
        }
        return conn;
      });
    },
    [analysisArticleItems, connectionsIndex, outlineNumberMap],
  );

  const activeConnections = React.useMemo(
    () => computeArticleConnections(activeArticle),
    [activeArticle, computeArticleConnections],
  );

  const graphConnections = React.useMemo(
    () =>
      graphArticle && activeArticle && graphArticle.id === activeArticle.id
        ? activeConnections
        : computeArticleConnections(graphArticle),
    [activeArticle, activeConnections, computeArticleConnections, graphArticle],
  );

  const articleAnchorByNumber = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const art of articles) {
      const key = art.number.replace(/\s+/g, "").toUpperCase();
      if (!map.has(key)) map.set(key, art.id);
    }
    for (const [key, id] of outlineNumberToId) {
      if (!map.has(key)) map.set(key, id);
    }
    return map;
  }, [articles, outlineNumberToId]);

  const unloadedRootIds = React.useMemo(
    () => collectStubNodeIds(nodes, fetchedNodeIds),
    [fetchedNodeIds, nodes],
  );
  const initialNonStubRootCount = React.useMemo(
    () => (initialDoc?.nodes ?? []).filter((node) => !isStubRootNode(node)).length,
    [initialDoc],
  );
  const loadedSectionCount = initialNonStubRootCount + fetchedNodeIds.size;
  const totalSectionCount = loadedSectionCount + unloadedRootIds.length;

  // Derived metadata for Konteks 1 header & Identitas Resmi
  const frbrMeta = parseFrbrMeta(frbrPath);
  const rawKind = (work?.type ?? frbrMeta.rawType).toLowerCase();
  const validKindCode: RegulationKindCode | null = VALID_KINDS.has(rawKind as RegulationKindCode)
    ? (rawKind as RegulationKindCode)
    : null;
  const kindLabel =
    work?.type_name ??
    (validKindCode ? KIND_DISPLAY_NAMES[validKindCode] : rawKind.toUpperCase() || "Regulasi");
  const shortCode = buildShortCode(frbrPath, work);
  const title =
    work?.title ??
    (initialDoc ? deriveTitleFromDocument(initialDoc) : "Detail Regulasi");
  const kickerParts = [
    kindLabel.toUpperCase(),
    work?.number ? `NO. ${work.number}` : frbrMeta.num ? `NO. ${frbrMeta.num}` : null,
    work?.year ? String(work.year) : frbrMeta.year,
  ].filter(Boolean);
  const kicker = kickerParts.join(" · ");
  const totalArticlesCount = React.useMemo(() => {
    const outlineCount = outline.filter((item) => item.kind === "article").length;
    return outlineCount > 0 ? outlineCount : articles.length;
  }, [articles.length, outline]);
  const pageCount = initialDoc?.pageCount ?? 0;
  const officialSourceHref =
    documentResult.state === "ready"
      ? (initialDoc?.sources[0]?.url ?? sourceFallback ?? null)
      : (documentResult.sourceUrl ?? sourceFallback ?? null);
  // An automatically found official amendment of this document confirms the catalog "diubah" status.
  const amendmentConfirmed =
    work?.status?.trim().toLowerCase() === "diubah" &&
    diffState.data?.state === "ready" &&
    diffState.data.mode === "auto" &&
    !diffState.data.freeComparison &&
    diffState.data.beforeFrbr === frbrPath;
  const officialStatus = formatOfficialStatus(work?.status, work?.status_uncertain && !amendmentConfirmed);
  const sourceHostLabel = React.useMemo(() => {
    if (!officialSourceHref) return "Portal JDIH Nasional";
    try {
      const hostname = new URL(officialSourceHref).hostname.toLowerCase();
      if (hostname === "pasal.id" || hostname.endsWith(".pasal.id")) {
        return "Portal JDIH Nasional";
      }
      return hostname;
    } catch {
      return "Portal JDIH Nasional";
    }
  }, [officialSourceHref]);

  const zoomPercent = ZOOM_STEPS[zoomIndex] ?? 100;
  const zoomScale = zoomPercent / 100;

  // Switch between mode=baca and mode=perubahan while preserving #pasal-N hash
  const switchPageMode = React.useCallback(
    (nextMode: PageMode) => {
      setPageMode(nextMode);
      setActiveTab("isi");
      if (typeof window !== "undefined") {
        const hash = window.location.hash;
        const pembandingQuery =
          nextMode === "perubahan" && selectedCompareFrbr
            ? `?pembanding=${encodeURIComponent(selectedCompareFrbr)}`
            : "";
        const nextUrl =
          nextMode === "baca"
            ? `/pasal/${frbrPath}?mode=baca${hash}`
            : `/pasal/${frbrPath}${pembandingQuery}${hash}`;
        window.history.replaceState(null, "", nextUrl);
      }
    },
    [frbrPath, selectedCompareFrbr],
  );

  // Auto-force Unified View on viewports < 1024px where Split View is unavailable
  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 1023px)");
    const syncViewport = () => {
      setIsNarrowViewport(mq.matches);
      if (mq.matches) {
        setDiffViewMode((prev) => (prev === "split" ? "unified" : prev));
      }
    };
    syncViewport();
    mq.addEventListener("change", syncViewport);
    return () => mq.removeEventListener("change", syncViewport);
  }, []);

  // Sync initialCompareFrbr when URL changes (including when ?pembanding= is removed)
  React.useEffect(() => {
    const normalizedInitialCompare = initialCompareFrbr
      ? initialCompareFrbr.replace(/^\//, "").toLowerCase()
      : null;
    setSelectedCompareFrbr(normalizedInitialCompare);
    setCustomSwapOrder(null);
  }, [initialCompareFrbr]);

  const compareMetaMapRef = React.useRef(compareMetaMap);
  compareMetaMapRef.current = compareMetaMap;
  const workRef = React.useRef(work);
  workRef.current = work;

  // Auto-discover & fetch diff when entering Mode Perubahan
  React.useEffect(() => {
    if (pageMode !== "perubahan") return;

    const controller = new AbortController();
    const normCurrent = frbrPath.replace(/^\//, "").toLowerCase();

    let queryString: string;
    if (customSwapOrder && customSwapOrder.beforeFrbr !== customSwapOrder.afterFrbr) {
      const params = new URLSearchParams({
        before: customSwapOrder.beforeFrbr,
        after: customSwapOrder.afterFrbr,
      });
      queryString = params.toString();
    } else if (selectedCompareFrbr && selectedCompareFrbr !== normCurrent) {
      const currentMeta = workRef.current;
      const ordered = orderPairChronologically(
        normCurrent,
        {
          title: currentMeta?.title ?? null,
          year: currentMeta?.year ?? null,
          number: currentMeta?.number ?? null,
        },
        selectedCompareFrbr,
        compareMetaMapRef.current[selectedCompareFrbr] ?? null,
      );
      const params = new URLSearchParams({
        before: ordered.beforeFrbr,
        after: ordered.afterFrbr,
      });
      queryString = params.toString();
    } else {
      const params = new URLSearchParams({ discover: normCurrent });
      queryString = params.toString();
    }

    const applyLoadedDiffPayload = (payload: OfficialDiffApiResponse) => {
      if (payload.candidates && payload.candidates.length > 0) {
        setDiscoveredCandidates(payload.candidates);
        setCompareMetaMap((prev) => {
          const next = { ...prev };
          for (const c of payload.candidates) {
            next[c.frbr] = {
              title: c.title,
              year: c.year,
              amendmentOrder: c.amendmentOrder,
            };
          }
          return next;
        });
      }

      if (payload.state === "ready") {
        if (
          pinnedDiffUnitIdRef.current &&
          !payload.units.some((u) => u.id === pinnedDiffUnitIdRef.current)
        ) {
          pinnedDiffUnitIdRef.current = null;
        }
        setActiveDiffUnitId((prev) => {
          if (prev && payload.units.some((u) => u.id === prev)) return prev;
          const currentId = activeArticleIdRef.current;
          const currentArt = currentId
            ? articlesRef.current.find((a) => a.id === currentId) ?? null
            : null;
          if (currentArt) {
            const matched = payload.units.find(
              (u) =>
                normalizeArticleNumKey(u.articleNumber) ===
                normalizeArticleNumKey(currentArt.number),
            );
            if (matched) return matched.id;
          }
          return payload.units[0]?.id ?? null;
        });
      }
    };

    const isExplicitReload = lastHandledReloadNonceRef.current !== diffReloadNonce;
    lastHandledReloadNonceRef.current = diffReloadNonce;
    const cachedClientDiff = resolveClientDiffCacheHit(
      diffCacheRef.current,
      queryString,
      isExplicitReload,
    );
    if (cachedClientDiff) {
      setDiffState({ status: "loaded", data: cachedClientDiff, requestKey: queryString });
      applyLoadedDiffPayload(cachedClientDiff);
      return;
    }

    setDiffState({
      status: "loading",
      data: null,
      requestKey: queryString,
    });

    void (async () => {
      try {
        const res = await fetch(`/api/regulasi/diff?${queryString}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(errBody?.error ?? `HTTP ${res.status}`);
        }
        const payload = (await res.json()) as OfficialDiffApiResponse;
        if (controller.signal.aborted) return;

        storeClientDiffCacheEntry(diffCacheRef.current, queryString, payload);
        setDiffState({ status: "loaded", data: payload, requestKey: queryString });
        applyLoadedDiffPayload(payload);
      } catch (err) {
        if (controller.signal.aborted) return;
        setDiffState({
          status: "error",
          data: null,
          errorMessage:
            err instanceof Error && err.message
              ? err.message
              : "Gagal menyusun perbandingan versi peraturan.",
        });
      }
    })();

    return () => controller.abort();
  }, [
    customSwapOrder,
    diffReloadNonce,
    frbrPath,
    pageMode,
    selectedCompareFrbr,
  ]);

  const isCompareSearchActive =
    compareSearchOpen ||
    (pageMode === "perubahan" &&
      diffState.status !== "loading" &&
      diffState.data?.state === "unpaired");

  // Inline Pembanding Search backed by /api/discovery/search
  React.useEffect(() => {
    if (!isCompareSearchActive) return;
    const trimmed = compareSearchQuery.trim();
    if (trimmed.length < 2) {
      setCompareSearchResults([]);
      setCompareSearchError(null);
      setCompareSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCompareSearchLoading(true);
      setCompareSearchError(null);
      try {
        const params = new URLSearchParams({ q: trimmed, limit: "6" });
        const res = await fetch(`/api/discovery/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as {
          state?: "ready" | "busy" | "offline";
          results?: Array<{
            id?: string;
            title: string;
            kicker?: string;
            year: number | null;
            status?: string;
          }>;
        };
        if (controller.signal.aborted) return;
        if (payload.state === "busy") {
          setCompareSearchResults([]);
          setCompareSearchError(
            "Layanan pencarian sedang sibuk (rate limit). Silakan coba lagi sebentar.",
          );
          return;
        }
        if (payload.state === "offline") {
          setCompareSearchResults([]);
          setCompareSearchError(
            "Layanan pencarian sedang tidak tersedia. Silakan coba lagi sebentar.",
          );
          return;
        }
        const normCurrent = frbrPath.replace(/^\//, "").toLowerCase();
        const filtered = (payload.results ?? [])
          .filter((item): item is CompareSearchCandidate => {
            if (!item.id) return false;
            const cleanId = item.id.replace(/^\//, "").toLowerCase();
            return cleanId.startsWith("akn/id/") && cleanId !== normCurrent;
          })
          .map((item) => ({
            ...item,
            id: item.id.replace(/^\//, "").toLowerCase(),
          }));
        setCompareSearchResults(filtered);
      } catch (err) {
        if (controller.signal.aborted) return;
        setCompareSearchError("Gagal mencari regulasi pembanding.");
      } finally {
        if (!controller.signal.aborted) setCompareSearchLoading(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [compareSearchQuery, frbrPath, isCompareSearchActive]);

  const effectiveDiffViewMode: DiffViewMode =
    isNarrowViewport && diffViewMode === "split" ? "unified" : diffViewMode;
  const diffData = pageMode === "perubahan" && diffState.status !== "loading" ? diffState.data : null;
  const isDiffReady = Boolean(pageMode === "perubahan" && diffData?.state === "ready");
  const isDiffViewActive = Boolean(isDiffReady && effectiveDiffViewMode !== "original");

  const splitPairedLinesByUnitId = React.useMemo(() => {
    const map = new Map<string, ReturnType<typeof pairSplitDiffLines>>();
    if (diffData?.state !== "ready") return map;
    for (const unit of diffData.units) {
      map.set(unit.id, pairSplitDiffLines(unit.lines));
    }
    return map;
  }, [diffData]);

  const activeDiffUnit: OfficialDiffUnitPayload | null = React.useMemo(() => {
    if (!isDiffReady || diffData?.state !== "ready") return null;
    if (activeDiffUnitId) {
      const exact = diffData.units.find((u) => u.id === activeDiffUnitId);
      if (exact) return exact;
    }
    if (activeArticle) {
      const byNum = diffData.units.find(
        (u) =>
          normalizeArticleNumKey(u.articleNumber) ===
          normalizeArticleNumKey(activeArticle.number),
      );
      if (byNum) return byNum;
    }
    return diffData.units[0] ?? null;
  }, [activeArticle, activeDiffUnitId, diffData, isDiffReady]);

  const selectCompareCandidate = React.useCallback(
    (candidateFrbr: string, meta?: { title: string; year: number | null; amendmentOrder?: number }) => {
      const clean = candidateFrbr.replace(/^\//, "").toLowerCase();
      if (clean === frbrPath.replace(/^\//, "").toLowerCase()) return;
      if (meta) {
        setCompareMetaMap((prev) => ({ ...prev, [clean]: meta }));
      }
      setCustomSwapOrder(null);
      setSelectedCompareFrbr(clean);
      setCompareSearchOpen(false);
      setCompareSearchQuery("");
      setDiffViewMode((prev) => (prev === "original" ? "unified" : prev));
      if (typeof window !== "undefined") {
        const hash = window.location.hash;
        window.history.replaceState(
          null,
          "",
          `/pasal/${frbrPath}?pembanding=${encodeURIComponent(clean)}${hash}`,
        );
      }
    },
    [frbrPath],
  );

  const resetCompareCandidate = React.useCallback(() => {
    setSelectedCompareFrbr(null);
    setCustomSwapOrder(null);
    setCompareSearchOpen(false);
    setCompareSearchQuery("");
    if (typeof window !== "undefined") {
      const hash = window.location.hash;
      window.history.replaceState(null, "", `/pasal/${frbrPath}${hash}`);
    }
  }, [frbrPath]);

  const swapCompareDirection = React.useCallback(() => {
    if (diffData?.state !== "ready") return;
    setCustomSwapOrder({
      beforeFrbr: diffData.afterFrbr,
      afterFrbr: diffData.beforeFrbr,
    });
  }, [diffData]);

  // Sync notification state from localStorage for logged-in user
  React.useEffect(() => {
    if (!activeUserId) {
      setIsWatched(false);
      setIsSaved(false);
      return;
    }
    setIsWatched(readStoredNotifications(activeUserId).includes(frbrPath));
  }, [activeUserId, frbrPath]);

  // Progressive fetch of stub nodes from /api/regulasi/nodes
  const fetchRootNodes = React.useCallback(
    async (ids: string[]) => {
      if (!initialDoc) return false;
      const existingPromises: Promise<boolean>[] = [];
      const toFetch: string[] = [];

      for (const id of ids) {
        if (fetchedRef.current.has(id)) continue;
        const inflight = inFlightFetchesRef.current.get(id);
        if (inflight) {
          existingPromises.push(inflight);
        } else if (!loadingRef.current.has(id)) {
          toFetch.push(id);
        }
      }

      let newPromise: Promise<boolean> | null = null;
      if (toFetch.length > 0) {
        setLoadingNodeIds((prev) => {
          const next = new Set(prev);
          for (const id of toFetch) next.add(id);
          return next;
        });
        setFailedNodeIds((prev) => {
          const next = new Set(prev);
          for (const id of toFetch) next.delete(id);
          return next;
        });

        newPromise = (async () => {
          try {
            const query = new URLSearchParams({
              frbr: initialDoc.frbr,
              ids: toFetch.join(","),
            });
            const response = await fetch(`/api/regulasi/nodes?${query.toString()}`, {
              signal: AbortSignal.timeout((EXTRACTION_CEILING_S + 5) * 1000),
            });
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            const payload = (await response.json()) as { nodes?: OfficialNode[] };
            const incoming = payload.nodes ?? [];
            const returnedIds = new Set(incoming.map((node) => node.id));
            if (incoming.length > 0) {
              const byId = new Map(incoming.map((n) => [n.id, n]));
              setNodes((prev) => mergeFetchedNodes(prev, byId));
            }
            const resolvedIds: string[] = [];
            const missingIds: string[] = [];
            for (const id of toFetch) {
              if (returnedIds.has(id)) {
                resolvedIds.push(id);
                continue;
              }
              const existing = findNodeById(nodesRef.current, id);
              if (existing && !isStubRootNode(existing)) {
                resolvedIds.push(id);
              } else {
                missingIds.push(id);
              }
            }
            if (resolvedIds.length > 0) {
              setFetchedNodeIds((prev) => {
                const next = new Set(prev);
                for (const id of resolvedIds) next.add(id);
                return next;
              });
              setFailedLinkedAnchor((prev) =>
                prev && resolvedIds.includes(prev.rootId) ? null : prev,
              );
            }
            if (missingIds.length > 0) {
              setFailedNodeIds((prev) => {
                const next = new Set(prev);
                for (const id of missingIds) next.add(id);
                return next;
              });
              return false;
            }
            return true;
          } catch {
            setFailedNodeIds((prev) => {
              const next = new Set(prev);
              for (const id of toFetch) next.add(id);
              return next;
            });
            return false;
          } finally {
            for (const id of toFetch) inFlightFetchesRef.current.delete(id);
            setLoadingNodeIds((prev) => {
              const next = new Set(prev);
              for (const id of toFetch) next.delete(id);
              return next;
            });
          }
        })();

        for (const id of toFetch) {
          inFlightFetchesRef.current.set(id, newPromise);
        }
      }

      const waiters = newPromise ? [...existingPromises, newPromise] : existingPromises;
      if (waiters.length === 0) {
        return ids.length > 0 && ids.every((id) => fetchedRef.current.has(id));
      }
      const results = await Promise.all(waiters);
      return results.every(Boolean);
    },
    [initialDoc],
  );

  const handleLoadAll = React.useCallback(async () => {
    if (loadingAll || unloadedRootIds.length === 0) return;
    setLoadingAll(true);
    try {
      for (let i = 0; i < unloadedRootIds.length; i += LOAD_ALL_BATCH_SIZE) {
        const batch = unloadedRootIds.slice(i, i + LOAD_ALL_BATCH_SIZE);
        await fetchRootNodes(batch);
      }
    } finally {
      setLoadingAll(false);
    }
  }, [fetchRootNodes, loadingAll, unloadedRootIds]);

  // Progressive load on scroll via IntersectionObserver
  React.useEffect(() => {
    if (activeTab !== "isi" || unloadedRootIds.length === 0) return;
    const elements = Array.from(
      window.document.querySelectorAll<HTMLElement>("[data-stub-root-id]"),
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleIds = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => entry.target.getAttribute("data-stub-root-id"))
          .filter((id): id is string => Boolean(id))
          .filter((id) => !failedRef.current.has(id));
        if (visibleIds.length > 0) {
          void fetchRootNodes(visibleIds);
        }
      },
      { rootMargin: "500px 0px" },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [activeTab, fetchRootNodes, unloadedRootIds]);

  const scrollTargetIntoView = React.useCallback((targetId: string, instant = false) => {
    const el = window.document.getElementById(targetId);
    if (!el) return false;
    const reducedMotion =
      instant ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    el.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
    return true;
  }, []);

  // Fulfill pending jump after stub fetch / tab switch commits
  React.useEffect(() => {
    const pending = pendingJumpRef.current;
    if (!pending) return;
    if (articles.some((a) => a.id === pending.targetId)) {
      setActiveArticleId(pending.targetId);
    }
    if (activeTab !== "isi") return;
    const el = window.document.getElementById(pending.targetId);
    if (!el) return;
    pendingJumpRef.current = null;
    suppressScrollspyUntilRef.current = Math.max(
      suppressScrollspyUntilRef.current,
      Date.now() + 1200,
    );
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        scrollTargetIntoView(pending.targetId, pending.instant);
      });
    });
  }, [activeTab, articles, nodes, pembukaanOpen, penutupOpen, scrollTargetIntoView]);

  const jumpToAnchor = React.useCallback(
    async (rawAnchor: string, switchToIsi = true, instant = false) => {
      if (switchToIsi && activeTab !== "isi") {
        setActiveTab("isi");
      }

      const resolved = resolveAnchorTarget(rawAnchor, outline, nodesRef.current);
      const targetId = resolved?.targetId ?? rawAnchor.replace(/^#/, "");
      suppressScrollspyUntilRef.current = Date.now() + 1200;

      if (targetId === "pembukaan" || targetId === "menimbang" || targetId === "mengingat") {
        setPembukaanOpen(true);
      }
      if (targetId.endsWith("penutup")) {
        setPenutupOpen(true);
      }

      const isAlreadyLoadedArticle = articlesRef.current.some((a) => a.id === targetId);
      const isOutlineArticle = outline.some(
        (item) => item.id === targetId && item.kind === "article",
      );
      const isTargetArticle = isAlreadyLoadedArticle || isOutlineArticle;
      if (isTargetArticle) {
        setActiveArticleId(targetId);
        setActiveOutlineId(targetId);
      }

      const trackLinkedStatus = !switchToIsi || isTargetArticle;
      let fetchFailed = false;
      let didFetchStub = false;
      if (resolved?.rootId) {
        const hasStub = collectStubNodeIds(nodesRef.current).includes(resolved.rootId);
        if (hasStub) {
          didFetchStub = true;
          if (trackLinkedStatus) {
            setResolvingLinkedArticle(true);
            setFailedLinkedAnchor(null);
          }
          pendingJumpRef.current = { targetId, instant };
          suppressScrollspyUntilRef.current = Date.now() + 15000;
          const ok = await fetchRootNodes([resolved.rootId]);
          suppressScrollspyUntilRef.current = Date.now() + 1200;
          if (!ok) {
            fetchFailed = true;
            if (trackLinkedStatus) {
              setFailedLinkedAnchor({ rawAnchor, targetId, rootId: resolved.rootId });
            }
          } else {
            setFailedLinkedAnchor((prev) => (prev?.targetId === targetId ? null : prev));
          }
          if (trackLinkedStatus) {
            setResolvingLinkedArticle(false);
          }
        } else if (trackLinkedStatus) {
          setFailedLinkedAnchor(null);
        }
      } else if (trackLinkedStatus) {
        setFailedLinkedAnchor(null);
      }

      if (fetchFailed) {
        pendingJumpRef.current = null;
        return;
      }

      setActiveOutlineId(targetId);
      const isLoadedArticle = articlesRef.current.some((a) => a.id === targetId);
      if (isLoadedArticle || (didFetchStub && isOutlineArticle)) {
        setActiveArticleId(targetId);
      }
      pendingJumpRef.current = { targetId, instant };

      const nextHash = `#${targetId}`;
      if (typeof window !== "undefined" && window.location.hash.toLowerCase() !== nextHash.toLowerCase()) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}${nextHash}`,
        );
      }

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (scrollTargetIntoView(targetId, instant)) {
            pendingJumpRef.current = null;
          }
        });
      });
    },
    [activeTab, fetchRootNodes, outline, scrollTargetIntoView],
  );

  const jumpToAnchorRef = React.useRef(jumpToAnchor);
  jumpToAnchorRef.current = jumpToAnchor;

  const retryLinkedAnchor = React.useCallback(async () => {
    if (failedLinkedAnchor) {
      await jumpToAnchorRef.current(failedLinkedAnchor.rawAnchor, false, true);
      return;
    }
    if (activeArticleId) {
      await jumpToAnchorRef.current(`#${activeArticleId}`, false, true);
    }
  }, [activeArticleId, failedLinkedAnchor]);

  const retryDiscussionAnchor = React.useCallback(async () => {
    if (failedDiscussionAnchor) {
      await jumpToAnchorRef.current(failedDiscussionAnchor.rawAnchor, false, true);
      return;
    }
    if (discussionArticleId) {
      await jumpToAnchorRef.current(`#${discussionArticleId}`, false, true);
    }
  }, [discussionArticleId, failedDiscussionAnchor]);

  const activeArticleStore = React.useMemo(
    () => createActiveArticleStore(activeArticle?.id ?? null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  React.useEffect(() => {
    activeArticleStore.set(activeArticle?.id ?? null);
  }, [activeArticle?.id, activeArticleStore]);

  const handleTogglePenutup = React.useCallback(() => {
    setPenutupOpen((prev) => !prev);
  }, []);

  const handleJumpToAnchorFromNode = React.useCallback(
    (id: string) => {
      void jumpToAnchor(id, true);
    },
    [jumpToAnchor],
  );

  const handleLoadStub = React.useCallback(
    (id: string) => {
      void fetchRootNodes([id]);
    },
    [fetchRootNodes],
  );

  const jumpToArticleNumber = React.useCallback(
    (articleNumber: string) => {
      const clean = articleNumber.replace(/\s+/g, "").toUpperCase();
      const targetId = articleAnchorByNumber.get(clean) ?? `pasal-${clean.toLowerCase()}`;
      void jumpToAnchor(targetId, true);
    },
    [articleAnchorByNumber, jumpToAnchor],
  );

  // Sync initial URL hash (#pasal-N) on mount & bind initial draft target
  React.useEffect(() => {
    async function syncInitialLocation() {
      const rawHash = window.location.hash;
      const isSmallViewport =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        !window.matchMedia("(min-width: 1024px)").matches;

      if (rawHash) {
        const resolved = resolveAnchorTarget(rawHash, outline, nodesRef.current);
        const targetId = resolved?.targetId ?? rawHash.replace(/^#/, "");
        const isTargetArticle =
          articlesRef.current.some((a) => a.id === targetId) ||
          outline.some((item) => item.id === targetId && item.kind === "article");
        if (isTargetArticle) {
          setDraftTargetId(targetId);
          setDiscussionArticleId(targetId);
          setGraphArticleId(targetId);
          setActiveArticleId(targetId);
        } else {
          const firstId = articlesRef.current[0]?.id ?? null;
          setDraftTargetId(firstId);
          setDiscussionArticleId(firstId);
          setGraphArticleId(firstId);
        }
        setActiveOutlineId(targetId);
        await jumpToAnchorRef.current(rawHash, false, true);
      } else {
        const initialArticles = extractArticlesFromNodes(nodesRef.current);
        const firstId = initialArticles[0]?.id ?? null;
        setDraftTargetId(firstId);
        setDiscussionArticleId(firstId);
        setGraphArticleId(firstId);
      }
      setResolvingLinkedArticle(false);

      if (initialTab === "dampak" && isSmallViewport) {
        setMobileAnalysisOpen(true);
      }
    }

    void syncInitialLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lastSyncedOutlineRef = React.useRef<string | null>(activeOutlineId);
  React.useEffect(() => {
    if (typeof window === "undefined" || activeTab !== "isi" || !activeOutlineId) return;
    if (activeOutlineId === lastSyncedOutlineRef.current) return;
    lastSyncedOutlineRef.current = activeOutlineId;
    const timer = window.setTimeout(() => {
      if (Date.now() < suppressScrollspyUntilRef.current) return;
      const nextHash = `#${activeOutlineId}`;
      if (window.location.hash.toLowerCase() === nextHash.toLowerCase()) return;
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}${nextHash}`,
      );
    }, 300);
    return () => window.clearTimeout(timer);
  }, [activeOutlineId, activeTab]);

  React.useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash) {
        void jumpToAnchorRef.current(window.location.hash, true);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Position-based Scrollspy (O(log n) binary search on cached vertical offsets + ResizeObserver)
  React.useEffect(() => {
    if (activeTab !== "isi" || articles.length === 0) return;
    if (window.location.hash) {
      suppressScrollspyUntilRef.current = Math.max(
        suppressScrollspyUntilRef.current,
        Date.now() + 900,
      );
    }
    const articleEls = Array.from(
      window.document.querySelectorAll<HTMLElement>("[data-article-id]"),
    );
    if (articleEls.length === 0) return;

    interface OffsetEntry {
      id: string;
      el: HTMLElement;
      bottomDoc: number;
    }

    let offsets: OffsetEntry[] = [];
    const measureOffsets = () => {
      const scrollY = window.scrollY;
      offsets = articleEls
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const id = el.getAttribute("data-article-id") ?? "";
          return {
            id,
            el,
            height: rect.height,
            bottomDoc: rect.bottom + scrollY,
          };
        })
        .filter((entry) => Boolean(entry.id) && entry.height > 0)
        .map(({ id, el, bottomDoc }) => ({ id, el, bottomDoc }));
    };

    const findBottomCrossed = () => {
      if (offsets.length === 0) return null;
      const thresholdDoc = window.scrollY + 96;
      let lo = 0;
      let hi = offsets.length - 1;
      let ans = offsets.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (offsets[mid].bottomDoc > thresholdDoc) {
          ans = mid;
          hi = mid - 1;
        } else {
          lo = mid + 1;
        }
      }
      const candidate = offsets[ans];
      if (candidate && candidate.el.getBoundingClientRect().bottom <= 96) {
        measureOffsets();
        lo = 0;
        hi = offsets.length - 1;
        ans = offsets.length - 1;
        const freshThreshold = window.scrollY + 96;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (offsets[mid].bottomDoc > freshThreshold) {
            ans = mid;
            hi = mid - 1;
          } else {
            lo = mid + 1;
          }
        }
      }
      return offsets[ans]?.id ?? null;
    };

    const updateTopmostVisible = () => {
      if (Date.now() < suppressScrollspyUntilRef.current) return;
      const id = findBottomCrossed();
      if (id) {
        setActiveArticleId(id);
        setActiveOutlineId(id);
      }
    };

    measureOffsets();

    let resizeTimer = 0;
    const scheduleMeasure = () => {
      if (resizeTimer) return;
      resizeTimer = window.requestAnimationFrame(() => {
        resizeTimer = 0;
        measureOffsets();
      });
    };

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleMeasure) : null;
    if (resizeObserver && streamRef.current) {
      resizeObserver.observe(streamRef.current);
    }

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateTopmostVisible();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", scheduleMeasure, { passive: true });
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", scheduleMeasure);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (resizeTimer) window.cancelAnimationFrame(resizeTimer);
    };
  }, [activeTab, articles.length, diffViewMode, isDiffViewActive, pageMode, pembukaanOpen, penutupOpen, showOriginalMarkers, zoomIndex]);

  // Diff-unit Scrollspy when viewing Unified / Split diff
  React.useEffect(() => {
    if (activeTab !== "isi" || !isDiffViewActive || diffData?.state !== "ready") return;
    if (diffData.units.length === 0) return;

    const unitEls = Array.from(
      window.document.querySelectorAll<HTMLElement>("[data-diff-unit-id]"),
    );
    if (unitEls.length === 0) return;

    let offsets: Array<{ id: string; bottomDoc: number }> = [];
    const measureOffsets = () => {
      const scrollY = window.scrollY;
      offsets = unitEls
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const id = el.getAttribute("data-diff-unit-id") ?? "";
          return { id, height: rect.height, bottomDoc: rect.bottom + scrollY };
        })
        .filter((e) => Boolean(e.id) && e.height > 0)
        .map(({ id, bottomDoc }) => ({ id, bottomDoc }));
    };

    const updateVisibleDiffUnit = () => {
      if (
        !shouldApplyDiffScrollspy({
          now: Date.now(),
          suppressUntil: suppressScrollspyUntilRef.current,
          pinnedDiffUnitId: pinnedDiffUnitIdRef.current,
          isPointerInRightRail: isPointerInRightRailRef.current,
          sideRailInteractedUntil: sideRailInteractedUntilRef.current,
        })
      ) {
        return;
      }
      if (offsets.length === 0) return;
      const threshold = window.scrollY + 110;
      let lo = 0;
      let hi = offsets.length - 1;
      let ans = offsets.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (offsets[mid].bottomDoc > threshold) {
          ans = mid;
          hi = mid - 1;
        } else {
          lo = mid + 1;
        }
      }
      const matchedId = offsets[ans]?.id ?? null;
      if (matchedId) {
        setActiveDiffUnitId(matchedId);
        const unit = diffData.units.find((u) => u.id === matchedId);
        if (unit) {
          const targetAnchorId = articleAnchorByNumber.get(
            normalizeArticleNumKey(unit.articleNumber),
          );
          if (targetAnchorId) {
            setActiveArticleId(targetAnchorId);
            setActiveOutlineId(targetAnchorId);
          }
        }
      }
    };

    measureOffsets();
    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(measureOffsets) : null;
    if (resizeObserver && diffStreamRef.current) {
      resizeObserver.observe(diffStreamRef.current);
    }

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateVisibleDiffUnit();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measureOffsets, { passive: true });
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measureOffsets);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeTab, articleAnchorByNumber, diffData, diffViewMode, isDiffViewActive, zoomIndex]);

  const selectDiffUnit = React.useCallback(
    (unit: OfficialDiffUnitPayload) => {
      pinnedDiffUnitIdRef.current = unit.id;
      setActiveDiffUnitId(unit.id);
      const targetAnchorId = articleAnchorByNumber.get(
        normalizeArticleNumKey(unit.articleNumber),
      );
      if (targetAnchorId) {
        setActiveArticleId(targetAnchorId);
        setActiveOutlineId(targetAnchorId);
      }
    },
    [articleAnchorByNumber],
  );

  const clearDiffPinFromStream = React.useCallback(() => {
    if (Date.now() < suppressScrollspyUntilRef.current) return;
    if (isPointerInRightRailRef.current || Date.now() < sideRailInteractedUntilRef.current) return;
    pinnedDiffUnitIdRef.current = null;
  }, []);

  const jumpToDiffUnit = React.useCallback(
    (unit: OfficialDiffUnitPayload) => {
      selectDiffUnit(unit);
      suppressScrollspyUntilRef.current = Date.now() + 1200;
      const domId = diffViewMode === "split" ? `split-${unit.id}` : `diff-${unit.id}`;
      window.requestAnimationFrame(() => {
        scrollTargetIntoView(domId, false);
      });
    },
    [diffViewMode, scrollTargetIntoView, selectDiffUnit],
  );

  // AI Explain fetch for active article or diff unit + persona (triggered only by explicit user action)
  const normalizedFrbr = frbrPath.replace(/^\//, "").toLowerCase();
  const activeArticleRef = activeArticle
    ? `${normalizedFrbr}#${activeArticle.id.toLowerCase()}`
    : null;
  const discussionArticleRef = discussionArticle
    ? `${normalizedFrbr}#${discussionArticle.id.toLowerCase()}`
    : null;

  const isUsingDiffSidebar = Boolean(pageMode === "perubahan" && isDiffViewActive && activeDiffUnit);
  const sidebarDiffStatus =
    isUsingDiffSidebar && activeDiffUnit ? activeDiffUnit.status : undefined;
  const sidebarPrimaryRef = isUsingDiffSidebar && activeDiffUnit
    ? activeDiffUnit.status === "deleted"
      ? activeDiffUnit.beforeRef
      : (activeDiffUnit.afterRef ?? activeDiffUnit.beforeRef)
    : activeArticleRef;
  const sidebarBeforeRef =
    isUsingDiffSidebar &&
    activeDiffUnit &&
    activeDiffUnit.status === "modified" &&
    activeDiffUnit.afterRef &&
    activeDiffUnit.beforeRef
      ? activeDiffUnit.beforeRef
      : undefined;
  const sidebarOpponentFrbr =
    isUsingDiffSidebar && diffData?.state === "ready" && activeDiffUnit
      ? activeDiffUnit.status === "added"
        ? diffData.beforeFrbr
        : activeDiffUnit.status === "deleted"
          ? diffData.afterFrbr
          : undefined
      : undefined;
  const sidebarBeforeVersion =
    isUsingDiffSidebar && diffData?.state === "ready" ? diffData.beforeWork.shortCode : undefined;
  const sidebarAfterVersion =
    isUsingDiffSidebar && diffData?.state === "ready" ? diffData.afterWork.shortCode : undefined;
  const sidebarArticleLabel = isUsingDiffSidebar && activeDiffUnit
    ? activeDiffUnit.label
    : activeArticle
      ? `Pasal ${activeArticle.number}`
      : null;
  const sidebarRisks = isUsingDiffSidebar && activeDiffUnit
    ? activeDiffUnit.riskFlags
    : activeRisks;

  const isValidExportRef = Boolean(
    sidebarPrimaryRef &&
      articleRefPattern.test(sidebarPrimaryRef) &&
      (!sidebarBeforeRef || articleRefPattern.test(sidebarBeforeRef)),
  );
  const activeExplainScopeKey = sidebarPrimaryRef
    ? `${sidebarDiffStatus ?? "single"}:${sidebarBeforeRef ?? ""}:${sidebarOpponentFrbr ?? ""}:${sidebarPrimaryRef}`
    : null;
  const currentExplainKey = activeExplainScopeKey
    ? `${activeExplainScopeKey}:${selectedPersona}`
    : null;
  const activeExplainData = currentExplainKey ? impactCache[currentExplainKey] : undefined;

  const fetchExplain = React.useCallback(
    async (
      target:
        | { kind: "article"; article: FlattenedOfficialArticle }
        | { kind: "diff"; unit: OfficialDiffUnitPayload },
      persona: PersonaKey,
      force = false,
    ) => {
      const diffStatus = target.kind === "diff" ? target.unit.status : undefined;
      const ref =
        target.kind === "diff"
          ? target.unit.status === "deleted"
            ? target.unit.beforeRef
            : (target.unit.afterRef ?? target.unit.beforeRef)
          : `${normalizedFrbr}#${target.article.id.toLowerCase()}`;
      if (!ref) return;
      const beforeRef =
        target.kind === "diff" &&
        target.unit.status === "modified" &&
        target.unit.afterRef &&
        target.unit.beforeRef
          ? target.unit.beforeRef
          : undefined;
      const opponentFrbr =
        target.kind === "diff" && diffData?.state === "ready"
          ? target.unit.status === "added"
            ? diffData.beforeFrbr
            : target.unit.status === "deleted"
              ? diffData.afterFrbr
              : undefined
          : undefined;
      const beforeVersion =
        target.kind === "diff" && diffData?.state === "ready"
          ? diffData.beforeWork.shortCode
          : undefined;
      const afterVersion =
        target.kind === "diff" && diffData?.state === "ready"
          ? diffData.afterWork.shortCode
          : undefined;

      const scopeKey = `${diffStatus ?? "single"}:${beforeRef ?? ""}:${opponentFrbr ?? ""}:${ref}`;
      const key = `${scopeKey}:${persona}`;
      const existingController = explainControllersRef.current.get(key);
      if (existingController && !force) {
        return;
      }
      if (!force && impactCacheRef.current[key]) {
        return;
      }

      setRequestedExplainRefs((prev) => {
        if (prev.has(scopeKey)) return prev;
        const next = new Set(prev);
        next.add(scopeKey);
        return next;
      });

      const buildFallback = () =>
        target.kind === "diff"
          ? buildDiffDeterministicFallback(target.unit, persona)
          : buildDeterministicFallback(
              target.article,
              persona,
              risksByNodeId.get(target.article.id) ?? [],
            );

      const isValidRef =
        articleRefPattern.test(ref) && (!beforeRef || articleRefPattern.test(beforeRef));
      if (!isValidRef) {
        setImpactCache((prev) => ({ ...prev, [key]: buildFallback() }));
        return;
      }

      if (existingController) {
        existingController.abort();
        explainControllersRef.current.delete(key);
      }
      const controller = new AbortController();
      explainControllersRef.current.set(key, controller);

      const requestBody =
        target.kind === "diff"
          ? buildDiffExplainRequestBody({
              articleRef: ref,
              beforeRef,
              diffStatus,
              persona,
              diffData,
            })
          : { articleRef: ref, persona };

      setImpactLoadingKeys((prev) => ({ ...prev, [key]: true }));
      try {
        const response = await fetch("/api/ai/explain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const payload = (await response.json()) as ExplainResponse;
        setImpactCache((prev) => ({ ...prev, [key]: payload }));
        setImpactErrorKeys((prev) => {
          if (!prev[key]) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
        if (explainControllersRef.current.get(key) === controller) {
          explainControllersRef.current.delete(key);
          setImpactLoadingKeys((prev) => {
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          if (explainControllersRef.current.get(key) === controller) {
            explainControllersRef.current.delete(key);
            setImpactLoadingKeys((prev) => {
              if (!prev[key]) return prev;
              const next = { ...prev };
              delete next[key];
              return next;
            });
          }
          return;
        }
        if (explainControllersRef.current.get(key) === controller) {
          explainControllersRef.current.delete(key);
          setImpactLoadingKeys((prev) => {
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }
        setImpactErrorKeys((prev) => ({ ...prev, [key]: true }));
        setImpactCache((prev) => ({ ...prev, [key]: buildFallback() }));
      }
    },
    [diffData, normalizedFrbr, risksByNodeId],
  );

  React.useEffect(() => {
    const controllers = explainControllersRef.current;
    return () => {
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
    };
  }, []);

  // Save / Collection & Chat actions
  const currentReturnUrl = React.useCallback(() => {
    if (typeof window !== "undefined") {
      return `${window.location.pathname}${window.location.search}${window.location.hash}`;
    }
    return pageMode === "baca" ? `/pasal/${frbrPath}?mode=baca` : `/pasal/${frbrPath}`;
  }, [frbrPath, pageMode]);

  const performSaveToCollection = React.useCallback(async () => {
    if (!activeUserId) {
      setLoginPrompt("save");
      return;
    }
    if (savingCollection) return;

    setSavingCollection(true);
    setCollectionError(null);
    try {
      if (!isSaved) {
        const response = await fetch("/api/collection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "regulation",
            frbr: frbrPath,
            title: title.slice(0, 200),
            subtitle: shortCode.slice(0, 300),
          }),
        });
        if (response.status === 401) {
          setLoginPrompt("save");
          return;
        }
        if (!response.ok) {
          setCollectionError("Gagal menyimpan ke koleksi. Silakan coba lagi.");
          return;
        }
        const item = (await response.json()) as { id?: string };
        if (item.id) setSavedItemId(item.id);
        setIsSaved(true);
        showToast("Disimpan ke koleksi");
      } else {
        let targetId = savedItemId;
        if (!targetId) {
          const listRes = await fetch("/api/collection?kind=regulation");
          if (listRes.status === 401) {
            setLoginPrompt("save");
            return;
          }
          if (!listRes.ok) {
            setCollectionError("Gagal memeriksa status koleksi. Silakan coba lagi.");
            return;
          }
          const payload = (await listRes.json()) as {
            items?: Array<{ id: string; frbr?: string }>;
          };
          const targetFrbr = "/" + frbrPath.replace(/^\//, "").toLowerCase();
          targetId =
            payload.items?.find((item) => item.frbr?.toLowerCase() === targetFrbr)?.id ?? null;
        }
        if (!targetId) {
          setCollectionError("Item koleksi tidak ditemukan untuk dihapus.");
          return;
        }
        const delRes = await fetch(`/api/collection/${targetId}`, { method: "DELETE" });
        if (delRes.status === 401) {
          setLoginPrompt("save");
          return;
        }
        if (!delRes.ok) {
          setCollectionError("Gagal menghapus dari koleksi. Silakan coba lagi.");
          return;
        }
        setSavedItemId(null);
        setIsSaved(false);
        showToast("Dihapus dari koleksi");
      }
    } catch {
      setCollectionError("Koneksi terganggu saat memperbarui koleksi. Silakan coba lagi.");
    } finally {
      setSavingCollection(false);
    }
  }, [activeUserId, frbrPath, isSaved, savedItemId, savingCollection, shortCode, showToast, title]);

  const startAssistantChat = React.useCallback(
    async (
      nodeId: string,
      chatTitle: string,
      context: { kind: "article"; ref: string; selectedText: string },
    ) => {
      const returnUrl = currentReturnUrl();
      if (!activeUserId) {
        savePendingIntent({ kind: "start_chat", title: chatTitle, context, returnUrl });
        setLoginPrompt("juris");
        return;
      }

      setStartingChatNodeId(nodeId);
      setChatError(null);
      try {
        const response = await fetch("/api/chat/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: chatTitle, context }),
        });
        if (response.status === 401) {
          savePendingIntent({ kind: "start_chat", title: chatTitle, context, returnUrl });
          setStartingChatNodeId(null);
          setLoginPrompt("juris");
          return;
        }
        if (!response.ok) {
          setChatError("Sesi asisten gagal dibuat. Teks pasal tetap bisa dibaca, silakan coba lagi.");
          setStartingChatNodeId(null);
          return;
        }
        const created = (await response.json()) as ChatSession;
        router.push(`/asisten/${created.id}`);
      } catch {
        setChatError("Koneksi terganggu saat membuka asisten. Silakan coba lagi.");
        setStartingChatNodeId(null);
      }
    },
    [activeUserId, currentReturnUrl, router],
  );

  const handleAskJuris = React.useCallback(
    (articleNumber: string, nodeId: string, text: string) => {
      if (startingChatNodeId) return;
      const normalizedArticle = text.replace(/\s+/g, " ").trim();
      const rawSelection =
        typeof window !== "undefined"
          ? window.getSelection()?.toString().replace(/\s+/g, " ").trim() ?? ""
          : "";
      const selectedText =
        rawSelection && normalizedArticle.includes(rawSelection)
          ? rawSelection
          : normalizedArticle;
      if (!selectedText) return;

      const ref = `${normalizedFrbr}#${nodeId.toLowerCase()}`;
      const chatTitle = `${title} — Pasal ${articleNumber}`.slice(0, 200);
      void startAssistantChat(nodeId, chatTitle, {
        kind: "article",
        ref,
        selectedText,
      });
    },
    [normalizedFrbr, startAssistantChat, startingChatNodeId, title],
  );

  const writeClipboardText = React.useCallback(
    async (text: string, errorMessage: string): Promise<boolean> => {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        setClipboardError(errorMessage);
        return false;
      }
      try {
        await navigator.clipboard.writeText(text);
        setClipboardError(null);
        return true;
      } catch {
        setClipboardError(errorMessage);
        return false;
      }
    },
    [],
  );

  const handleCopyLink = React.useCallback(
    async (nodeId: string): Promise<boolean> => {
      if (typeof window === "undefined") return false;
      const modeQuery = pageMode === "baca" ? "?mode=baca" : "";
      const nextUrl = `/pasal/${frbrPath}${modeQuery}#${nodeId}`;
      const fullUrl = `${window.location.origin}${nextUrl}`;
      window.history.replaceState(null, "", nextUrl);
      setActiveOutlineId(nodeId);
      const ok = await writeClipboardText(
        fullUrl,
        "Gagal menyalin otomatis. Salin tautan secara manual.",
      );
      if (ok) showToast("Tautan pasal disalin");
      return ok;
    },
    [frbrPath, pageMode, showToast, writeClipboardText],
  );

  const handleCopyText = React.useCallback(
    async (payload: string) => {
      const ok = await writeClipboardText(
        payload,
        "Gagal menyalin otomatis. Salin teks secara manual.",
      );
      if (ok) showToast("Teks pasal disalin");
      return ok;
    },
    [showToast, writeClipboardText],
  );

  React.useEffect(() => {
    if (!hasActiveDiscussionDraft) {
      setPendingDiscussionSwitchId(null);
    }
  }, [hasActiveDiscussionDraft]);

  const applyDiscussionArticleChange = React.useCallback((nextId: string) => {
    setPendingDiscussionSwitchId(null);
    setActiveInitialDraft(undefined);
    setHasActiveDiscussionDraft(false);
    setFailedLinkedAnchor(null);
    setResolvingLinkedArticle(false);
    setDiscussionArticleId(nextId);
    setActiveArticleId(nextId);
    setActiveOutlineId(nextId);
    pendingJumpRef.current = { targetId: nextId, instant: true };
    suppressScrollspyUntilRef.current = Date.now() + 1200;
    if (typeof window !== "undefined") {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}#${nextId}`,
      );
    }
  }, []);

  const openDiscussionTab = React.useCallback(() => {
    setDiscussionMounted(true);
    if (!hasActiveDiscussionDraft && activeArticleId) {
      setDiscussionArticleId(activeArticleId);
      if (failedLinkedAnchor && failedLinkedAnchor.targetId !== activeArticleId) {
        setFailedLinkedAnchor(null);
      }
    }
    setActiveTab("diskusi");
  }, [activeArticleId, failedLinkedAnchor, hasActiveDiscussionDraft]);

  const openRelatedTab = React.useCallback(
    (scrollToTop = false) => {
      if (activeArticle) {
        setGraphArticleId(activeArticle.id);
      } else if (activeArticleId) {
        setGraphArticleId(activeArticleId);
      }
      setActiveTab("terkait");
      if (scrollToTop && typeof window !== "undefined") {
        window.requestAnimationFrame(() => {
          const reducedMotion =
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
        });
      }
    },
    [activeArticle, activeArticleId],
  );

  const handleToggleNotification = React.useCallback(() => {
    if (!activeUserId) {
      setLoginPrompt("notify");
      return;
    }
    const current = readStoredNotifications(activeUserId);
    const exists = current.includes(frbrPath);
    const next = exists ? current.filter((id) => id !== frbrPath) : [...current, frbrPath];
    writeStoredNotifications(activeUserId, next);
    setIsWatched(!exists);
    showToast(exists ? "Notifikasi peraturan dinonaktifkan" : "Notifikasi peraturan diaktifkan");
  }, [activeUserId, frbrPath, showToast]);

  // Resume pending intent after returning from /masuk
  React.useEffect(() => {
    if (!activeUserId || resumedRef.current) return;
    const pending = readPendingIntent();
    if (!pending) return;

    if (
      pending.kind === "save_regulation" &&
      pending.frbr.replace(/^\//, "").toLowerCase() === normalizedFrbr
    ) {
      resumedRef.current = true;
      clearPendingIntent();
      void (async () => {
        setSavingCollection(true);
        setCollectionError(null);
        try {
          const res = await fetch("/api/collection", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: "regulation",
              frbr: frbrPath,
              title: title.slice(0, 200),
              subtitle: shortCode.slice(0, 300),
            }),
          });
          if (!res.ok) {
            setCollectionError("Gagal menyimpan ke koleksi setelah masuk. Silakan coba lagi.");
            return;
          }
          const item = (await res.json()) as { id?: string };
          if (item.id) setSavedItemId(item.id);
          setIsSaved(true);
          showToast("Disimpan ke koleksi");
        } catch {
          setCollectionError("Koneksi terganggu saat menyimpan ke koleksi.");
        } finally {
          setSavingCollection(false);
        }
      })();
    } else if (
      pending.kind === "enable_notification" &&
      pending.regulationId.replace(/^\//, "").toLowerCase() === normalizedFrbr
    ) {
      resumedRef.current = true;
      clearPendingIntent();
      const current = readStoredNotifications(activeUserId);
      const next = current.includes(frbrPath) ? current : [...current, frbrPath];
      writeStoredNotifications(activeUserId, next);
      setIsWatched(true);
      showToast("Notifikasi peraturan diaktifkan");
    } else if (
      pending.kind === "start_chat" &&
      pending.context.kind === "article" &&
      "ref" in pending.context &&
      pending.context.ref.startsWith(`${normalizedFrbr}#`)
    ) {
      resumedRef.current = true;
      clearPendingIntent();
      void startAssistantChat("resumed", pending.title, {
        kind: "article",
        ref: pending.context.ref,
        selectedText: pending.context.selectedText,
      });
    }
  }, [activeUserId, frbrPath, normalizedFrbr, shortCode, showToast, startAssistantChat, title]);

  const dismissLoginPrompt = React.useCallback(() => {
    if (loginPrompt === "juris") {
      clearPendingIntent();
    }
    setLoginPrompt(null);
  }, [loginPrompt]);

  // Accessible mobile drawers (focus trap, inert background, focus restore, Escape, scroll lock)
  useAccessibleDialog(
    mobileTocOpen,
    tocDialogRef,
    tocCloseBtnRef,
    backgroundContentRef,
    () => setMobileTocOpen(false),
  );

  useAccessibleDialog(
    mobileAnalysisOpen,
    analysisDialogRef,
    analysisCloseBtnRef,
    backgroundContentRef,
    () => setMobileAnalysisOpen(false),
  );

  // Close mobile drawers & release scroll lock when resizing to desktop (>= 1024px)
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const handleViewportChange = (matches: boolean) => {
      if (matches) {
        setMobileTocOpen(false);
        setMobileAnalysisOpen(false);
      }
    };
    handleViewportChange(mq.matches);
    const onChange = (event: MediaQueryListEvent) => handleViewportChange(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const handleCompareDraftClick = React.useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (!isLoggedIn) {
        event.preventDefault();
        setLoginPrompt("compare");
      }
    },
    [isLoggedIn],
  );

  // Saves the pending intent; LoginPromptModal's link then navigates to /masuk.
  // "juris" intent was saved before the prompt opened, so it must not be cleared here.
  const handleConfirmLogin = () => {
    const returnUrl = currentReturnUrl();
    if (loginPrompt === "save") {
      savePendingIntent({
        kind: "save_regulation",
        frbr: frbrPath,
        title,
        subtitle: shortCode,
        returnUrl,
      });
    } else if (loginPrompt === "notify") {
      savePendingIntent({
        kind: "enable_notification",
        regulationId: frbrPath,
        regulationTitle: title,
        returnUrl,
      });
    }
    setLoginPrompt(null);
  };

  const loginPromptContent = loginPrompt ? getLoginPromptContent(loginPrompt, title) : null;
  const loginPromptHref = loginPrompt
    ? `/masuk?callbackURL=${encodeURIComponent(
        loginPrompt === "compare" ? "/bandingkan" : currentReturnUrl(),
      )}`
    : "/masuk";

  // Build Konteks 1 outline tree (grouping consecutive considering/observing as Pembukaan)
  const outlineTree = React.useMemo(() => {
    const rawTree = buildOutlineTree(outline);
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

  const hasRiskOutlineItems = riskArticleCount > 0;
  const normalizedTreeQuery = treeQuery.trim().toLowerCase();
  const isTreeFiltering = normalizedTreeQuery.length > 0 || outlineRiskOnly;
  const filteredTree = React.useMemo(() => {
    if (!isTreeFiltering) return outlineTree;
    return outlineTree.filter((node) =>
      treeMatchesFilter(
        node,
        normalizedTreeQuery,
        outlineRiskOnly,
        risksByNodeId,
      ),
    );
  }, [
    isTreeFiltering,
    normalizedTreeQuery,
    outlineRiskOnly,
    outlineTree,
    risksByNodeId,
  ]);

  const toggleChapterCollapsed = (chapterId: string) => {
    setCollapsedChapters((prev) => ({ ...prev, [chapterId]: !prev[chapterId] }));
  };

  const renderTreeNodes = (
    items: OutlineTreeItem[],
    onSelectAnchor: (id: string) => void,
    depth = 0,
    ancestorMatched = false,
  ): React.ReactNode =>
    items.map((node) => {
      const effectiveQuery = ancestorMatched ? "" : normalizedTreeQuery;
      if (
        isTreeFiltering &&
        !treeMatchesFilter(
          node,
          effectiveQuery,
          outlineRiskOnly,
          risksByNodeId,
        )
      ) {
        return null;
      }

      const displayLabel =
        node.item.label ?? OUTLINE_FALLBACK_LABELS[node.item.kind] ?? node.item.id;
      const isChapter = node.item.kind === "chapter";
      const hasChildren = node.children.length > 0;
      const isActive = activeOutlineId === node.item.id;
      const riskCount = risksByNodeId.get(node.item.id)?.length ?? 0;
      const isAmended = amendmentArticleIds.has(node.item.id);
      const showAmendedBadge = !outlineRiskOnly && isAmended;

      if (hasChildren || isChapter) {
        const isCollapsed = isTreeFiltering ? false : Boolean(collapsedChapters[node.item.id]);
        const isExpandedAll = Boolean(expandedChapters[node.item.id]) || isTreeFiltering;
        const nextAncestorMatched =
          ancestorMatched ||
          (normalizedTreeQuery.length > 0 && nodeSelfMatchesQuery(node, normalizedTreeQuery));
        const childEffectiveQuery = nextAncestorMatched ? "" : normalizedTreeQuery;
        const matchingChildren = isTreeFiltering
          ? node.children.filter((child) =>
              treeMatchesFilter(
                child,
                childEffectiveQuery,
                outlineRiskOnly,
                risksByNodeId,
              ),
            )
          : node.children;
        const visibleChildren = isExpandedAll
          ? matchingChildren
          : matchingChildren.slice(0, CHAPTER_PREVIEW_LIMIT);
        const hiddenCount = Math.max(0, matchingChildren.length - visibleChildren.length);

        return (
          <li key={node.item.id} className={styles.chapterGroup}>
            <div className={styles.chapterRow}>
              <button
                type="button"
                className={styles.chapterToggleBtn}
                aria-expanded={!isCollapsed}
                aria-label={`${isCollapsed ? "Bentangkan" : "Ciutkan"} ${displayLabel}`}
                onClick={() => toggleChapterCollapsed(node.item.id)}
              >
                <ChevronDown
                  size={12}
                  aria-hidden="true"
                  className={isCollapsed ? styles.chevronCollapsed : undefined}
                />
              </button>
              <button
                type="button"
                className={`${styles.chapterNavBtn} ${isActive ? styles.articleItemActive : ""}`}
                onClick={() => onSelectAnchor(node.item.id)}
              >
                <span className="truncate">
                  {node.item.heading ? `${displayLabel} — ${node.item.heading}` : displayLabel}
                </span>
                {pageMode === "perubahan" && (riskCount > 0 || showAmendedBadge) ? (
                  <span className={styles.articleDiffMeta}>
                    {riskCount > 0 && (
                      <span className={styles.riskCount} title="Perlu Diwaspadai">
                        <span className={`${styles.dot} ${styles.dotRisk}`} aria-hidden="true" />
                        {riskCount}
                        <span className="sr-only"> catatan Perlu Diwaspadai</span>
                      </span>
                    )}
                    {showAmendedBadge && (
                      <span title="Ketentuan perubahan">
                        <span className={`${styles.dot} ${styles.dotMod}`} aria-hidden="true" />
                        <span className="sr-only">Ketentuan perubahan</span>
                      </span>
                    )}
                  </span>
                ) : null}
              </button>
            </div>

            {!isCollapsed && visibleChildren.length > 0 && (
              <ul className={depth === 0 ? styles.articleList : styles.treeNestedList}>
                {renderTreeNodes(visibleChildren, onSelectAnchor, depth + 1, nextAncestorMatched)}
                {hiddenCount > 0 && (
                  <li>
                    <button
                      type="button"
                      className={styles.treeMoreBtn}
                      onClick={() =>
                        setExpandedChapters((prev) => ({ ...prev, [node.item.id]: true }))
                      }
                    >
                      +{hiddenCount} bagian lainnya
                    </button>
                  </li>
                )}
              </ul>
            )}
          </li>
        );
      }

      return (
        <li key={node.item.id}>
          <button
            type="button"
            className={`${styles.articleItem} ${isActive ? styles.articleItemActive : ""}`}
            onClick={() => onSelectAnchor(node.item.id)}
          >
            <span className={styles.articleLabel}>
              {node.item.heading ? `${displayLabel} · ${node.item.heading}` : displayLabel}
            </span>
            {pageMode === "perubahan" && (riskCount > 0 || showAmendedBadge) ? (
              <span className={styles.articleDiffMeta}>
                {riskCount > 0 && (
                  <span className={styles.riskCount} title="Perlu Diwaspadai">
                    <span className={`${styles.dot} ${styles.dotRisk}`} aria-hidden="true" />
                    {riskCount}
                    <span className="sr-only"> catatan Perlu Diwaspadai</span>
                  </span>
                )}
                {showAmendedBadge && (
                  <span title="Ketentuan perubahan">
                    <span className={`${styles.dot} ${styles.dotMod}`} aria-hidden="true" />
                    <span className="sr-only">Ketentuan perubahan</span>
                  </span>
                )}
              </span>
            ) : null}
          </button>
        </li>
      );
    });

  // Group consecutive considering & observing root nodes into collapsible Pembukaan
  const streamBlocks = React.useMemo(() => {
    const result: Array<
      | { type: "pembukaan"; items: OfficialNode[] }
      | { type: "node"; node: OfficialNode }
    > = [];
    let pembukaanBuffer: OfficialNode[] = [];

    for (const node of nodes) {
      if (node.kind === "considering" || node.kind === "observing") {
        pembukaanBuffer.push(node);
      } else {
        if (pembukaanBuffer.length > 0) {
          result.push({ type: "pembukaan", items: pembukaanBuffer });
          pembukaanBuffer = [];
        }
        result.push({ type: "node", node });
      }
    }
    if (pembukaanBuffer.length > 0) {
      result.push({ type: "pembukaan", items: pembukaanBuffer });
    }
    return result;
  }, [nodes]);

  const explainStatusLabel = activeExplainData
    ? getExplainStatusLabel(activeExplainData.mode)
    : null;

  const renderTreeSearchControls = (inputId: string) => (
    <div className={styles.treeSearchWrap}>
      <Search size={13} aria-hidden="true" />
      <label htmlFor={inputId} className="sr-only">
        Cari pasal atau bab
      </label>
      <input
        id={inputId}
        type="search"
        value={treeQuery}
        onChange={(event) => setTreeQuery(event.target.value)}
        placeholder="Cari pasal atau bab..."
        aria-label="Cari pasal atau bab"
        className={styles.treeSearchInput}
      />
      {treeQuery ? (
        <button
          type="button"
          aria-label="Hapus pencarian pasal"
          onClick={() => setTreeQuery("")}
          className={styles.treeSearchClear}
        >
          <X size={12} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );

  const diffUnits = React.useMemo(
    () => (diffData?.state === "ready" ? diffData.units : []),
    [diffData],
  );
  const filteredDiffUnits = React.useMemo(() => {
    return diffUnits.filter((unit) => {
      if (outlineRiskOnly && unit.riskFlags.length === 0) return false;
      if (!normalizedTreeQuery) return true;
      const hay = `${unit.label} ${unit.chapter ?? ""} ${unit.status}`.toLowerCase();
      return hay.includes(normalizedTreeQuery);
    });
  }, [diffUnits, normalizedTreeQuery, outlineRiskOnly]);

  const diffFilterRiskCount =
    diffData?.state === "ready" ? diffData.summary.riskyUnitCount : riskArticleCount;
  const hasFilterItems = isDiffViewActive ? diffFilterRiskCount > 0 : hasRiskOutlineItems;

  const renderOutlineFilterControls = () =>
    hasFilterItems ? (
      <div className={styles.outlineFilterRow} role="group" aria-label="Filter daftar pasal">
        <button
          type="button"
          aria-pressed={!outlineRiskOnly}
          onClick={() => setOutlineRiskOnly(false)}
          className={`${styles.outlineFilterPill} ${
            !outlineRiskOnly ? styles.outlineFilterPillActive : ""
          }`}
        >
          {isDiffViewActive && diffData?.state === "ready"
            ? `Semua (${diffData.units.length})`
            : "Semua"}
        </button>
        <button
          type="button"
          aria-pressed={outlineRiskOnly}
          onClick={() => setOutlineRiskOnly(true)}
          className={`${styles.outlineFilterPill} ${
            outlineRiskOnly ? styles.outlineFilterPillActive : ""
          }`}
        >
          <AlertTriangle size={11} aria-hidden="true" />
          <span>{`Perlu Diwaspadai (${diffFilterRiskCount})`}</span>
        </button>
      </div>
    ) : null;

  const renderDiffTreeItems = (onCloseMobile?: () => void) =>
    filteredDiffUnits.map((unit) => {
      const isActive = activeDiffUnit?.id === unit.id;
      const statusDot =
        unit.status === "added"
          ? styles.dotAdd
          : unit.status === "deleted"
            ? styles.dotDel
            : styles.dotMod;
      const statusLabel =
        unit.status === "added"
          ? "Pasal ditambah"
          : unit.status === "deleted"
            ? "Pasal dihapus"
            : "Pasal diubah";

      return (
        <li key={unit.id}>
          <button
            type="button"
            className={`${styles.articleItem} ${isActive ? styles.articleItemActive : ""}`}
            onClick={() => {
              onCloseMobile?.();
              jumpToDiffUnit(unit);
            }}
          >
            <span className={styles.articleLabel}>{unit.label}</span>
            <span className={styles.articleDiffMeta}>
              {unit.riskFlags.length > 0 && (
                <span className={styles.riskCount} title="Perlu Diwaspadai">
                  <span className={`${styles.dot} ${styles.dotRisk}`} aria-hidden="true" />
                  {unit.riskFlags.length}
                  <span className="sr-only"> catatan Perlu Diwaspadai</span>
                </span>
              )}
              {unit.addedLines > 0 && <span className={styles.statAdd}>+{unit.addedLines}</span>}
              {unit.removedLines > 0 && <span className={styles.statDel}>-{unit.removedLines}</span>}
              <span title={statusLabel}>
                <span className={`${styles.dot} ${statusDot}`} aria-hidden="true" />
                <span className="sr-only">{statusLabel}</span>
              </span>
            </span>
          </button>
        </li>
      );
    });

  const pendingPasalLabel = pendingArticleNumber ? `Pasal ${pendingArticleNumber}` : "Pasal tertaut";
  const discussionPendingLabel = discussionPendingNumber
    ? `Pasal ${discussionPendingNumber}`
    : "pasal tertaut";

  const renderPendingArticleStatus = () => {
    if (isWaitingForLinkedArticle) {
      return (
        <div className={styles.personaStatusBox} role="status">
          <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          <span>Memuat {pendingPasalLabel}...</span>
        </div>
      );
    }
    if (isTargetArticleFailed || isTargetArticleUnloaded) {
      return (
        <div className={styles.personaStatusBox} role="alert">
          <span>
            {isTargetArticleFailed
              ? `Gagal memuat ${pendingPasalLabel}.`
              : `${pendingPasalLabel} belum termuat.`}
          </span>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => void retryLinkedAnchor()}
          >
            <RotateCw size={12} aria-hidden="true" />
            <span>{isTargetArticleFailed ? "Coba lagi" : `Muat ${pendingPasalLabel}`}</span>
          </button>
        </div>
      );
    }
    return null;
  };

  const activeExplainTarget =
    isUsingDiffSidebar && activeDiffUnit
      ? ({ kind: "diff", unit: activeDiffUnit } as const)
      : activeArticle
        ? ({ kind: "article", article: activeArticle } as const)
        : null;

  const renderImpactCard = () =>
    activeExplainTarget && sidebarArticleLabel ? (
      <section className={styles.sideCard} aria-label="Dampaknya Buat Saya">
        <h3 className={styles.cardHeading}>
          DAMPAKNYA BUAT SAYA · {sidebarArticleLabel.toUpperCase()}
        </h3>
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
                onClick={() => {
                  setSelectedPersona(persona.key);
                  if (
                    activeExplainScopeKey &&
                    requestedExplainRefs.has(activeExplainScopeKey) &&
                    !impactCacheRef.current[`${activeExplainScopeKey}:${persona.key}`]
                  ) {
                    void fetchExplain(activeExplainTarget, persona.key);
                  }
                }}
              >
                <User size={12} aria-hidden="true" />
                <span>{persona.label}</span>
              </button>
            );
          })}
        </div>

        {currentExplainKey && impactLoadingKeys[currentExplainKey] && !activeExplainData ? (
          <div className={styles.personaStatusBox} role="status">
            <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <span>Menyiapkan ringkasan dampak {sidebarArticleLabel}...</span>
          </div>
        ) : activeExplainData ? (
          <>
            {explainStatusLabel ? (
              <span className={styles.personaMetaBadge}>{explainStatusLabel}</span>
            ) : null}
            <p className={styles.personaSectionTitle}>Inti ketentuan</p>
            <p className={styles.personaBody}>{activeExplainData.summary}</p>
            <p className={styles.personaSectionTitle}>Dampak utama</p>
            <p className={styles.personaBody}>{activeExplainData.impact}</p>
            {activeExplainData.watchOut.length > 0 ? (
              <>
                <p className={styles.personaSectionTitle}>Hal yang perlu dicermati</p>
                <ul className={styles.personaWatchList}>
                  {activeExplainData.watchOut.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </>
            ) : null}
            {activeExplainData.citations.length > 0 ? (
              <ul className={styles.personaCitationList}>
                {activeExplainData.citations.slice(0, 2).map((cit, idx) => (
                  <li key={idx}>
                    <strong>{cit.label}:</strong> “{cit.quote}”
                  </li>
                ))}
              </ul>
            ) : null}
            {currentExplainKey && impactErrorKeys[currentExplainKey] ? (
              <div className={styles.personaStatusBox}>
                <button
                  type="button"
                  className={styles.actionBtn}
                  disabled={Boolean(impactLoadingKeys[currentExplainKey])}
                  onClick={() => void fetchExplain(activeExplainTarget, selectedPersona, true)}
                >
                  {impactLoadingKeys[currentExplainKey] ? (
                    <Loader2 size={12} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <RotateCw size={12} aria-hidden="true" />
                  )}
                  <span>
                    {impactLoadingKeys[currentExplainKey] ? "Memuat ulang..." : "Muat ulang AI"}
                  </span>
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className={styles.personaStatusBox}>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={() => void fetchExplain(activeExplainTarget, selectedPersona)}
            >
              <span>Jelaskan dampaknya</span>
            </button>
          </div>
        )}

        <p className={styles.personaDisclaimer}>
          Ringkasan ini bersifat informatif dan bukan nasihat hukum resmi.
        </p>
      </section>
    ) : isActiveArticleMissing ? (
      <section className={styles.sideCard} aria-label="Dampaknya Buat Saya">
        <h3 className={styles.cardHeading}>
          DAMPAKNYA BUAT SAYA · {pendingPasalLabel.toUpperCase()}
        </h3>
        {renderPendingArticleStatus()}
      </section>
    ) : null;

  const renderRiskCard = () =>
    sidebarArticleLabel ? (
      <section className={styles.sideCard} aria-label="Perlu Diwaspadai">
        <h3 className={styles.cardHeading}>
          PERLU DIWASPADAI · {sidebarArticleLabel.toUpperCase()}
        </h3>
        {sidebarRisks.length === 0 ? (
          <p className={styles.riskEmpty}>
            {isUsingDiffSidebar
              ? `Tidak ada indikator risiko perubahan yang terdeteksi otomatis pada ${sidebarArticleLabel}.`
              : `Tidak ada frasa multitafsir yang terdeteksi otomatis pada ${sidebarArticleLabel}.`}
          </p>
        ) : (
          <ul className={styles.riskList}>
            {sidebarRisks.map((flag, idx) => (
              <li key={`${flag.code}-${idx}`} className={styles.riskItem}>
                <span
                  className={`${styles.riskSeverity} ${
                    flag.severity === "high"
                      ? styles.riskSeverityHigh
                      : flag.severity === "medium"
                        ? styles.riskSeverityMedium
                        : styles.riskSeverityLow
                  }`}
                >
                  {flag.severity === "high"
                    ? "Kritis"
                    : flag.severity === "medium"
                      ? "Sedang"
                      : "Rendah"}
                </span>
                <p className={styles.riskMessage}>{flag.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    ) : isActiveArticleMissing ? (
      <section className={styles.sideCard} aria-label="Perlu Diwaspadai">
        <h3 className={styles.cardHeading}>
          PERLU DIWASPADAI · {pendingPasalLabel.toUpperCase()}
        </h3>
        {renderPendingArticleStatus()}
      </section>
    ) : null;

  const renderExportCard = () =>
    sidebarArticleLabel && sidebarPrimaryRef && isValidExportRef ? (
      <section
        className={`${styles.sideCard} ws-embedded`}
        aria-label={`Ekspor ${sidebarArticleLabel}`}
      >
        <h3 className={styles.cardHeading}>EKSPOR {sidebarArticleLabel.toUpperCase()}</h3>
        <div className={styles.exportActionsStack} onClickCapture={downloadClickToast(showToast)}>
          <RdpuPdfButton
            targets={[sidebarPrimaryRef]}
            before={sidebarBeforeRef}
            diffStatus={sidebarDiffStatus}
            opponentFrbr={sidebarOpponentFrbr}
            beforeVersion={sidebarBeforeVersion}
            afterVersion={sidebarAfterVersion}
          />
          <FactCardPngButton
            articleRef={sidebarPrimaryRef}
            before={sidebarBeforeRef}
            diffStatus={sidebarDiffStatus}
            opponentFrbr={sidebarOpponentFrbr}
            beforeVersion={sidebarBeforeVersion}
            afterVersion={sidebarAfterVersion}
          />
        </div>
      </section>
    ) : isActiveArticleMissing ? (
      <section className={`${styles.sideCard} ws-embedded`} aria-label="Ekspor Pasal">
        <h3 className={styles.cardHeading}>EKSPOR {pendingPasalLabel.toUpperCase()}</h3>
        {renderPendingArticleStatus()}
      </section>
    ) : null;

  const renderCompareSearchPanel = (alwaysOpen = false) => {
    if (!alwaysOpen && !compareSearchOpen) return null;
    const trimmedQuery = compareSearchQuery.trim();
    const showSearchFeedback =
      compareSearchLoading ||
      Boolean(compareSearchError) ||
      trimmedQuery.length > 0 ||
      compareSearchResults.length > 0;

    return (
      <div className={styles.diffSearchBox} role="region" aria-label="Cari peraturan pembanding">
        <div className={styles.diffSearchInputWrap}>
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            value={compareSearchQuery}
            onChange={(e) => setCompareSearchQuery(e.target.value)}
            placeholder="Cari judul atau nomor peraturan pembanding (mis. UU 11/2008)…"
            aria-label="Cari judul atau nomor peraturan pembanding"
            className={styles.diffSearchInput}
          />
          {compareSearchQuery ? (
            <button
              type="button"
              aria-label="Hapus kata kunci pembanding"
              onClick={() => {
                setCompareSearchQuery("");
                setCompareSearchResults([]);
                setCompareSearchError(null);
              }}
              className={styles.treeSearchClear}
            >
              <X size={12} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {showSearchFeedback ? (
          compareSearchLoading ? (
            <div className={styles.personaStatusBox} role="status">
              <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span>Mencari peraturan di katalog resmi...</span>
            </div>
          ) : compareSearchError ? (
            <p className={styles.personaBody}>{compareSearchError}</p>
          ) : trimmedQuery.length >= 2 && compareSearchResults.length === 0 ? (
            <p className={styles.riskEmpty}>Tidak ditemukan peraturan pembanding yang cocok.</p>
          ) : compareSearchResults.length > 0 ? (
            <ul className={styles.diffSearchResults}>
              {compareSearchResults.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    className={styles.diffSearchResultBtn}
                    onClick={() =>
                      selectCompareCandidate(hit.id, {
                        title: hit.title,
                        year: hit.year,
                      })
                    }
                  >
                    <span className={styles.diffSearchResultTitle}>{hit.title}</span>
                    <span className={styles.diffSearchResultMeta}>
                      {hit.kicker ? `${hit.kicker} · ` : ""}
                      {hit.id}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.riskEmpty}>
              Ketik minimal 2 karakter (contoh: &ldquo;ITE&rdquo;, &ldquo;UU Nomor 1 Tahun 2024&rdquo;).
            </p>
          )
        ) : null}
      </div>
    );
  };

  const renderVersionSelectorBar = () => {
    if (pageMode !== "perubahan") return null;

    if (diffState.status === "loading" && !diffData) {
      return (
        <div className={styles.diffSelectorBar} role="status">
          <div className={styles.diffSelectorTop}>
            <div className="inline-flex items-center gap-2 text-sm">
              <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span>Mencari peraturan pembanding &amp; mengekstrak perbandingan pasal resmi…</span>
            </div>
          </div>
        </div>
      );
    }

    if (diffState.status === "error") {
      return (
        <div className={styles.diffSelectorBar} role="alert">
          <div className={styles.diffSelectorTop}>
            <div className={styles.diffPairMeta}>
              <div className={styles.diffPairHeadline}>
                <AlertCircle size={15} aria-hidden="true" />
                <strong>Gagal memuat pembandingan versi otomatis</strong>
              </div>
              <p className={styles.diffPairReason}>
                {diffState.errorMessage ?? "Terjadi kendala saat menyusun diff peraturan resmi."}
              </p>
            </div>
            <div className={styles.diffSelectorActions}>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setDiffReloadNonce((n) => n + 1)}
              >
                <RotateCw size={12} aria-hidden="true" />
                <span>Coba lagi</span>
              </button>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setCompareSearchOpen((o) => !o)}
              >
                <Search size={12} aria-hidden="true" />
                <span>Ganti Pembanding</span>
              </button>
              <Link
                href="/bandingkan"
                prefetch={isLoggedIn ? undefined : false}
                className={styles.officialCompareLink}
                onClick={handleCompareDraftClick}
              >
                <ArrowLeftRight size={12} aria-hidden="true" />
                <span>Bandingkan PDF Sendiri</span>
              </Link>
            </div>
          </div>
          {renderCompareSearchPanel()}
        </div>
      );
    }

    if (!diffData) return null;

    if (diffData.state === "ready") {
      const hasCustomSelection = Boolean(selectedCompareFrbr || customSwapOrder);
      const mergedCandidates =
        diffData.candidates.length > 0 ? diffData.candidates : discoveredCandidates;
      const otherCandidates: OfficialDiffVersionCandidate[] = mergedCandidates.filter(
        (c) => c.frbr !== normalizedFrbr,
      );

      return (
        <div className={styles.diffSelectorBar} role="region" aria-label="Pembanding versi peraturan">
          <div className={styles.diffSelectorTop}>
            <div className={styles.diffPairMeta}>
              <div className={styles.diffPairHeadline}>
                <span>Pembanding Aktif:</span>
                <span className={styles.diffVersionChip}>{diffData.beforeWork.shortCode}</span>
                <ArrowRight size={13} aria-hidden="true" />
                <span className={styles.diffVersionChip}>{diffData.afterWork.shortCode}</span>
                {diffState.status === "loading" && (
                  <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                )}
              </div>
              <p className={styles.diffPairReason}>{diffData.pairingReason}</p>
            </div>

            <div className={styles.diffSelectorActions}>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={swapCompareDirection}
                title="Tukar urutan versi Sebelum dan Sesudah"
              >
                <ArrowLeftRight size={12} aria-hidden="true" />
                <span>Tukar Arah</span>
              </button>
              <button
                type="button"
                className={styles.actionBtn}
                aria-expanded={compareSearchOpen}
                onClick={() => setCompareSearchOpen((o) => !o)}
              >
                <Search size={12} aria-hidden="true" />
                <span>Ganti Pembanding</span>
              </button>
              {hasCustomSelection ? (
                <button
                  type="button"
                  className={styles.actionBtn}
                  onClick={resetCompareCandidate}
                >
                  <RotateCw size={12} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              ) : null}
              <Link
                href="/bandingkan"
                prefetch={isLoggedIn ? undefined : false}
                className={styles.officialCompareLink}
                onClick={handleCompareDraftClick}
              >
                <span>Bandingkan PDF</span>
                <ArrowRight size={12} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {diffData.freeComparison ? (
            <div className={styles.diffChainWarning} role="note">
              <strong>Perbandingan bebas – bukan perubahan resmi peraturan ini</strong>
            </div>
          ) : null}

          {diffData.chainStatus === "incomplete" && diffData.chainWarning ? (
            <div className={styles.diffChainWarning} role="status">
              <span>{diffData.chainWarning}</span>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setCompareSearchOpen(true)}
              >
                <Search size={12} aria-hidden="true" />
                <span>Pilih Pembanding Manual</span>
              </button>
            </div>
          ) : null}

          {diffData.beforeWork.extractionMethod === "ocr" || diffData.afterWork.extractionMethod === "ocr" ? (
            <div className={styles.diffChainWarning} role="note">
              <span>
                Salah satu naskah dibaca dari PDF hasil pindaian. Perbedaan kecil pada huruf, angka, atau tanda
                baca bisa berasal dari pembacaan otomatis, jadi cocokkan dengan naskah resmi.
              </span>
            </div>
          ) : null}

          {otherCandidates.length > 0 ? (
            <div className={styles.diffCandidateRow}>
              <span className={styles.diffCandidateLabel}>Rangkaian versi:</span>
              {otherCandidates.map((cand) => {
                const isActiveCand =
                  cand.frbr === diffData.beforeFrbr || cand.frbr === diffData.afterFrbr;
                return (
                  <button
                    key={cand.frbr}
                    type="button"
                    className={`${styles.diffCandidateChip} ${
                      isActiveCand ? styles.diffCandidateChipActive : ""
                    }`}
                    onClick={() =>
                      selectCompareCandidate(cand.frbr, {
                        title: cand.title,
                        year: cand.year,
                        amendmentOrder: cand.amendmentOrder,
                      })
                    }
                  >
                    <span>{cand.shortCode}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {renderCompareSearchPanel()}
        </div>
      );
    }

    if (diffData.state === "unpaired") {
      return (
        <div className={styles.diffSelectorBar} role="region" aria-label="Pilih peraturan pembanding">
          <div className={styles.diffSelectorTop}>
            <div className={styles.diffPairMeta}>
              <div className={styles.diffPairHeadline}>
                <GitCompare size={15} aria-hidden="true" />
                <strong>Belum ada pasangan perubahan otomatis</strong>
              </div>
              <p className={styles.diffPairReason}>
                Cari peraturan pembanding di bawah, atau unggah draf PDF sendiri.
              </p>
            </div>
            <div className={styles.diffSelectorActions}>
              <Link
                href="/bandingkan"
                prefetch={isLoggedIn ? undefined : false}
                className={styles.officialCompareLink}
                onClick={handleCompareDraftClick}
              >
                <ArrowLeftRight size={12} aria-hidden="true" />
                <span>Unggah Draf PDF</span>
              </Link>
            </div>
          </div>
          {renderCompareSearchPanel(true)}
        </div>
      );
    }

    // state === "unavailable"
    return (
      <div className={styles.diffSelectorBar} role="alert">
        <div className={styles.diffSelectorTop}>
          <div className={styles.diffPairMeta}>
            <div className={styles.diffPairHeadline}>
              <AlertTriangle size={15} aria-hidden="true" />
              <strong>
                Naskah pembanding tidak dapat diekstrak ({diffData.beforeWork.shortCode} ↔{" "}
                {diffData.afterWork.shortCode})
              </strong>
            </div>
            <p className={styles.diffPairReason}>{diffData.message}</p>
          </div>
          <div className={styles.diffSelectorActions}>
            {diffData.sourceUrl ? (
              <a
                href={diffData.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.actionBtn}
              >
                <ExternalLink size={12} aria-hidden="true" />
                <span>Buka PDF Resmi</span>
              </a>
            ) : null}
            {diffData.reason !== "scanned-needs-ocr" ? (
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setDiffReloadNonce((n) => n + 1)}
              >
                <RotateCw size={12} aria-hidden="true" />
                <span>Coba lagi</span>
              </button>
            ) : null}
            <button
              type="button"
              className={styles.actionBtn}
              onClick={() => setCompareSearchOpen((o) => !o)}
            >
              <Search size={12} aria-hidden="true" />
              <span>Ganti Pembanding</span>
            </button>
            {selectedCompareFrbr || customSwapOrder ? (
              <button
                type="button"
                className={styles.actionBtn}
                onClick={resetCompareCandidate}
              >
                <span>Reset</span>
              </button>
            ) : null}
          </div>
        </div>
        {renderCompareSearchPanel()}
      </div>
    );
  };

  const renderDiffUnifiedContent = (data: Extract<OfficialDiffApiResponse, { state: "ready" }>) => {
    let lastChapter: string | null = null;
    const unitsToRender = filteredDiffUnits;

    return (
      <>
        <div className={styles.paperHeader}>
          <p className={styles.paperState}>PEMBANDINGAN NASKAH RESMI</p>
          <h2 className={styles.paperFormalTitle}>{data.afterWork.title}</h2>
          <p className={styles.paperFormalAbout}>
            {`${data.beforeWork.shortCode} → ${data.afterWork.shortCode} · ${data.summary.modifiedCount} DIUBAH · ${data.summary.addedCount} DITAMBAH · ${data.summary.deletedCount} DIHAPUS`}
          </p>
        </div>

        <div className={styles.diffSummaryBanner}>
          <span>
            {data.comparisonMode === "amendment"
              ? "Mode Naskah Perubahan (menyelaraskan butir perubahan terhadap naskah induk)."
              : "Mode Konsolidasi Penuh (menyelaraskan seluruh pasal antar kedua versi)."}
          </span>
          <span className={styles.treeDiffTotals}>
            <span className={styles.statAdd}>+{data.summary.addedLines} baris</span>
            <span className={styles.statDel}>-{data.summary.removedLines} baris</span>
          </span>
        </div>

        {data.truncated && data.truncationNotice ? (
          <div className={styles.diffChainWarning} role="status">
            <span>{data.truncationNotice}</span>
          </div>
        ) : null}

        {data.units.length === 0 ? (
          <div className={styles.diffEmptyBox}>
            <CheckCircle2 size={24} aria-hidden="true" />
            <p className={styles.personaBody}>
              Tidak ada perbedaan teks pasal yang terdeteksi antara {data.beforeWork.shortCode} dan{" "}
              {data.afterWork.shortCode}.
            </p>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={() => setDiffViewMode("original")}
            >
              Lihat Naskah Asli
            </button>
          </div>
        ) : unitsToRender.length === 0 ? (
          <div className={styles.diffEmptyBox}>
            <p className={styles.personaBody}>
              Tidak ada pasal perubahan yang cocok dengan pencarian atau filter saat ini.
            </p>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={() => {
                setTreeQuery("");
                setOutlineRiskOnly(false);
              }}
            >
              Tampilkan Semua Perubahan
            </button>
          </div>
        ) : (
          <div
            ref={diffStreamRef}
            className={styles.hunksWrap}
            onWheel={clearDiffPinFromStream}
            onTouchStart={clearDiffPinFromStream}
            onPointerDown={clearDiffPinFromStream}
          >
            {unitsToRender.map((unit) => {
              const showChapter = Boolean(unit.chapter && unit.chapter !== lastChapter);
              if (unit.chapter) lastChapter = unit.chapter;
              const isFocused = activeDiffUnit?.id === unit.id;
              const statusLabel =
                unit.status === "added"
                  ? "Ditambah"
                  : unit.status === "deleted"
                    ? "Dihapus"
                    : "Diubah";
              const statusClass =
                unit.status === "added"
                  ? styles.hunkStatusAdded
                  : unit.status === "deleted"
                    ? styles.hunkStatusDeleted
                    : styles.hunkStatusModified;

              return (
                <article
                  key={unit.id}
                  id={`diff-${unit.id}`}
                  data-diff-unit-id={unit.id}
                  onClick={() => selectDiffUnit(unit)}
                  className={`${styles.hunkBlock} ${isFocused ? styles.hunkBlockFocused : ""}`}
                >
                  {showChapter && <div className={styles.inlineChapterRow}>{unit.chapter}</div>}

                  <div className={styles.hunkHeader}>
                    <span className={styles.hunkDots}>
                      <span className={`${styles.hunkStatusPill} ${statusClass}`}>
                        {statusLabel}
                      </span>
                    </span>
                    <div className={`${styles.hunkHeaderText} ${styles.hunkHeaderFlex}`}>
                      <span>
                        <strong>{unit.label}</strong>
                        {" · "}
                        {unit.beforePage ? `hlm. ${unit.beforePage}` : "—"} →{" "}
                        {unit.afterPage ? `hlm. ${unit.afterPage}` : "dihapus"}
                        {unit.riskFlags.length > 0
                          ? ` · ${unit.riskFlags.length} catatan diwaspadai`
                          : ""}
                      </span>
                      <span className={styles.treeDiffTotals}>
                        {unit.addedLines > 0 && (
                          <span className={styles.statAdd}>+{unit.addedLines}</span>
                        )}
                        {unit.removedLines > 0 && (
                          <span className={styles.statDel}>-{unit.removedLines}</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {unit.amendmentInstruction ? (
                    <div className={styles.hunkInstructionRow}>{unit.amendmentInstruction}</div>
                  ) : null}

                  <div className={styles.diffLines}>
                    {unit.lines.map((line, lIdx) => {
                      const rowClass =
                        line.type === "del"
                          ? styles.lineDel
                          : line.type === "add"
                            ? styles.lineAdd
                            : styles.lineContext;
                      const sign = line.type === "del" ? "-" : line.type === "add" ? "+" : " ";

                      return (
                        <div key={lIdx} className={`${styles.diffRow} ${rowClass}`}>
                          <span className={styles.lineNum}>{line.oldLineNumber ?? ""}</span>
                          <span className={styles.lineNum}>{line.newLineNumber ?? ""}</span>
                          <span className={styles.lineSign} aria-hidden="true">
                            {sign}
                          </span>
                          <p className={styles.lineText}>
                            {line.segments.map((seg, sIdx) =>
                              seg.type === "del" ? (
                                <span key={sIdx} className={styles.wordDel}>
                                  {seg.text}
                                </span>
                              ) : seg.type === "add" ? (
                                <span key={sIdx} className={styles.wordAdd}>
                                  {seg.text}
                                </span>
                              ) : (
                                <React.Fragment key={sIdx}>{seg.text}</React.Fragment>
                              ),
                            )}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <footer className={styles.paperFooter}>
          <span>
            {data.comparisonMode === "amendment"
              ? "Perbandingan naskah perubahan resmi"
              : "Perbandingan konsolidasi resmi"}
          </span>
          <span>
            {data.beforeWork.shortCode} ↔ {data.afterWork.shortCode}
          </span>
        </footer>
      </>
    );
  };

  const renderDiffSplitContent = (data: Extract<OfficialDiffApiResponse, { state: "ready" }>) => {
    const unitsToRender = filteredDiffUnits;

    return (
      <div className={styles.splitAlignedWrap}>
        {data.truncated && data.truncationNotice ? (
          <div className={styles.diffChainWarning} role="status">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>{data.truncationNotice}</span>
          </div>
        ) : null}
        <div className={styles.splitAlignedHeaderRow}>
          <div className={styles.splitAlignedHeaderCell}>
            <span>Versi Lama</span>
            <span className={styles.diffVersionChip}>{data.beforeWork.shortCode}</span>
          </div>
          <div className={styles.splitAlignedHeaderCell}>
            <span>Versi Baru</span>
            <span className={styles.diffVersionChip}>{data.afterWork.shortCode}</span>
          </div>
        </div>

        <div
          ref={diffStreamRef}
          onWheel={clearDiffPinFromStream}
          onTouchStart={clearDiffPinFromStream}
          onPointerDown={clearDiffPinFromStream}
        >
          {unitsToRender.map((unit) => {
            const pairedRows =
              splitPairedLinesByUnitId.get(unit.id) ?? pairSplitDiffLines(unit.lines);
            const isFocused = activeDiffUnit?.id === unit.id;
            return (
              <div
                key={`split-row-${unit.id}`}
                id={`split-${unit.id}`}
                data-diff-unit-id={unit.id}
                onClick={() => selectDiffUnit(unit)}
                className={`${styles.splitAlignedUnit} ${
                  isFocused ? styles.hunkBlockFocused : ""
                }`}
              >
                <div className={styles.splitAlignedRow}>
                  <div className={styles.splitAlignedCell} id={`split-old-${unit.id}`}>
                    <h3 className={styles.splitArticleHeading}>
                      <span>{unit.label}</span>
                      {unit.beforePage ? <span>(hlm. {unit.beforePage})</span> : null}
                    </h3>
                    {unit.status === "added" ? (
                      <p className={styles.riskEmpty}>
                        Belum ada pada versi pembanding (pasal ditambahkan).
                      </p>
                    ) : null}
                  </div>
                  <div className={styles.splitAlignedCell}>
                    <h3 className={styles.splitArticleHeading}>
                      <span>{unit.label}</span>
                      {unit.afterPage ? <span>(hlm. {unit.afterPage})</span> : null}
                    </h3>
                    {unit.status === "deleted" ? (
                      <p className={styles.riskEmpty}>
                        Pasal ini tidak termuat / dihapus pada versi pembanding.
                      </p>
                    ) : null}
                  </div>
                </div>

                {pairedRows.map((pair, rIdx) => (
                  <div key={rIdx} className={styles.splitLinePairGrid}>
                    <div className={styles.splitLineCell}>
                      {pair.left ? (
                        <p
                          className={`${styles.originalParagraph} ${
                            pair.left.type === "del" ? styles.splitLineDel : ""
                          }`}
                        >
                          {pair.left.segments.map((seg, sIdx) =>
                            seg.type === "del" ? (
                              <span key={sIdx} className={styles.wordDel}>
                                {seg.text}
                              </span>
                            ) : (
                              <React.Fragment key={sIdx}>{seg.text}</React.Fragment>
                            ),
                          )}
                        </p>
                      ) : (
                        <div className={styles.splitLinePlaceholder} aria-hidden="true" />
                      )}
                    </div>

                    <div className={styles.splitLineCell}>
                      {pair.right ? (
                        <p
                          className={`${styles.originalParagraph} ${
                            pair.right.type === "add" ? styles.splitLineAdd : ""
                          }`}
                        >
                          {pair.right.segments.map((seg, sIdx) =>
                            seg.type === "add" ? (
                              <span key={sIdx} className={styles.wordAdd}>
                                {seg.text}
                              </span>
                            ) : (
                              <React.Fragment key={sIdx}>{seg.text}</React.Fragment>
                            ),
                          )}
                        </p>
                      ) : (
                        <div className={styles.splitLinePlaceholder} aria-hidden="true" />
                      )}
                    </div>
                  </div>
                ))}

                {unit.unitTruncated ? (
                  <div className={styles.diffChainWarning} role="status">
                    <AlertTriangle size={13} aria-hidden="true" />
                    <span>Sebagian baris pada pasal ini dipangkas agar respons tetap ringan.</span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderRelationsCard = (closeMobileSheet?: () => void) => (
    <div className={styles.sideCard}>
      <h3 className={styles.cardHeading}>
        RELASI PERATURAN
        {activeArticle
          ? ` · PASAL ${activeArticle.number}`
          : isActiveArticleMissing
            ? ` · ${pendingPasalLabel.toUpperCase()}`
            : ""}
      </h3>
      {!activeArticle && isActiveArticleMissing ? (
        renderPendingArticleStatus()
      ) : (
        <>
          {activeConnections.length === 0 ? (
            <p className={styles.riskEmpty}>
              Belum ada rujukan pasal atau kemiripan topik yang terdeteksi untuk pasal ini.
            </p>
          ) : (
            <div className={styles.relationStack}>
              {activeConnections.map((conn) =>
                conn.targetNumber ? (
                  <button
                    key={conn.key}
                    type="button"
                    className={styles.relationBtn}
                    onClick={() => {
                      closeMobileSheet?.();
                      jumpToArticleNumber(conn.targetNumber!);
                    }}
                  >
                    <span className={styles.relationKind}>
                      {conn.relationType === "explicit"
                        ? "Rujukan eksplisit"
                        : "Kemiripan topik"}
                    </span>
                    <strong className={styles.relationCode}>{conn.targetLabel}</strong>
                    <p className={styles.relationDesc}>
                      {conn.relationType === "explicit"
                        ? "Dirujuk langsung di dalam teks pasal aktif."
                        : `Kemiripan kata kunci topik (${Math.round((conn.score ?? 0) * 100)}%).`}
                    </p>
                  </button>
                ) : (
                  <div key={conn.key} className={styles.relationItem}>
                    <span className={styles.relationKind}>Rujukan eksternal</span>
                    <strong className={styles.relationCode}>{conn.targetLabel}</strong>
                    <p className={styles.relationDesc}>
                      Merujuk ketentuan pada pasal/peraturan di luar bagian termuat.
                    </p>
                  </div>
                ),
              )}
            </div>
          )}
          {activeArticle ? (
            <button
              type="button"
              className={styles.relationGraphBtn}
              onClick={() => {
                closeMobileSheet?.();
                openRelatedTab(true);
              }}
            >
              <GitCompare size={13} aria-hidden="true" />
              <span>Buka Peta Graf</span>
            </button>
          ) : null}
        </>
      )}
    </div>
  );

  return (
    <div className={styles.shell}>
      <ActionToast toast={toast} />
      {metadataPromise ? (
        <React.Suspense fallback={null}>
          <StreamedMetadataBridge
            metadataPromise={metadataPromise}
            onResolved={handleMetadataResolved}
          />
        </React.Suspense>
      ) : null}
      <div ref={backgroundContentRef}>
      <div className={styles.container}>
        {/* Breadcrumb — Konteks 1 */}
        <nav aria-label="Jejak navigasi" className={styles.breadcrumb}>
          <ol>
            <li>
              <Link href="/jelajah">Jelajah</Link>
            </li>
            <li>
              {validKindCode ? (
                <Link href={`/jelajah?jenis=${encodeURIComponent(validKindCode)}`}>
                  {kindLabel}
                </Link>
              ) : (
                <span>{kindLabel}</span>
              )}
            </li>
            <li aria-current="page">{shortCode}</li>
          </ol>
        </nav>

        {/* Regulation Header — Konteks 1 */}
        <header className={styles.header}>
          <p className={styles.kicker}>{kicker}</p>
          <h1 className={styles.title}>{title}</h1>

          <div className={styles.metaBar}>
            <div className={styles.metaLeft}>
              <StatusPill
                status={work?.status}
                statusUncertain={work?.status_uncertain && !amendmentConfirmed}
              />

              <span className={styles.metaItem}>
                <FileText size={14} aria-hidden="true" />
                <span>
                  {work?.number && work?.year
                    ? `Nomor ${work.number} Tahun ${work.year}`
                    : shortCode}
                </span>
              </span>

              <span className={styles.metaItem}>
                <Calendar size={14} aria-hidden="true" />
                <span>{work?.year ? `Tahun ${work.year}` : "Arsip Resmi"}</span>
              </span>

              <span className={styles.metaItem}>
                <GitCompare size={14} aria-hidden="true" />
                <span>
                  {documentResult.state === "ready"
                    ? `${pageCount} halaman · ${totalArticlesCount} pasal`
                    : "Naskah resmi PDF"}
                </span>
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
                  <span>Baca Isi Regulasi</span>
                </button>
              )}

              <button
                type="button"
                className={pageMode === "baca" ? styles.actionBtn : styles.actionBtnPrimary}
                aria-pressed={isLoggedIn ? isSaved : undefined}
                disabled={savingCollection}
                onClick={() => void performSaveToCollection()}
              >
                <Bookmark
                  size={14}
                  aria-hidden="true"
                  fill={isLoggedIn && isSaved ? "currentColor" : "none"}
                />
                <span>
                  {savingCollection
                    ? "Menyimpan..."
                    : isLoggedIn && isSaved
                      ? "Tersimpan"
                      : "Simpan"}
                </span>
              </button>

              <button
                type="button"
                className={`${styles.watchBtn} ${
                  isLoggedIn && isWatched ? styles.watchBtnActive : ""
                }`}
                aria-pressed={isLoggedIn ? isWatched : undefined}
                aria-label={
                  isLoggedIn && isWatched
                    ? `Nonaktifkan notifikasi untuk ${title}`
                    : `Aktifkan notifikasi untuk ${title}`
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

        {/* Alert Banners for Collection / Chat Errors */}
        {collectionError ? (
          <div role="alert" className={styles.officialAlertBanner}>
            <span>{collectionError}</span>
            <div className={styles.officialAlertActions}>
              <button
                type="button"
                className={styles.actionBtn}
                disabled={savingCollection}
                onClick={() => void performSaveToCollection()}
              >
                <RotateCw size={12} aria-hidden="true" />
                <span>Coba lagi</span>
              </button>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setCollectionError(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        ) : null}

        {chatError ? (
          <div role="alert" className={styles.officialAlertBanner}>
            <span>{chatError}</span>
            <div className={styles.officialAlertActions}>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setChatError(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        ) : null}

        {clipboardError ? (
          <div role="alert" className={styles.officialAlertBanner}>
            <span>{clipboardError}</span>
            <div className={styles.officialAlertActions}>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setClipboardError(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        ) : null}

        {/* Sub-Navigation Tabs — Konteks 1 */}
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
            {documentResult.state === "ready" ? `Isi Peraturan (${totalArticlesCount} Pasal)` : "Isi Peraturan"}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "riwayat"}
            className={`${styles.tabBtn} ${activeTab === "riwayat" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("riwayat")}
          >
            Riwayat Perubahan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "terkait"}
            className={`${styles.tabBtn} ${activeTab === "terkait" ? styles.tabBtnActive : ""}`}
            onClick={() => openRelatedTab(false)}
          >
            Peraturan Terkait (
            {(activeTab === "terkait" ? graphConnections : activeConnections).length})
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

        {/* Tab Panel: Isi Peraturan (3-Pane Workspace Konteks 1) */}
        {activeTab === "isi" && (
          <div
            className={`${styles.workspaceGridOfficial} ${
              isDiffViewActive && effectiveDiffViewMode === "split"
                ? `${styles.workspaceGridSplit} ${showSplitTree ? styles.workspaceGridSplitTree : ""}`
                : ""
            }`}
          >
            {/* Left Sidebar (Desktop >= 1024px) */}
            <aside
              id="pasal-outline"
              className={`${styles.treeCard} ${styles.officialDesktopOnly}`}
              aria-label={pageMode === "baca" ? "Daftar pasal" : "Struktur pasal dan temuan"}
            >
              <div className={styles.treeHeader}>
                <div className={styles.treeHeaderTop}>
                  <span className={styles.cardHeading}>
                    {pageMode === "baca" ? "DAFTAR PASAL" : "PASAL YANG BERUBAH"}
                  </span>
                  {pageMode === "perubahan" &&
                    (isDiffViewActive && diffData?.state === "ready" ? (
                      <span className={styles.treeDiffTotals}>
                        <span className={styles.statAdd}>+{diffData.summary.addedLines}</span>
                        <span className={styles.statDel}>-{diffData.summary.removedLines}</span>
                      </span>
                    ) : (
                      <span className={styles.treeDiffTotals}>
                        <span className={styles.badgeM}>{riskArticleCount} berisiko</span>
                      </span>
                    ))}
                </div>
                <p className={styles.treeSubtitle}>
                  {pageMode === "baca"
                    ? documentResult.state === "ready"
                      ? `${shortCode} · ${totalArticlesCount} Pasal · ${pageCount} Hal.`
                      : shortCode
                    : isDiffViewActive && diffData?.state === "ready"
                      ? `${diffData.summary.modifiedCount} ubah · ${diffData.summary.addedCount} tambah · ${diffData.summary.deletedCount} hapus`
                      : `${riskArticleCount} pasal berisiko · ${totalRiskFindings} catatan`}
                </p>

                {renderTreeSearchControls("official-tree-search-desktop")}
                {renderOutlineFilterControls()}
              </div>

              <div className={`${styles.treeBody} ${styles.treeBodyScroll}`}>
                {isDiffViewActive && diffData?.state === "ready" ? (
                  filteredDiffUnits.length === 0 ? (
                    <p className={styles.treeEmpty}>
                      {diffData.units.length === 0
                        ? "Tidak ada perubahan pasal antar kedua versi."
                        : "Tidak ada pasal perubahan yang cocok."}
                    </p>
                  ) : (
                    <ul className={styles.articleList}>{renderDiffTreeItems()}</ul>
                  )
                ) : filteredTree.length === 0 ? (
                  <p className={styles.treeEmpty}>
                    {documentResult.state === "failed"
                      ? "Struktur pasal belum tersedia."
                      : "Tidak ada pasal atau bab yang cocok."}
                  </p>
                ) : (
                  <ul className={styles.articleList}>
                    {renderTreeNodes(filteredTree, (id) => void jumpToAnchor(id, true))}
                  </ul>
                )}
              </div>

              {pageMode === "perubahan" && (
                <div className={styles.treeLegend}>
                  {isDiffViewActive ? (
                    <>
                      <span>
                        <span className={`${styles.dot} ${styles.dotMod}`} aria-hidden="true" /> Diubah
                      </span>
                      <span>
                        <span className={`${styles.dot} ${styles.dotAdd}`} aria-hidden="true" /> Ditambah
                      </span>
                      <span>
                        <span className={`${styles.dot} ${styles.dotDel}`} aria-hidden="true" /> Dihapus
                      </span>
                      <span>
                        <span className={`${styles.dot} ${styles.dotRisk}`} aria-hidden="true" /> Perlu Diwaspadai
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        <span className={`${styles.dot} ${styles.dotRisk}`} aria-hidden="true" /> Perlu Diwaspadai
                      </span>
                      <span>
                        <span className={`${styles.dot} ${styles.dotMod}`} aria-hidden="true" /> Ketentuan perubahan
                      </span>
                    </>
                  )}
                </div>
              )}
            </aside>

            {/* Center Column: Document Reader Frame */}
            <section
              className={styles.docFrame}
              aria-label={pageMode === "baca" ? "Naskah isi peraturan" : "Naskah fokus perubahan"}
            >
              <div className={styles.docToolbar}>
                <div className={styles.docToolbarLeft}>
                  <span className={styles.docFileName}>{shortCode}</span>
                  <span className={styles.docPageMeta}>
                    ·{" "}
                    {pageMode === "baca"
                      ? `Naskah Utuh (${pageCount} hal.)`
                      : diffData?.state === "ready"
                        ? `${diffData.beforeWork.shortCode} → ${diffData.afterWork.shortCode}`
                        : "Fokus Perubahan & Risiko"}
                  </span>
                </div>

                <div className={styles.docToolbarRight}>
                  {isDiffReady && (
                    <>
                      <div className={styles.viewModeGroup} role="group" aria-label="Mode tampilan perbandingan">
                        <button
                          type="button"
                          aria-pressed={effectiveDiffViewMode === "unified"}
                          onClick={() => setDiffViewMode("unified")}
                          className={`${styles.docModeBtn} ${
                            effectiveDiffViewMode === "unified" ? styles.docModeBtnActive : ""
                          }`}
                        >
                          Tampilan Gabungan
                        </button>
                        {!isNarrowViewport && (
                          <button
                            type="button"
                            aria-pressed={effectiveDiffViewMode === "split"}
                            onClick={() => setDiffViewMode("split")}
                            className={`${styles.docModeBtn} ${
                              effectiveDiffViewMode === "split" ? styles.docModeBtnActive : ""
                            }`}
                          >
                            Berdampingan
                          </button>
                        )}
                        <button
                          type="button"
                          aria-pressed={effectiveDiffViewMode === "original"}
                          onClick={() => setDiffViewMode("original")}
                          className={`${styles.docModeBtn} ${
                            effectiveDiffViewMode === "original" ? styles.docModeBtnActive : ""
                          }`}
                        >
                          Naskah Asli
                        </button>
                      </div>
                      {isDiffViewActive && effectiveDiffViewMode === "split" && (
                        <button
                          type="button"
                          aria-pressed={showSplitTree}
                          aria-controls="pasal-outline"
                          onClick={() => setShowSplitTree((prev) => !prev)}
                          className={`${styles.toolbarToggleBtn} ${styles.splitTreeToggle} ${
                            showSplitTree ? styles.toolbarToggleBtnActive : ""
                          }`}
                        >
                          {pageMode === "baca" ? "Daftar Pasal" : "Pasal yang Berubah"}
                        </button>
                      )}
                      <span className={styles.toolbarDivider} aria-hidden="true" />
                    </>
                  )}

                  {documentResult.state === "ready" && !isDiffViewActive && (
                    <>
                      <button
                        type="button"
                        aria-pressed={showOriginalMarkers}
                        onClick={() => setShowOriginalMarkers((prev) => !prev)}
                        className={`${styles.toolbarToggleBtn} ${
                          showOriginalMarkers ? styles.toolbarToggleBtnActive : ""
                        }`}
                      >
                        Penanda Halaman
                      </button>
                      <span className={styles.toolbarDivider} aria-hidden="true" />
                    </>
                  )}

                  <div
                    className={styles.zoomControls}
                    role="group"
                    aria-label="Kontrol perbesaran dokumen"
                  >
                    <button
                      type="button"
                      className={styles.zoomBtn}
                      aria-label="Perkecil dokumen"
                      title="Perkecil"
                      disabled={zoomIndex === 0}
                      onClick={() => setZoomIndex((prev) => Math.max(0, prev - 1))}
                    >
                      <Minus size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={styles.zoomLabelBtn}
                      title="Kembalikan ke ukuran 100%"
                      onClick={() => setZoomIndex(2)}
                    >
                      {zoomPercent}%
                    </button>
                    <button
                      type="button"
                      className={styles.zoomBtn}
                      aria-label="Perbesar dokumen"
                      title="Perbesar"
                      disabled={zoomIndex === ZOOM_STEPS.length - 1}
                      onClick={() =>
                        setZoomIndex((prev) => Math.min(ZOOM_STEPS.length - 1, prev + 1))
                      }
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {renderVersionSelectorBar()}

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
                  {isDiffViewActive && diffData?.state === "ready" && effectiveDiffViewMode === "split" ? (
                    renderDiffSplitContent(diffData)
                  ) : (
                    <div className={styles.paperSheet}>
                      {isDiffViewActive && diffData?.state === "ready" ? (
                        renderDiffUnifiedContent(diffData)
                      ) : documentResult.state === "failed" ? (
                        <DocumentStatusBox
                          heading={FAILED_REASON_COPY[documentResult.reason].heading}
                          message={FAILED_REASON_COPY[documentResult.reason].message}
                          officialSourceHref={officialSourceHref}
                        >
                          {RECHECK_SECONDS[documentResult.reason] ? (
                            <AutoRecheck
                              key={`failed-recheck-${documentResult.reason}`}
                              intervalSeconds={RECHECK_SECONDS[documentResult.reason]!}
                            />
                          ) : null}
                        </DocumentStatusBox>
                      ) : (
                        <>
                          {pageMode === "perubahan" && diffData?.state === "unavailable" && (
                            <div className={styles.officialModeBanner}>
                              <div className={styles.officialModeBannerText}>
                                <AlertTriangle size={15} aria-hidden="true" />
                                <span>
                                  Menampilkan naskah resmi tunggal beserta analisis risiko per pasal.
                                  Ingin membandingkan dua draf PDF secara langsung?
                                </span>
                              </div>
                              <Link
                                href="/bandingkan"
                                prefetch={isLoggedIn ? undefined : false}
                                className={styles.officialCompareLink}
                                onClick={handleCompareDraftClick}
                              >
                                <ArrowLeftRight size={13} aria-hidden="true" />
                                <span>Bandingkan Draf PDF</span>
                                <ArrowRight size={13} aria-hidden="true" />
                              </Link>
                            </div>
                          )}

                          {unloadedRootIds.length > 0 && (
                            <div className={styles.officialLoadBanner}>
                              <span>
                                Bagian lanjutan dimuat otomatis saat digulir ({loadedSectionCount}/{totalSectionCount} bagian termuat).
                              </span>
                              <button
                                type="button"
                                className={styles.actionBtn}
                                disabled={loadingAll}
                                onClick={() => void handleLoadAll()}
                              >
                                {loadingAll ? "Memuat seluruh naskah..." : "Muat seluruh naskah"}
                              </button>
                            </div>
                          )}

                          {initialDoc &&
                            (initialDoc.extraction.method === "ocr" ||
                              initialDoc.extraction.lowTextQuality ||
                              initialDoc.extraction.issues.length > 0) && (
                              <div className={styles.officialExtractionBanner} role="note">
                                <div className={styles.officialExtractionTop}>
                                  <div className={styles.officialExtractionText}>
                                    <AlertCircle size={15} aria-hidden="true" />
                                    <span>
                                      {initialDoc.extraction.method === "ocr"
                                        ? "Teks naskah ini dibaca otomatis dari PDF hasil pindaian, sehingga ejaan atau tanda baca tertentu mungkin perlu dicocokkan."
                                        : initialDoc.extraction.lowTextQuality
                                          ? "Teks di PDF resmi ini berasal dari hasil pindaian berkualitas rendah, sehingga sebagian huruf atau angka bisa tertukar. Cocokkan dengan naskah resmi sebelum mengutip."
                                          : "Teks naskah ini diambil otomatis dari PDF resmi dengan beberapa catatan pembacaan."}
                                    </span>
                                  </div>
                                  {officialSourceHref ? (
                                    <a
                                      href={officialSourceHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={styles.officialExtractionLink}
                                    >
                                      <span>Bandingkan dengan naskah resmi</span>
                                      <ExternalLink size={12} aria-hidden="true" />
                                    </a>
                                  ) : null}
                                </div>
                                {initialDoc.extraction.issues.length > 0 ? (
                                  <div className={styles.officialExtractionDetails}>
                                    <button
                                      type="button"
                                      aria-expanded={extractionIssuesOpen}
                                      aria-controls="official-extraction-issues"
                                      className={styles.officialExtractionToggle}
                                      onClick={() => setExtractionIssuesOpen((prev) => !prev)}
                                    >
                                      <ChevronDown
                                        size={14}
                                        aria-hidden="true"
                                        className={`${styles.officialExtractionChevron} ${
                                          extractionIssuesOpen
                                            ? styles.officialExtractionChevronOpen
                                            : ""
                                        }`}
                                      />
                                      <span>
                                        Catatan kelengkapan naskah (
                                        {initialDoc.extraction.issues.length})
                                      </span>
                                    </button>
                                    {extractionIssuesOpen ? (
                                      <ul
                                        id="official-extraction-issues"
                                        className={styles.officialExtractionIssues}
                                      >
                                        {initialDoc.extraction.issues.map((issue, idx) => (
                                          <li key={idx}>{issue}</li>
                                        ))}
                                      </ul>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            )}

                          <div ref={streamRef} className={styles.officialStream}>
                            {streamBlocks.map((block, idx) => {
                              if (block.type === "pembukaan") {
                                const firstPage = block.items[0]?.pageStart ?? 1;
                                return (
                                  <section
                                    key={`pembukaan-${idx}`}
                                    id="pembukaan"
                                    className={`${styles.officialCollapsible} ${styles.officialAnchorTarget}`}
                                    aria-label="Pembukaan: Menimbang dan Mengingat"
                                  >
                                    <button
                                      type="button"
                                      aria-expanded={pembukaanOpen}
                                      onClick={() => setPembukaanOpen((prev) => !prev)}
                                      className={styles.officialCollapsibleTrigger}
                                    >
                                      <span className="inline-flex items-center gap-2">
                                        {pembukaanOpen ? (
                                          <ChevronDown size={15} aria-hidden="true" />
                                        ) : (
                                          <ChevronRight size={15} aria-hidden="true" />
                                        )}
                                        <span>Pembukaan (Menimbang &amp; Mengingat)</span>
                                      </span>
                                      <span className={styles.officialCollapsibleSub}>
                                        {pembukaanOpen ? "Tutup" : `Hlm. ${firstPage}`}
                                      </span>
                                    </button>

                                    {pembukaanOpen ? (
                                      <div className={styles.officialCollapsibleBody}>
                                        {block.items.map((item) => (
                                          <OfficialPaperNode
                                            key={item.id}
                                            node={item}
                                            pageMode={pageMode}
                                            activeArticleStore={activeArticleStore}
                                            risksByNodeId={risksByNodeId}
                                            amendmentArticleIds={amendmentArticleIds}
                                            articleAnchorByNumber={articleAnchorByNumber}
                                            startingChatNodeId={startingChatNodeId}
                                            penutupOpen={penutupOpen}
                                            showOriginalMarkers={showOriginalMarkers}
                                            onTogglePenutup={handleTogglePenutup}
                                            onJumpToAnchor={handleJumpToAnchorFromNode}
                                            onCopyLink={handleCopyLink}
                                            onCopyText={handleCopyText}
                                            onAskJuris={handleAskJuris}
                                            onLoadStub={handleLoadStub}
                                            loadingNodeIds={loadingNodeIds}
                                            failedNodeIds={failedNodeIds}
                                          />
                                        ))}
                                      </div>
                                    ) : null}
                                  </section>
                                );
                              }

                              return (
                                <OfficialPaperNode
                                  key={block.node.id}
                                  node={block.node}
                                  pageMode={pageMode}
                                  activeArticleStore={activeArticleStore}
                                  risksByNodeId={risksByNodeId}
                                  amendmentArticleIds={amendmentArticleIds}
                                  articleAnchorByNumber={articleAnchorByNumber}
                                  startingChatNodeId={startingChatNodeId}
                                  penutupOpen={penutupOpen}
                                  showOriginalMarkers={showOriginalMarkers}
                                  onTogglePenutup={handleTogglePenutup}
                                  onJumpToAnchor={handleJumpToAnchorFromNode}
                                  onCopyLink={handleCopyLink}
                                  onCopyText={handleCopyText}
                                  onAskJuris={handleAskJuris}
                                  onLoadStub={handleLoadStub}
                                  loadingNodeIds={loadingNodeIds}
                                  failedNodeIds={failedNodeIds}
                                />
                              );
                            })}
                          </div>

                          <footer className={styles.paperFooter}>
                            <span>
                              {initialDoc?.extraction.method === "ocr"
                                ? "Teks dibaca otomatis dari PDF pindaian"
                                : "Teks diambil dari PDF resmi"}
                            </span>
                            <span>{pageCount} halaman</span>
                          </footer>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Right Sidebar */}
            <aside
              className={`${styles.rightRail} ${styles.officialDesktopOnly}`}
              aria-label="Analisis, identitas, dan relasi peraturan"
              onPointerEnter={() => {
                isPointerInRightRailRef.current = true;
                sideRailInteractedUntilRef.current = Date.now() + 2500;
              }}
              onPointerLeave={() => {
                isPointerInRightRailRef.current = false;
              }}
              onPointerDownCapture={() => {
                sideRailInteractedUntilRef.current = Date.now() + 2500;
              }}
              onFocusCapture={() => {
                sideRailInteractedUntilRef.current = Date.now() + 2500;
              }}
              onWheel={() => {
                sideRailInteractedUntilRef.current = Date.now() + 2500;
              }}
              onTouchStart={() => {
                sideRailInteractedUntilRef.current = Date.now() + 2500;
              }}
            >
              {pageMode === "perubahan" && (
                <>
                  {renderImpactCard()}
                  {renderRiskCard()}
                </>
              )}

              {renderExportCard()}

              <div className={styles.sideCard}>
                <h3 className={styles.cardHeading}>IDENTITAS RESMI</h3>
                <dl className={styles.identityList}>
                  <div>
                    <dt>Jenis</dt>
                    <dd>{kindLabel}</dd>
                  </div>
                  <div>
                    <dt>Nomor &amp; Tahun</dt>
                    <dd>
                      {work?.number && work?.year
                        ? `Nomor ${work.number} Tahun ${work.year}`
                        : shortCode}
                    </dd>
                  </div>
                  <div>
                    <dt>Tahun / Status</dt>
                    <dd>
                      {work?.year ? `Tahun ${work.year}` : "Arsip Resmi"} · {officialStatus.label}
                    </dd>
                  </div>
                  <div>
                    <dt>Instansi / Penerbit</dt>
                    <dd>{work?.issuing_body?.name?.trim() || "Belum tersedia di katalog"}</dd>
                  </div>
                  <div>
                    <dt>Sumber Resmi</dt>
                    <dd>{sourceHostLabel}</dd>
                  </div>
                </dl>

                {officialSourceHref ? (
                  <a
                    href={officialSourceHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.jdihBtn}
                  >
                    <ExternalLink size={13} aria-hidden="true" />
                    <span>Lihat dokumen resmi JDIH</span>
                  </a>
                ) : null}
              </div>

              {renderRelationsCard()}
            </aside>
          </div>
        )}

        {/* Tab Panel: Ringkasan */}
        {activeTab === "ringkasan" && (
          <section className={styles.altPanel} aria-label="Ringkasan peraturan dan dampak">
            <div className={styles.summaryCard}>
              <span className={styles.cardHeading}>RINGKASAN DOKUMEN RESMI</span>
              <p className={styles.summaryLead}>{title}</p>
              <p className={styles.personaBody}>
                {documentResult.state === "ready"
                  ? `${shortCode} terdiri atas ${pageCount} halaman dan ${totalArticlesCount} pasal. Pemeriksaan otomatis menemukan ${totalRiskFindings} catatan “Perlu Diwaspadai” pada ${riskArticleCount} pasal yang termuat.`
                  : "Metadata naskah resmi tersedia; buka tab Dokumen Resmi PDF untuk mengakses sumber asli."}
              </p>
            </div>

            {activeExplainTarget && activeExplainScopeKey && sidebarArticleLabel ? (
              <div className={styles.personaGrid}>
                {PERSONA_LABELS.map((persona) => {
                  const key = `${activeExplainScopeKey}:${persona.key}`;
                  const cached = impactCache[key];
                  return (
                    <div key={persona.key} className={styles.personaCard}>
                      <span className={styles.cardHeading}>
                        DAMPAK {sidebarArticleLabel.toUpperCase()} · {persona.label.toUpperCase()}
                      </span>
                      {cached ? (
                        <>
                          <span className={styles.personaMetaBadge}>
                            {getExplainStatusLabel(cached.mode)}
                          </span>
                          <p>{cached.impact}</p>
                          <p className={styles.personaDisclaimer}>
                            Ringkasan ini bersifat informatif dan bukan nasihat hukum resmi.
                          </p>
                        </>
                      ) : (
                        <div className={styles.personaStatusBox}>
                          <button
                            type="button"
                            className={styles.actionBtn}
                            disabled={Boolean(impactLoadingKeys[key])}
                            onClick={() => void fetchExplain(activeExplainTarget, persona.key)}
                          >
                            {impactLoadingKeys[key] ? (
                              <>
                                <Loader2 size={12} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                                <span>Memuat...</span>
                              </>
                            ) : (
                              <span>Muat ringkasan {persona.label}</span>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : isActiveArticleMissing ? (
              <div className={styles.summaryCard}>
                <span className={styles.cardHeading}>
                  DAMPAK {pendingPasalLabel.toUpperCase()}
                </span>
                {renderPendingArticleStatus()}
              </div>
            ) : null}
          </section>
        )}

        {/* Tab Panel: Riwayat Perubahan */}
        {activeTab === "riwayat" && (
          <section className={styles.altPanel} aria-label="Riwayat perubahan peraturan">
            <div className={styles.timelineList}>
              <div className={styles.timelineCard}>
                <div className={styles.timelineTop}>
                  <strong>{shortCode}</strong>
                  <span className={styles.timelineStatus}>{officialStatus.label}</span>
                  <span className={styles.timelineDate}>
                    {work?.year ? `Tahun ${work.year}` : "Arsip Resmi"}
                  </span>
                </div>
                <p>
                  {amendmentOutlineItems.length > 0
                    ? `Terdeteksi ${amendmentOutlineItems.length} butir ketentuan perubahan di dalam naskah resmi.`
                    : "Status keberlakuan resmi mengikuti metadata katalog peraturan resmi. Untuk melihat perbedaan antarversi secara langsung, bandingkan dua naskah pada ruang kerja perbandingan."}
                </p>
                <div className={styles.pdfInfoActions}>
                  <button
                    type="button"
                    className={styles.actionBtnPrimary}
                    onClick={() => switchPageMode("perubahan")}
                  >
                    <GitCompare size={14} aria-hidden="true" />
                    <span>Buka Mode Perubahan Otomatis</span>
                  </button>
                  <Link
                    href="/bandingkan"
                    prefetch={isLoggedIn ? undefined : false}
                    className={styles.actionBtn}
                    onClick={handleCompareDraftClick}
                  >
                    <ArrowLeftRight size={14} aria-hidden="true" />
                    <span>Unggah Draf PDF Sendiri</span>
                  </Link>
                </div>
              </div>

              {discoveredCandidates
                .filter((c) => c.frbr !== frbrPath.replace(/^\//, "").toLowerCase())
                .map((cand) => (
                  <div key={cand.frbr} className={styles.timelineCard}>
                    <div className={styles.timelineTop}>
                      <strong>{cand.shortCode}</strong>
                      <span className={styles.timelineStatus}>
                        {cand.amendmentOrder > 0 ? `Perubahan ke-${cand.amendmentOrder}` : "Naskah Induk"}
                      </span>
                      <span className={styles.timelineDate}>
                        {cand.year ? `Tahun ${cand.year}` : "Arsip Resmi"}
                      </span>
                    </div>
                    <p>{cand.title}</p>
                    <div className={styles.pdfInfoActions}>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        onClick={() => {
                          selectCompareCandidate(cand.frbr, {
                            title: cand.title,
                            year: cand.year,
                            amendmentOrder: cand.amendmentOrder,
                          });
                          switchPageMode("perubahan");
                        }}
                      >
                        <GitCompare size={13} aria-hidden="true" />
                        <span>Bandingkan dengan {shortCode}</span>
                      </button>
                    </div>
                  </div>
                ))}

              {amendmentOutlineItems.map((item) => {
                const loadedNode = findNodeById(nodes, item.id);
                const isLoaded = Boolean(loadedNode && !isStubRootNode(loadedNode));
                const snippet = isLoaded && loadedNode
                  ? loadedNode.lines
                      .filter((l) => !l.furniture)
                      .slice(0, 2)
                      .map((l) => l.text)
                      .join(" ")
                      .trim()
                  : "";
                return (
                  <div key={item.id} className={styles.timelineCard}>
                    <div className={styles.timelineTop}>
                      <strong>{item.label ?? "Ketentuan Perubahan"}</strong>
                      <span className={styles.timelineStatus}>Perubahan</span>
                      <span className={styles.timelineDate}>Hlm. {item.pageStart}</span>
                    </div>
                    <p>
                      {isLoaded
                        ? snippet || "Lihat butir perubahan di dalam naskah peraturan."
                        : `Klik 'Buka di Naskah' untuk memuat rincian ketentuan perubahan ini (Hlm. ${item.pageStart}).`}
                    </p>
                    <div className={styles.pdfInfoActions}>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        onClick={() => void jumpToAnchor(item.id, true)}
                      >
                        <span>Buka di Naskah</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Tab Panel: Peraturan Terkait */}
        {activeTab === "terkait" && (
          <section className={styles.altPanel} aria-label="Daftar peraturan dan pasal terkait">
            {!graphArticle && isActiveArticleMissing ? (
              <div className={styles.summaryCard}>
                <span className={styles.cardHeading}>
                  PERATURAN &amp; PASAL TERKAIT · {pendingPasalLabel.toUpperCase()}
                </span>
                {renderPendingArticleStatus()}
              </div>
            ) : (
              <>
                {graphArticle ? (
                  <div className={`ws-embedded ${styles.summaryCard}`}>
                    <div className={styles.discussionArticleBar}>
                      <div>
                        <span className={styles.cardHeading}>PETA KETERKAITAN PASAL</span>
                        <p className={styles.discussionArticleSubtitle}>
                          {shortCode} · Pasal {graphArticle.number}
                        </p>
                      </div>
                      {articles.length > 1 ? (
                        <div className={styles.discussionPickerWrap}>
                          <label
                            htmlFor="official-graph-article-select"
                            className={styles.discussionPickerLabel}
                          >
                            Pilih pasal:
                          </label>
                          <select
                            id="official-graph-article-select"
                            value={graphArticle.id}
                            onChange={(event) => setGraphArticleId(event.target.value)}
                            className={styles.discussionSelect}
                          >
                            {articles.map((art) => (
                              <option key={art.id} value={art.id}>
                                Pasal {art.number} (Hlm. {art.page})
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}
                    </div>
                    <CitationGraphPanel
                      activeNumber={graphArticle.number}
                      connections={graphConnections}
                      onSelectArticle={(num) => {
                        setActiveTab("isi");
                        jumpToArticleNumber(num);
                      }}
                    />
                  </div>
                ) : null}

                {graphConnections.length === 0 ? (
                  <div className={styles.summaryCard}>
                    <span className={styles.cardHeading}>PERATURAN &amp; PASAL TERKAIT</span>
                    <p className={styles.personaBody}>
                      Belum ada rujukan pasal eksplisit maupun topik serupa yang terdeteksi untuk{" "}
                      {graphArticle ? `Pasal ${graphArticle.number}` : "pasal aktif"}.
                    </p>
                  </div>
                ) : (
                  <div className={styles.personaGrid}>
                    {graphConnections.map((conn) => (
                      <div key={conn.key} className={styles.personaCard}>
                        <span className={styles.relationKind}>
                          {conn.relationType === "explicit"
                            ? "Rujukan eksplisit"
                            : "Topiknya mirip"}
                        </span>
                        <strong className={styles.relationCode}>{conn.targetLabel}</strong>
                        <p>
                          {conn.relationType === "explicit"
                            ? "Dirujuk langsung oleh pasal yang sedang dibuka."
                            : `Skor kemiripan kosakata ${Math.round((conn.score ?? 0) * 100)}%.`}
                        </p>
                        {conn.targetNumber ? (
                          <div className={styles.pdfInfoActions}>
                            <button
                              type="button"
                              className={styles.actionBtn}
                              onClick={() => {
                                setActiveTab("isi");
                                jumpToArticleNumber(conn.targetNumber!);
                              }}
                            >
                              <span>Lompat ke {conn.targetLabel}</span>
                              <ArrowRight size={13} aria-hidden="true" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Tab Panel: Diskusi (tetap mounted setelah dibuka agar ketikan draf tidak hilang saat pindah tab) */}
        {(discussionMounted || activeTab === "diskusi") && (
          <section
            className={styles.altPanel}
            aria-label="Diskusi publik pasal"
            hidden={activeTab !== "diskusi"}
          >
            {isWaitingForDiscussionArticle ? (
              <div className={styles.summaryCard}>
                <span className={styles.cardHeading}>DISKUSI PUBLIK PASAL</span>
                <div className={styles.personaStatusBox} role="status">
                  <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  <span>Memuat {discussionPendingLabel} untuk membuka diskusi...</span>
                </div>
              </div>
            ) : failedDiscussionAnchor ? (
              <div className={styles.summaryCard}>
                <span className={styles.cardHeading}>DISKUSI PUBLIK PASAL</span>
                <div className={styles.personaStatusBox} role="alert">
                  <span>Gagal memuat {discussionPendingLabel} untuk membuka diskusi.</span>
                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={() => void retryDiscussionAnchor()}
                  >
                    <RotateCw size={12} aria-hidden="true" />
                    <span>Coba lagi</span>
                  </button>
                </div>
              </div>
            ) : discussionArticle && discussionArticleRef ? (() => {
              const pendingDiscussionArticle = pendingDiscussionSwitchId
                ? articles.find((a) => a.id === pendingDiscussionSwitchId) ?? null
                : null;
              return (
                <div className={`ws-embedded ${styles.summaryCard}`}>
                  <div className={styles.discussionArticleBar}>
                    <div>
                      <span className={styles.cardHeading}>PASAL YANG DIDISKUSIKAN</span>
                      <p className={styles.discussionArticleSubtitle}>
                        {shortCode} · Pasal {discussionArticle.number}
                      </p>
                    </div>
                    {articles.length > 1 ? (
                      <div className={styles.discussionPickerWrap}>
                        <label htmlFor="official-discussion-article-select" className={styles.discussionPickerLabel}>
                          Pilih pasal:
                        </label>
                        <select
                          id="official-discussion-article-select"
                          value={discussionArticle.id}
                          onChange={(event) => {
                            const nextId = event.target.value;
                            if (nextId === discussionArticle.id) {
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
                          {articles.map((art) => (
                            <option key={art.id} value={art.id}>
                              Pasal {art.number} (Hlm. {art.page})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                  </div>

                  {pendingDiscussionArticle ? (
                    <div role="alert" className={styles.discussionSwitchConfirm}>
                      <div className={styles.discussionSwitchConfirmText}>
                        <AlertTriangle size={15} aria-hidden="true" />
                        <span>
                          Ada draf komentar yang belum disimpan pada Pasal {discussionArticle.number}.
                          Pindah ke Pasal {pendingDiscussionArticle.number} dan buang ketikan sementara?
                        </span>
                      </div>
                      <div className={styles.discussionSwitchConfirmActions}>
                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={() => setPendingDiscussionSwitchId(null)}
                        >
                          Tetap di Pasal {discussionArticle.number}
                        </button>
                        <button
                          type="button"
                          className={styles.actionBtnPrimary}
                          onClick={() => applyDiscussionArticleChange(pendingDiscussionArticle.id)}
                        >
                          Buang &amp; Pindah
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <ArticleDiscussionPanel
                    key={discussionArticleRef}
                    articleRef={discussionArticleRef}
                    articleNumber={discussionArticle.number}
                    regulationPath={frbrPath}
                    isLoggedIn={isLoggedIn}
                    initialDraftId={
                      draftTargetId && discussionArticle.id === draftTargetId
                        ? activeInitialDraft
                        : undefined
                    }
                    returnPathPrefix="/pasal"
                    onDraftStateChange={setHasActiveDiscussionDraft}
                  />
                </div>
              );
            })() : isDiscussionTargetMissing ? (
              <div className={styles.summaryCard}>
                <span className={styles.cardHeading}>DISKUSI PUBLIK PASAL</span>
                <div className={styles.personaStatusBox} role="alert">
                  <span>{discussionPendingLabel} belum termuat untuk membuka diskusi.</span>
                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={() => void retryDiscussionAnchor()}
                  >
                    <RotateCw size={12} aria-hidden="true" />
                    <span>Muat {discussionPendingLabel}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className={styles.summaryCard}>
                <span className={styles.cardHeading}>DISKUSI PUBLIK PASAL</span>
                <p className={styles.personaBody}>
                  Daftar pasal belum tersedia untuk membuka utas diskusi pada peraturan ini.
                </p>
              </div>
            )}
          </section>
        )}

        {/* Tab Panel: Dokumen Resmi PDF */}
        {activeTab === "pdf" && (
          <section className={styles.altPanel} aria-label="Dokumen resmi PDF">
            <div className={styles.pdfInfoCard}>
              <FileText size={24} aria-hidden="true" />
              <div>
                <h2 className={styles.pdfInfoTitle}>{shortCode}</h2>
                <p className={styles.pdfInfoDesc}>
                  Sumber rujukan resmi: {sourceHostLabel}
                  {work?.issuing_body?.name?.trim()
                    ? ` (${work.issuing_body.name.trim()})`
                    : ""}
                  .{" "}
                  {initialDoc
                    ? `Teks dibaca dari ${pageCount} halaman PDF ${
                        initialDoc.extraction.method === "ocr" ? "hasil pindaian" : "resmi"
                      }; ${
                        initialDoc.extraction.method === "ocr"
                          ? "ketepatan teks hasil pindaian tidak dapat diukur otomatis, jadi cocokkan dengan naskah resmi."
                          : `${Math.round(initialDoc.extraction.coverage * 1000) / 10}% isi naskah berhasil terbaca.`
                      }`
                    : "Buka tautan resmi untuk melihat berkas PDF sumber."}
                </p>

                {initialDoc && initialDoc.extraction.issues.length > 0 && (
                  <ul className={styles.personaCitationList}>
                    {initialDoc.extraction.issues.map((issue, idx) => (
                      <li key={idx}>{issue}</li>
                    ))}
                  </ul>
                )}

                <div className={styles.pdfInfoActions}>
                  {officialSourceHref ? (
                    <a
                      href={officialSourceHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.actionBtnPrimary}
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      <span>Buka di Portal JDIH</span>
                    </a>
                  ) : null}
                  {sidebarPrimaryRef && isValidExportRef ? (
                    <div
                      className="ws-embedded flex flex-wrap items-center gap-2.5"
                      onClickCapture={downloadClickToast(showToast)}
                    >
                      <RdpuPdfButton
                        targets={[sidebarPrimaryRef]}
                        before={sidebarBeforeRef}
                        diffStatus={sidebarDiffStatus}
                        opponentFrbr={sidebarOpponentFrbr}
                        beforeVersion={sidebarBeforeVersion}
                        afterVersion={sidebarAfterVersion}
                      />
                      <FactCardPngButton
                        articleRef={sidebarPrimaryRef}
                        before={sidebarBeforeRef}
                        diffStatus={sidebarDiffStatus}
                        opponentFrbr={sidebarOpponentFrbr}
                        beforeVersion={sidebarBeforeVersion}
                        afterVersion={sidebarAfterVersion}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Mobile (< 1024px) Sticky Bottom Bar */}
      <div className={styles.mobileBottomBar} role="region" aria-label="Navigasi cepat pembaca">
        <button
          type="button"
          className={`${styles.mobilePillBtn} ${styles.mobilePillBtnSecondary}`}
          onClick={() => {
            setMobileAnalysisOpen(false);
            setMobileTocOpen(true);
          }}
        >
          <List size={15} aria-hidden="true" />
          <span>Daftar Pasal</span>
        </button>

        <button
          type="button"
          className={`${styles.mobilePillBtn} ${styles.mobilePillBtnPrimary}`}
          onClick={() => {
            setMobileTocOpen(false);
            setMobileAnalysisOpen(true);
          }}
        >
          <MessageSquare size={15} aria-hidden="true" />
          <span className={styles.mobilePillText}>
            Analisis &amp; Diskusi
            {sidebarArticleLabel
              ? ` · ${sidebarArticleLabel}`
              : isActiveArticleMissing
                ? ` · ${pendingPasalLabel}`
                : ""}
          </span>
        </button>
      </div>
      </div>

      {/* Mobile Daftar Pasal Drawer (< 1024px) */}
      {mobileTocOpen && (
        <div
          className={styles.mobileSheetBackdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget) setMobileTocOpen(false);
          }}
        >
          <div
            ref={tocDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Daftar Pasal"
            className={styles.mobileTocDrawer}
          >
            <div className={styles.mobileSheetHeader}>
              <div>
                <span className={styles.cardHeading}>
                  {isDiffViewActive ? "PASAL YANG BERUBAH" : "DAFTAR PASAL"}
                </span>
                <p className={styles.treeSubtitle}>
                  {isDiffViewActive && diffData?.state === "ready"
                    ? `${diffData.summary.modifiedCount} ubah · ${diffData.summary.addedCount} tambah · ${diffData.summary.deletedCount} hapus`
                    : documentResult.state === "ready"
                      ? `${shortCode} · ${totalArticlesCount} Pasal`
                      : shortCode}
                </p>
              </div>
              <button
                ref={tocCloseBtnRef}
                type="button"
                aria-label="Tutup daftar pasal"
                className={styles.mobileSheetClose}
                onClick={() => setMobileTocOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {renderTreeSearchControls("official-tree-search-mobile")}
            {renderOutlineFilterControls()}

            <div className={styles.mobileDrawerBody}>
              {isDiffViewActive && diffData?.state === "ready" ? (
                filteredDiffUnits.length === 0 ? (
                  <p className={styles.treeEmpty}>
                    {diffData.units.length === 0
                      ? "Tidak ada perubahan pasal antar kedua versi."
                      : "Tidak ada pasal perubahan yang cocok."}
                  </p>
                ) : (
                  <ul className={styles.articleList}>
                    {renderDiffTreeItems(() => setMobileTocOpen(false))}
                  </ul>
                )
              ) : filteredTree.length === 0 ? (
                <p className={styles.treeEmpty}>
                  {documentResult.state === "failed"
                    ? "Struktur pasal belum tersedia."
                    : "Tidak ada pasal atau bab yang cocok."}
                </p>
              ) : (
                <ul className={styles.articleList}>
                  {renderTreeNodes(filteredTree, (id) => {
                    setMobileTocOpen(false);
                    void jumpToAnchor(id, true);
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Analisis & Diskusi Bottom Sheet (< 1024px) */}
      {mobileAnalysisOpen && (
        <div
          className={styles.mobileSheetBackdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget) setMobileAnalysisOpen(false);
          }}
        >
          <div
            ref={analysisDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Analisis, ekspor, dan diskusi pasal"
            className={styles.mobileBottomSheet}
          >
            <div className={styles.mobileSheetHeader}>
              <div>
                <span className={styles.cardHeading}>ANALISIS &amp; DISKUSI</span>
                <p className={styles.treeSubtitle}>
                  {isWaitingForLinkedArticle
                    ? `Memuat ${pendingPasalLabel}...`
                    : isTargetArticleFailed
                      ? `Gagal memuat ${pendingPasalLabel}`
                      : sidebarArticleLabel
                        ? sidebarArticleLabel
                        : isActiveArticleMissing
                          ? pendingPasalLabel
                          : shortCode}
                </p>
              </div>
              <button
                ref={analysisCloseBtnRef}
                type="button"
                aria-label="Tutup panel analisis dan diskusi"
                className={styles.mobileSheetClose}
                onClick={() => setMobileAnalysisOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.mobileSheetBody}>
              {isWaitingForLinkedArticle ? (
                <div className={styles.personaStatusBox} role="status">
                  <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  <span>Memuat {pendingPasalLabel}...</span>
                </div>
              ) : isTargetArticleFailed || isTargetArticleUnloaded ? (
                renderPendingArticleStatus()
              ) : (
                <>
                  <div className={styles.mobileShortcutRow}>
                    <button
                      type="button"
                      className={styles.actionBtnPrimary}
                      onClick={() => {
                        setMobileAnalysisOpen(false);
                        openDiscussionTab();
                      }}
                    >
                      <MessageSquare size={14} aria-hidden="true" />
                      <span>Diskusi</span>
                    </button>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => {
                        setMobileAnalysisOpen(false);
                        openRelatedTab(true);
                      }}
                    >
                      <GitCompare size={14} aria-hidden="true" />
                      <span>Peraturan Terkait</span>
                    </button>
                  </div>

                  {renderImpactCard()}
                  {renderRiskCard()}
                  {renderExportCard()}
                  {renderRelationsCard(() => setMobileAnalysisOpen(false))}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Login Gate Modal — Konteks 1 */}
      <LoginPromptModal
        open={Boolean(loginPromptContent)}
        icon={loginPromptContent?.icon}
        title={loginPromptContent?.title ?? ""}
        description={loginPromptContent?.description}
        loginHref={loginPromptHref}
        onLogin={handleConfirmLogin}
        onClose={dismissLoginPrompt}
      />
    </div>
  );
}
