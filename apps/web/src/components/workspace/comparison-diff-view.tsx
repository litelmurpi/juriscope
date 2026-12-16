"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUp,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Edit3,
  FileDiff,
  FileText,
  Loader2,
  MessageSquare,
  RotateCw,
  Rows3,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AnalysisUnit, ChatSession, SandboxAnalyzeResponse } from "@/lib/workspace/contract";
import { RdpuPdfButton } from "@/components/export/download-buttons";
import { clearPendingIntent, readPendingIntent, savePendingIntent } from "./pending-intent";

type RiskFlag = AnalysisUnit["risks"][number];
type ViewMode = "split" | "unified";

const CHANGE_TYPE_LABELS: Record<AnalysisUnit["changeType"], string> = {
  modified: "Berubah",
  added: "Ditambah",
  removed: "Dihapus",
  unchanged: "Sama",
};

const SEVERITY_LABELS: Record<RiskFlag["severity"], string> = {
  high: "Kritis",
  medium: "Sedang",
  low: "Rendah",
};

const RISK_TITLES: Record<RiskFlag["code"], string> = {
  MODAL_SHIFT: "Kewajiban menjadi pilihan",
  AMBIGUOUS_PHRASE: "Frasa multitafsir",
  SANCTION_CHANGE: "Perubahan sanksi atau tarif",
};

function riskTitle(flag: RiskFlag): string {
  if (flag.code === "MODAL_SHIFT" && flag.message.includes("'dapat' menjadi 'wajib'")) {
    return "Pilihan menjadi kewajiban";
  }
  return RISK_TITLES[flag.code];
}

type SentenceDiffOp = {
  type: "equal" | "del" | "add";
  text: string;
};

type PairedSplitRow = {
  left: { type: "equal" | "del" | "empty"; text: string };
  right: { type: "equal" | "add" | "empty"; text: string };
};

type WordDiffToken = {
  type: "equal" | "del" | "add";
  value: string;
};

function splitIntoSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const sentences: string[] = [];
  const lines = trimmed.split(/\r?\n+/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line
      .split(/(?<=[.!?])\s+(?=[A-Z0-9(\[])/)
      .map((part) => part.trim())
      .filter(Boolean);
    for (const part of parts) {
      if (
        sentences.length > 0 &&
        /^(?:No\.|Rp\.|Dr\.|Drs\.|Prof\.|H\.|Hj\.|S\.H\.|M\.H\.)$/i.test(
          sentences[sentences.length - 1],
        )
      ) {
        sentences[sentences.length - 1] = `${sentences[sentences.length - 1]} ${part}`;
      } else {
        sentences.push(part);
      }
    }
  }
  return sentences;
}

function normalizeSentenceKey(sentence: string): string {
  return sentence.replace(/\s+/g, " ").trim();
}

function diffSentences(oldText: string, newText: string): SentenceDiffOp[] {
  const oldSentences = splitIntoSentences(oldText);
  const newSentences = splitIntoSentences(newText);

  if (oldSentences.length === 0) {
    return newSentences.map((text) => ({ type: "add", text }));
  }
  if (newSentences.length === 0) {
    return oldSentences.map((text) => ({ type: "del", text }));
  }

  const m = oldSentences.length;
  const n = newSentences.length;
  const oldKeys = oldSentences.map(normalizeSentenceKey);
  const newKeys = newSentences.map(normalizeSentenceKey);

  if (m * n > 200_000) {
    return [
      ...oldSentences.map((text): SentenceDiffOp => ({ type: "del", text })),
      ...newSentences.map((text): SentenceDiffOp => ({ type: "add", text })),
    ];
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (oldKeys[i] === newKeys[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const ops: SentenceDiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldKeys[i] === newKeys[j]) {
      ops.push({ type: "equal", text: newSentences[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: "del", text: oldSentences[i] });
      i++;
    } else {
      ops.push({ type: "add", text: newSentences[j] });
      j++;
    }
  }
  while (i < m) ops.push({ type: "del", text: oldSentences[i++] });
  while (j < n) ops.push({ type: "add", text: newSentences[j++] });

  return ops;
}

function buildSplitRows(ops: SentenceDiffOp[]): PairedSplitRow[] {
  const rows: PairedSplitRow[] = [];
  let idx = 0;

  while (idx < ops.length) {
    const op = ops[idx];
    if (op.type === "equal") {
      rows.push({
        left: { type: "equal", text: op.text },
        right: { type: "equal", text: op.text },
      });
      idx++;
      continue;
    }

    const dels: string[] = [];
    const adds: string[] = [];
    while (idx < ops.length && ops[idx].type !== "equal") {
      if (ops[idx].type === "del") dels.push(ops[idx].text);
      else adds.push(ops[idx].text);
      idx++;
    }

    const maxLen = Math.max(dels.length, adds.length);
    for (let k = 0; k < maxLen; k++) {
      const delText = dels[k];
      const addText = adds[k];
      rows.push({
        left: delText !== undefined ? { type: "del", text: delText } : { type: "empty", text: "" },
        right: addText !== undefined ? { type: "add", text: addText } : { type: "empty", text: "" },
      });
    }
  }

  return rows;
}

function diffWords(oldText: string, newText: string): WordDiffToken[] {
  const a = oldText.split(/(\s+)/).filter((t) => t.length > 0);
  const b = newText.split(/(\s+)/).filter((t) => t.length > 0);
  const m = a.length;
  const n = b.length;

  if (m === 0) return b.map((value) => ({ type: "add", value }));
  if (n === 0) return a.map((value) => ({ type: "del", value }));
  if (m * n > 200_000) {
    return [
      { type: "del", value: oldText },
      { type: "add", value: newText },
    ];
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const raw: WordDiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ type: "equal", value: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: "del", value: a[i] });
      i++;
    } else {
      raw.push({ type: "add", value: b[j] });
      j++;
    }
  }
  while (i < m) raw.push({ type: "del", value: a[i++] });
  while (j < n) raw.push({ type: "add", value: b[j++] });

  const merged: WordDiffToken[] = [];
  for (const tok of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === tok.type) {
      prev.value += tok.value;
    } else {
      merged.push({ ...tok });
    }
  }
  return merged;
}

type ConclusionItem = {
  key: string;
  unitId: string;
  unitLabel: string;
  summary: string;
  severity?: RiskFlag["severity"];
};

function truncateSnippet(value: string, maxLen = 52): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen - 1).trimEnd() + "…";
}

function buildOverallSummary(units: AnalysisUnit[]): string {
  const changed = units.filter((u) => u.changeType !== "unchanged");
  if (changed.length === 0) {
    return "Kedua versi dokumen memiliki isi yang identik tanpa perbedaan substantif.";
  }

  const parts: string[] = [];
  const modalRelaxed = units.filter((u) =>
    u.risks.some((r) => r.code === "MODAL_SHIFT" && !r.message.includes("'dapat' menjadi 'wajib'")),
  );
  const modalTightened = units.filter((u) =>
    u.risks.some((r) => r.code === "MODAL_SHIFT" && r.message.includes("'dapat' menjadi 'wajib'")),
  );
  const sanctionUnits = units.filter((u) => u.risks.some((r) => r.code === "SANCTION_CHANGE"));
  const ambiguousUnits = units.filter((u) => u.risks.some((r) => r.code === "AMBIGUOUS_PHRASE"));
  const addedUnits = changed.filter((u) => u.changeType === "added");
  const removedUnits = changed.filter((u) => u.changeType === "removed");

  const joinLabels = (list: AnalysisUnit[]) => {
    const labels = list.slice(0, 2).map((u) => u.label);
    if (list.length > 2) return `${labels.join(", ")}, dan ${list.length - 2} bagian lain`;
    return labels.join(" dan ");
  };

  if (modalRelaxed.length > 0) {
    parts.push(`kewajiban dilonggarkan menjadi pilihan pada ${joinLabels(modalRelaxed)}`);
  }
  if (modalTightened.length > 0) {
    parts.push(`ketentuan opsional diperketat menjadi kewajiban pada ${joinLabels(modalTightened)}`);
  }
  if (sanctionUnits.length > 0) {
    parts.push(`perubahan besaran sanksi, tarif, atau tenggat pada ${joinLabels(sanctionUnits)}`);
  }
  if (ambiguousUnits.length > 0) {
    parts.push(`munculnya frasa multitafsir pada ${joinLabels(ambiguousUnits)}`);
  }
  if (addedUnits.length > 0) {
    parts.push(`penambahan ketentuan baru (${joinLabels(addedUnits)})`);
  }
  if (removedUnits.length > 0) {
    parts.push(`penghapusan ketentuan (${joinLabels(removedUnits)})`);
  }

  if (parts.length === 0) {
    return `Secara keseluruhan, perubahan pada ${joinLabels(changed)} bersifat penyesuaian redaksi tanpa mengubah sifat kewajiban, sanksi, atau tarif yang terdeteksi.`;
  }

  const joined =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join("; ")}, serta ${parts[parts.length - 1]}`;

  return `Secara keseluruhan, versi baru membawa perubahan utama berupa ${joined}.`;
}

function buildComparisonConclusions(units: AnalysisUnit[]): ConclusionItem[] {
  const items: ConclusionItem[] = [];

  for (const unit of units) {
    if (unit.changeType === "unchanged") continue;

    if (unit.risks.length > 0) {
      for (let i = 0; i < unit.risks.length; i++) {
        const flag = unit.risks[i];
        items.push({
          key: `${unit.id}-risk-${i}`,
          unitId: unit.id,
          unitLabel: unit.label,
          summary: `${riskTitle(flag)}: ${flag.message}`,
          severity: flag.severity,
        });
      }
      continue;
    }

    if (unit.changeType === "added") {
      items.push({
        key: `${unit.id}-added`,
        unitId: unit.id,
        unitLabel: unit.label,
        summary: `Ketentuan baru ditambahkan: "${truncateSnippet(unit.newText, 84)}".`,
      });
      continue;
    }

    if (unit.changeType === "removed") {
      items.push({
        key: `${unit.id}-removed`,
        unitId: unit.id,
        unitLabel: unit.label,
        summary: `Ketentuan dihapus seluruhnya: "${truncateSnippet(unit.oldText, 84)}".`,
      });
      continue;
    }

    const tokens = diffWords(unit.oldText, unit.newText);
    const removedPart = tokens
      .filter((t) => t.type === "del" && t.value.trim())
      .map((t) => t.value.trim())
      .join(" ");
    const addedPart = tokens
      .filter((t) => t.type === "add" && t.value.trim())
      .map((t) => t.value.trim())
      .join(" ");

    if (removedPart && addedPart) {
      items.push({
        key: `${unit.id}-mod`,
        unitId: unit.id,
        unitLabel: unit.label,
        summary: `Frasa "${truncateSnippet(removedPart)}" diubah menjadi "${truncateSnippet(addedPart)}".`,
      });
    } else if (addedPart) {
      items.push({
        key: `${unit.id}-mod`,
        unitId: unit.id,
        unitLabel: unit.label,
        summary: `Penambahan redaksi "${truncateSnippet(addedPart, 72)}".`,
      });
    } else if (removedPart) {
      items.push({
        key: `${unit.id}-mod`,
        unitId: unit.id,
        unitLabel: unit.label,
        summary: `Penghapusan redaksi "${truncateSnippet(removedPart, 72)}".`,
      });
    }
  }

  return items;
}

function SplitDiffTable({
  rows,
}: {
  rows: PairedSplitRow[];
  oldLabel?: string;
  newLabel?: string;
}) {
  let oldLine = 0;
  let newLine = 0;
  const numberedRows = rows.map((row) => ({
    leftLine: row.left.type !== "empty" ? ++oldLine : null,
    rightLine: row.right.type !== "empty" ? ++newLine : null,
    row,
  }));

  return (
    <div className="divide-y divide-[var(--ws-border)]/50 text-[13.5px] leading-[1.65]">
      {numberedRows.map(({ leftLine, rightLine, row }, index) => {
        const isUnchanged = row.left.type === "equal" && row.right.type === "equal";
        const isModifiedPair = row.left.type === "del" && row.right.type === "add";

        if (isUnchanged) {
          return (
            <div key={index} className="flex min-w-0 bg-[var(--ws-surface)] text-[var(--ws-ink)]">
              <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--ws-ink-muted)]/60">
                {leftLine ?? ""}
              </span>
              <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--ws-ink-muted)]/60">
                {rightLine ?? ""}
              </span>
              <span aria-hidden="true" className="w-6 shrink-0 select-none py-2 text-center font-mono text-[12px]" />
              <div className="min-w-0 flex-1 break-words py-2 pr-4">{row.left.text}</div>
            </div>
          );
        }

        if (isModifiedPair) {
          const wordTokens = diffWords(row.left.text, row.right.text);
          return (
            <div key={index} className="divide-y divide-[var(--ws-border)]/40">
              {/* Atas: baris lama (merah) */}
              <div className="flex min-w-0 bg-[var(--diff-del-bg)]/45 text-[var(--ws-ink)]">
                <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--diff-del-ink)]/70">
                  {leftLine ?? ""}
                </span>
                <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--ws-ink-muted)]/40" />
                <span
                  aria-hidden="true"
                  className="w-6 shrink-0 select-none py-2 text-center font-mono text-[12px] font-semibold text-[var(--diff-del-ink)]"
                >
                  −
                </span>
                <div className="min-w-0 flex-1 break-words py-2 pr-4">
                  {wordTokens.map((tok, tIdx) => {
                    if (tok.type === "add") return null;
                    if (tok.type === "del") {
                      return (
                        <del
                          key={tIdx}
                          className="rounded-[3px] bg-[var(--diff-del-bg)] px-0.5 font-medium text-[var(--diff-del-ink)] line-through decoration-[1.5px]"
                        >
                          {tok.value}
                        </del>
                      );
                    }
                    return <span key={tIdx}>{tok.value}</span>;
                  })}
                </div>
              </div>

              {/* Bawah: baris baru (hijau) */}
              <div className="flex min-w-0 bg-[var(--diff-add-bg)]/45 text-[var(--ws-ink)]">
                <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--ws-ink-muted)]/40" />
                <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--diff-add-ink)]/70">
                  {rightLine ?? ""}
                </span>
                <span
                  aria-hidden="true"
                  className="w-6 shrink-0 select-none py-2 text-center font-mono text-[12px] font-semibold text-[var(--diff-add-ink)]"
                >
                  +
                </span>
                <div className="min-w-0 flex-1 break-words py-2 pr-4">
                  {wordTokens.map((tok, tIdx) => {
                    if (tok.type === "del") return null;
                    if (tok.type === "add") {
                      return (
                        <ins
                          key={tIdx}
                          className="rounded-[3px] bg-[var(--diff-add-bg)] px-0.5 font-medium text-[var(--diff-add-ink)] no-underline"
                        >
                          {tok.value}
                        </ins>
                      );
                    }
                    return <span key={tIdx}>{tok.value}</span>;
                  })}
                </div>
              </div>
            </div>
          );
        }

        if (row.left.type === "del") {
          return (
            <div key={index} className="flex min-w-0 bg-[var(--diff-del-bg)]/50 text-[var(--diff-del-ink)]">
              <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--diff-del-ink)]/70">
                {leftLine ?? ""}
              </span>
              <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--ws-ink-muted)]/40" />
              <span
                aria-hidden="true"
                className="w-6 shrink-0 select-none py-2 text-center font-mono text-[12px] font-semibold"
              >
                −
              </span>
              <del className="min-w-0 flex-1 break-words py-2 pr-4 no-underline">
                {row.left.text}
              </del>
            </div>
          );
        }

        return (
          <div key={index} className="flex min-w-0 bg-[var(--diff-add-bg)]/50 text-[var(--diff-add-ink)]">
            <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--ws-ink-muted)]/40" />
            <span className="ws-tabular w-9 shrink-0 select-none border-r border-[var(--ws-border)]/60 px-2 py-2 text-right text-[11px] text-[var(--diff-add-ink)]/70">
              {rightLine ?? ""}
            </span>
            <span
              aria-hidden="true"
              className="w-6 shrink-0 select-none py-2 text-center font-mono text-[12px] font-semibold"
            >
              +
            </span>
            <ins className="min-w-0 flex-1 break-words py-2 pr-4 no-underline">
              {row.right.text}
            </ins>
          </div>
        );
      })}
    </div>
  );
}

function UnifiedDiffList({ rows }: { rows: PairedSplitRow[] }) {
  return (
    <div className="divide-y divide-[var(--ws-border)]/50 text-[14px] leading-[1.75]">
      {rows.map((row, index) => {
        const isModifiedPair = row.left.type === "del" && row.right.type === "add";

        if (isModifiedPair) {
          const wordTokens = diffWords(row.left.text, row.right.text);
          return (
            <div key={index} className="break-words bg-[var(--ws-surface)] px-4 py-3 text-[var(--ws-ink)]">
              {wordTokens.map((tok, tIdx) => {
                if (tok.type === "del") {
                  return (
                    <del
                      key={tIdx}
                      className="rounded-[4px] bg-[var(--diff-del-bg)] px-1 py-0.5 text-[var(--diff-del-ink)] line-through decoration-[1.5px]"
                    >
                      {tok.value}
                    </del>
                  );
                }
                if (tok.type === "add") {
                  return (
                    <ins
                      key={tIdx}
                      className="rounded-[4px] bg-[var(--diff-add-bg)] px-1 py-0.5 text-[var(--diff-add-ink)] no-underline"
                    >
                      {tok.value}
                    </ins>
                  );
                }
                return <span key={tIdx}>{tok.value}</span>;
              })}
            </div>
          );
        }

        if (row.left.type === "del") {
          return (
            <div
              key={index}
              className="flex min-w-0 gap-2.5 bg-[var(--diff-del-bg)]/70 px-4 py-2.5 text-[var(--diff-del-ink)]"
            >
              <span aria-hidden="true" className="w-4 shrink-0 select-none text-center font-semibold">
                −
              </span>
              <del className="min-w-0 flex-1 break-words line-through decoration-[1.5px]">
                {row.left.text}
              </del>
            </div>
          );
        }

        if (row.right.type === "add") {
          return (
            <div
              key={index}
              className="flex min-w-0 gap-2.5 bg-[var(--diff-add-bg)]/70 px-4 py-2.5 text-[var(--diff-add-ink)]"
            >
              <span aria-hidden="true" className="w-4 shrink-0 select-none text-center font-semibold">
                +
              </span>
              <ins className="min-w-0 flex-1 break-words no-underline">
                {row.right.text}
              </ins>
            </div>
          );
        }

        return (
          <div key={index} className="break-words bg-[var(--ws-surface)] px-4 py-2.5 text-[var(--ws-ink)]">
            {row.right.text}
          </div>
        );
      })}
    </div>
  );
}

export function ComparisonDiffView({
  title,
  subtitle,
  oldLabel,
  newLabel,
  analysis,
  mode,
  comparisonId,
  isLoggedIn = false,
  editableTitle,
  onTitleChange,
  saving = false,
  saveError = null,
  onSave,
  onEditInput,
}: {
  title: string;
  subtitle?: string;
  oldLabel: string;
  newLabel: string;
  analysis: SandboxAnalyzeResponse;
  mode: "preview" | "saved";
  comparisonId?: string;
  isLoggedIn?: boolean;
  editableTitle?: string;
  onTitleChange?: (value: string) => void;
  saving?: boolean;
  saveError?: string | null;
  onSave?: () => void;
  onEditInput?: () => void;
}) {
  const router = useRouter();
  const [onlyChanged, setOnlyChanged] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [startingChat, setStartingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const leftPaneRef = useRef<HTMLDivElement | null>(null);
  const scrollTargetRef = useRef<HTMLElement | Window | null>(null);
  const resumedIntentRef = useRef(false);
  const fallbackTitleRef = useRef(editableTitle || title || "Perbandingan #1");

  const changedUnitsList = useMemo(
    () => analysis.units.filter((u) => u.changeType !== "unchanged"),
    [analysis.units],
  );
  const unchangedCount = analysis.units.length - changedUnitsList.length;

  const visibleUnits = useMemo(() => {
    if (!onlyChanged) return analysis.units;
    return changedUnitsList.length > 0 ? changedUnitsList : analysis.units;
  }, [analysis.units, changedUnitsList, onlyChanged]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof window === "undefined") return;

    let outerScroller: HTMLElement | Window = window;
    let parent = el.parentElement;
    while (parent) {
      const style = window.getComputedStyle(parent);
      if (/(auto|scroll)/.test(style.overflowY)) {
        outerScroller = parent;
        break;
      }
      parent = parent.parentElement;
    }
    scrollTargetRef.current = outerScroller;

    const leftPane = leftPaneRef.current;
    const getTop = (target: HTMLElement | Window) =>
      target === window ? window.scrollY : (target as HTMLElement).scrollTop;

    const onScroll = () => {
      const outerTop = getTop(outerScroller);
      const leftTop = leftPane ? leftPane.scrollTop : 0;
      setShowScrollTop(Math.max(outerTop, leftTop) > 240);
    };
    onScroll();
    outerScroller.addEventListener("scroll", onScroll, { passive: true });
    leftPane?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      outerScroller.removeEventListener("scroll", onScroll);
      leftPane?.removeEventListener("scroll", onScroll);
    };
  }, [analysis.noChanges, visibleUnits.length]);

  function scrollToTop() {
    const leftPane = leftPaneRef.current;
    if (leftPane && leftPane.scrollTop > 0) {
      leftPane.scrollTo({ top: 0, behavior: "smooth" });
    }
    const scroller = scrollTargetRef.current ?? window;
    scroller.scrollTo({ top: 0, behavior: "smooth" });
  }

  const diffDataById = useMemo(() => {
    const map = new Map<
      string,
      {
        ops: SentenceDiffOp[];
        splitRows: PairedSplitRow[];
      }
    >();
    for (const unit of visibleUnits) {
      const ops = diffSentences(unit.oldText, unit.newText);
      map.set(unit.id, {
        ops,
        splitRows: buildSplitRows(ops),
      });
    }
    return map;
  }, [visibleUnits]);

  const overallSummary = useMemo(
    () => buildOverallSummary(analysis.units),
    [analysis.units],
  );
  const conclusions = useMemo(
    () => buildComparisonConclusions(analysis.units),
    [analysis.units],
  );
  const riskCount = analysis.stats.riskCount;

  const primaryUnit = visibleUnits[0] ?? analysis.units[0];

  const startAssistantSession = useCallback(
    async (
      chatTitle: string,
      context: { kind: "comparison"; ref: string; unitId?: string; selectedText: string },
    ) => {
      if (!comparisonId) return;
      const returnUrl = `/bandingkan/${comparisonId}`;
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
          setChatError("Sesi asisten gagal dibuat. Perbandingan tetap dapat dibaca, silakan coba lagi.");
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
    [comparisonId, isLoggedIn, router],
  );

  useEffect(() => {
    if (!isLoggedIn || !comparisonId || resumedIntentRef.current) return;
    resumedIntentRef.current = true;
    const pending = readPendingIntent();
    if (!pending || pending.kind !== "start_chat" || pending.context.kind !== "comparison") return;
    const ref = "ref" in pending.context ? pending.context.ref : pending.context.comparisonId;
    if (ref !== comparisonId) return;
    clearPendingIntent();
    if ("selectedText" in pending.context) {
      void startAssistantSession(pending.title, {
        kind: "comparison",
        ref,
        unitId: pending.context.unitId,
        selectedText: pending.context.selectedText,
      });
    }
  }, [comparisonId, isLoggedIn, startAssistantSession]);

  function handleAskAssistant() {
    if (!comparisonId || !primaryUnit || startingChat) return;
    const rawSelection =
      typeof window !== "undefined"
        ? window.getSelection()?.toString().replace(/\s+/g, " ").trim() ?? ""
        : "";
    const matchedUnit = rawSelection
      ? visibleUnits.find(
          (unit) =>
            unit.oldText.replace(/\s+/g, " ").includes(rawSelection) ||
            unit.newText.replace(/\s+/g, " ").includes(rawSelection),
        ) ?? primaryUnit
      : primaryUnit;
    const normalizedOld = matchedUnit.oldText.replace(/\s+/g, " ").trim();
    const normalizedNew = matchedUnit.newText.replace(/\s+/g, " ").trim();
    const selectedText =
      rawSelection && (normalizedOld.includes(rawSelection) || normalizedNew.includes(rawSelection))
        ? rawSelection
        : normalizedNew || normalizedOld;
    if (!selectedText) return;

    const chatTitle = `${title} — ${matchedUnit.label}`.slice(0, 200);
    void startAssistantSession(chatTitle, {
      kind: "comparison",
      ref: comparisonId,
      unitId: matchedUnit.id,
      selectedText,
    });
  }

  function scrollToUnit(unitId: string) {
    setCollapsedIds((prev) => ({ ...prev, [unitId]: false }));
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      document.getElementById(`diff-unit-${unitId}`)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  const changedCount = changedUnitsList.length;
  const totalCount = analysis.units.length;
  const currentTitle = editableTitle ?? title;

  return (
    <div
      ref={rootRef}
      className={
        mode === "preview"
          ? "flex flex-col gap-6 lg:min-h-0 lg:flex-1 lg:overflow-hidden"
          : "space-y-6"
      }
    >
      {/* Sticky Header: inline-editable title + main actions */}
      <div
        className={`sticky z-20 -mx-4 flex shrink-0 flex-col gap-3 border-b border-[var(--ws-border)] bg-[var(--ws-surface)]/95 px-4 pb-4 backdrop-blur-xs sm:-mx-8 sm:px-8 lg:-mx-10 lg:flex-row lg:items-center lg:justify-between lg:px-10 ${
          mode === "saved" ? "top-[68px] pt-3" : "top-0 pt-14 lg:static lg:pt-4"
        }`}
      >
        <div className="min-w-0 flex-1 space-y-1">
          {mode === "preview" && onTitleChange ? (
            <>
              <label htmlFor="comparison-inline-title" className="sr-only">
                Judul perbandingan
              </label>
              <input
                id="comparison-inline-title"
                type="text"
                maxLength={200}
                value={currentTitle}
                onChange={(event) => onTitleChange(event.target.value)}
                onBlur={() => {
                  if (!currentTitle.trim()) {
                    onTitleChange(fallbackTitleRef.current);
                  }
                }}
                aria-label="Judul perbandingan (klik untuk mengedit)"
                className="ws-title-inline ws-serif w-full cursor-text bg-transparent text-[28px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] sm:text-[32px]"
              />
            </>
          ) : (
            <h1 className="ws-serif break-words text-[28px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] sm:text-[32px]">
              {title}
            </h1>
          )}
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium">
            <span className="truncate text-[var(--diff-del-ink)]" title={oldLabel}>
              {oldLabel}
            </span>
            <span className="text-[var(--ws-ink-muted)]" aria-hidden="true">→</span>
            <span className="truncate text-[var(--diff-add-ink)]" title={newLabel}>
              {newLabel}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {mode === "preview" && onEditInput && !analysis.noChanges ? (
            <button
              type="button"
              onClick={onEditInput}
              className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Ubah input</span>
            </button>
          ) : mode === "saved" ? (
            <Link
              href="/asisten?alat=bandingkan"
              className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              <FileDiff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Cek Perubahan baru</span>
            </Link>
          ) : null}

          {mode === "preview" && onSave ? (
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[13px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:opacity-60"
            >
              <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{saving ? "Menyimpan..." : "Simpan hasil"}</span>
            </button>
          ) : null}
          {mode === "saved" && comparisonId ? (
            <RdpuPdfButton comparisonId={comparisonId} />
          ) : null}
          {mode === "saved" && comparisonId && primaryUnit ? (
            <button
              type="button"
              onClick={handleAskAssistant}
              disabled={startingChat}
              className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[13px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:opacity-60"
            >
              {startingChat ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{startingChat ? "Membuka Juris..." : "Tanya Juris"}</span>
            </button>
          ) : null}
        </div>
      </div>

      {chatError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-2.5 text-[13px] text-[var(--diff-del-ink)]"
        >
          <span>{chatError}</span>
          <button
            type="button"
            onClick={handleAskAssistant}
            disabled={startingChat}
            className="ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-3 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      ) : null}

      {saveError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-2.5 text-[13px] text-[var(--diff-del-ink)]"
        >
          <span>{saveError}</span>
          {onSave ? (
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-3 text-[12px] font-semibold text-[var(--ws-surface)]"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Coba lagi</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* No changes state */}
      {analysis.noChanges ? (
        <section
          aria-label="Tidak ada perubahan"
          className="max-w-[640px] space-y-4 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
        >
          <div className="space-y-1.5">
            <h2 className="text-[16px] font-bold text-[var(--ws-ink)]">Tidak ada perubahan</h2>
            <p className="text-[14px] leading-[1.5] text-[var(--ws-ink-muted)]">
              Teks kedua versi sama. Ubah salah satu input untuk membandingkan versi lainnya.
            </p>
          </div>
          {mode === "preview" && onEditInput ? (
            <button
              type="button"
              onClick={onEditInput}
              className="ws-interactive inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              <span>Ubah input</span>
            </button>
          ) : null}
        </section>
      ) : visibleUnits.length > 0 ? (
        <div
          className={
            mode === "preview"
              ? "grid grid-cols-1 items-start gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_312px] lg:items-stretch lg:overflow-hidden"
              : "grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_312px]"
          }
        >
          {/* Kolom kiri: Kartu perbandingan per pasal (hanya kolom ini yang di-scroll di desktop preview) */}
          <div
            ref={leftPaneRef}
            className={
              mode === "preview"
                ? "min-w-0 space-y-4 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pb-12 lg:pr-1"
                : "min-w-0 space-y-4"
            }
          >
            {visibleUnits.map((unit) => {
              const entry = diffDataById.get(unit.id);
              const isCollapsed = Boolean(collapsedIds[unit.id]);
              return (
                <section
                  key={unit.id}
                  id={`diff-unit-${unit.id}`}
                  aria-label={unit.label}
                  className={`overflow-hidden rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] ${
                    mode === "preview" ? "scroll-mt-28 lg:scroll-mt-2" : "scroll-mt-44"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ws-border)] bg-[var(--ws-bg)]/70 px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        aria-expanded={!isCollapsed}
                        aria-label={isCollapsed ? `Buka ${unit.label}` : `Lipat ${unit.label}`}
                        onClick={() =>
                          setCollapsedIds((prev) => ({ ...prev, [unit.id]: !prev[unit.id] }))
                        }
                        className="ws-interactive flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)]"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>

                      <h3 className="truncate text-[14px] font-semibold text-[var(--ws-ink)]">
                        {unit.label}
                      </h3>
                      {unit.chapterLabel ? (
                        <span className="hidden truncate text-[12.5px] text-[var(--ws-ink-muted)] sm:inline">
                          · {unit.chapterLabel}
                        </span>
                      ) : null}
                    </div>

                    <span className="shrink-0 rounded-[6px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--ws-ink-muted)]">
                      {CHANGE_TYPE_LABELS[unit.changeType]}
                    </span>
                  </div>

                  {!isCollapsed && entry ? (
                    viewMode === "split" ? (
                      <SplitDiffTable
                        rows={entry.splitRows}
                        oldLabel={oldLabel}
                        newLabel={newLabel}
                      />
                    ) : (
                      <UnifiedDiffList rows={entry.splitRows} />
                    )
                  ) : null}
                </section>
              );
            })}
          </div>

          {/* Kolom kanan: Diam (tidak ikut ter-scroll); hanya bagian Ringkasan yang bisa di-scroll */}
          <aside
            className={`flex flex-col gap-4 ${
              mode === "saved"
                ? "lg:sticky lg:top-[168px] lg:max-h-[calc(100dvh-192px)] lg:overflow-hidden"
                : "lg:h-full lg:min-h-0 lg:overflow-hidden lg:pb-6"
            }`}
          >
            <section
              aria-label="Pengaturan tampilan"
              className="shrink-0 space-y-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
            >
              <div
                role="group"
                aria-label="Mode tampilan"
                className="grid grid-cols-2 rounded-[9px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === "split"}
                  onClick={() => setViewMode("split")}
                  className={`ws-interactive inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-[7px] px-2.5 text-[12.5px] font-semibold ${
                    viewMode === "split"
                      ? "bg-[var(--ws-surface)] text-[var(--ws-ink)] shadow-xs"
                      : "text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
                  }`}
                >
                  <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Terpisah</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "unified"}
                  onClick={() => setViewMode("unified")}
                  className={`ws-interactive inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-[7px] px-2.5 text-[12.5px] font-semibold ${
                    viewMode === "unified"
                      ? "bg-[var(--ws-surface)] text-[var(--ws-ink)] shadow-xs"
                      : "text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Menyatu</span>
                </button>
              </div>

              <label className="flex cursor-pointer select-none items-center gap-2.5 text-[13px] font-medium text-[var(--ws-ink)]">
                <input
                  type="checkbox"
                  checked={onlyChanged}
                  onChange={(event) => setOnlyChanged(event.target.checked)}
                  className="custom-checkbox"
                />
                <span>Hanya yang berubah</span>
              </label>
            </section>

            <section
              aria-label="Keterangan warna"
              className="shrink-0 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
            >
              <h2 className="text-[13px] font-semibold text-[var(--ws-ink)]">
                Keterangan warna
              </h2>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--diff-del-bg)] px-2.5 py-1 font-semibold text-[var(--diff-del-ink)]">
                  <span aria-hidden="true">−</span>
                  <span className="line-through">Dihapus</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--diff-add-bg)] px-2.5 py-1 font-semibold text-[var(--diff-add-ink)]">
                  <span aria-hidden="true">+</span>
                  <span>Ditambah</span>
                </span>
              </div>
            </section>

            <section
              aria-label="Ringkasan perubahan"
              className="flex min-h-0 flex-1 flex-col rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)]/50 p-4"
            >
              <h2 className="shrink-0 text-[14px] font-semibold text-[var(--ws-ink)]">
                Ringkasan perubahan
              </h2>

              <div className="mt-2 min-h-0 flex-1 overflow-y-auto pr-1">
                <p className="text-[13px] leading-[1.6] text-[var(--ws-ink)]">
                  {overallSummary}
                </p>

                {conclusions.length > 0 ? (
                  <ul className="mt-3 space-y-2.5">
                    {conclusions.map((item) => (
                      <li
                        key={item.key}
                        className="rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-3 text-[13px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => scrollToUnit(item.unitId)}
                            className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-[var(--ws-ink)] underline-offset-4 hover:underline"
                          >
                            {item.severity ? (
                              <AlertTriangle
                                className="h-3.5 w-3.5 shrink-0 text-[var(--cnl-accent)]"
                                aria-hidden="true"
                              />
                            ) : null}
                            <span className="truncate">{item.unitLabel}</span>
                          </button>
                          {item.severity ? (
                            <span
                              className={`shrink-0 rounded-[6px] px-2 py-0.5 text-[11px] font-semibold ${
                                item.severity === "high"
                                  ? "bg-[var(--diff-warn-bg)] text-[var(--diff-warn-ink)]"
                                  : "bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
                              }`}
                            >
                              {SEVERITY_LABELS[item.severity]}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[var(--ws-ink-muted)]">
                          {item.summary}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-[13px] leading-[1.55] text-[var(--ws-ink-muted)]">
                    Tidak ada perbedaan substantif yang terdeteksi.
                  </p>
                )}
              </div>

              {/* Metadata terpisah dari kesimpulan */}
              <div className="mt-3.5 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--ws-border)] pt-3 text-[11.5px] text-[var(--ws-ink-muted)] ws-tabular">
                <span>{changedCount} dari {totalCount} bagian berubah</span>
                {riskCount > 0 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{riskCount} perlu diwaspadai</span>
                  </>
                ) : null}
              </div>
            </section>
          </aside>
        </div>
      ) : null}

      {showScrollTop ? (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Kembali ke atas"
          className="ws-interactive fixed bottom-14 left-1/2 z-30 inline-flex min-h-[40px] -translate-x-1/2 items-center gap-1.5 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)]/95 px-3.5 text-[12.5px] font-semibold text-[var(--ws-ink)] shadow-[0_6px_20px_rgba(17,18,17,0.14)] backdrop-blur-xs hover:border-[var(--ws-ink)]"
        >
          <ArrowUp className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Kembali ke atas</span>
        </button>
      ) : null}
    </div>
  );
}
