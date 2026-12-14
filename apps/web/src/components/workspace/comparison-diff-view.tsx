"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bookmark,
  Columns2,
  Edit3,
  FileDiff,
  FileText,
  List,
  Loader2,
  MessageSquare,
  Minus,
  Plus,
  RotateCw,
  Rows3,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AnalysisUnit, ChatSession, SandboxAnalyzeResponse } from "@/lib/workspace/contract";
import { RdpuPdfButton } from "@/components/export/download-buttons";
import { clearPendingIntent, readPendingIntent, savePendingIntent } from "./pending-intent";

type RiskFlag = AnalysisUnit["risks"][number];

type DesktopViewMode = "split" | "unified";
type MobileTab = "outline" | "changes" | "analysis";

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

function DelToken({ value }: { value: string }) {
  return (
    <del className="rounded-[4px] bg-[var(--diff-del-bg)] px-1 py-0.5 text-[var(--diff-del-ink)] no-underline">
      <span className="sr-only">Dihapus: </span>
      <span aria-hidden="true" className="select-none font-semibold">{"−\u00A0"}</span>
      <span className="line-through decoration-[1.5px]">{value}</span>
    </del>
  );
}

function InsToken({ value }: { value: string }) {
  return (
    <ins className="rounded-[4px] bg-[var(--diff-add-bg)] px-1 py-0.5 text-[var(--diff-add-ink)] no-underline">
      <span className="sr-only">Ditambah: </span>
      <span aria-hidden="true" className="select-none font-semibold">{"+\u00A0"}</span>
      {value}
    </ins>
  );
}

function DiffLegend() {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px]" aria-label="Keterangan penanda perubahan">
      <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--diff-del-bg)] px-2 py-0.5 font-semibold text-[var(--diff-del-ink)]">
        <span aria-hidden="true">−</span>
        <span className="line-through">Dihapus</span>
      </span>
      <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--diff-add-bg)] px-2 py-0.5 font-semibold text-[var(--diff-add-ink)]">
        <span aria-hidden="true">+</span>
        <span>Ditambah</span>
      </span>
    </div>
  );
}

function SideTextSegments({
  unit,
  side,
}: {
  unit: AnalysisUnit;
  side: "old" | "new";
}) {
  if (side === "old" && unit.changeType === "added") {
    return (
      <p className="text-[13px] italic text-[var(--ws-ink-muted)]">
        Belum ada pada versi lama.
      </p>
    );
  }
  if (side === "new" && unit.changeType === "removed") {
    return (
      <p className="text-[13px] italic text-[var(--ws-ink-muted)]">
        Dihapus pada versi baru.
      </p>
    );
  }

  return (
    <p className="whitespace-pre-wrap break-words text-[14px] leading-[1.7] text-[var(--ws-ink)]">
      {unit.segments.map((segment, index) => {
        if (segment.type === "equal") {
          return <span key={index}>{segment.value}</span>;
        }
        if (side === "old" && segment.type === "del") {
          return <DelToken key={index} value={segment.value} />;
        }
        if (side === "new" && segment.type === "add") {
          return <InsToken key={index} value={segment.value} />;
        }
        return null;
      })}
    </p>
  );
}

function UnifiedSegments({ unit }: { unit: AnalysisUnit }) {
  return (
    <p className="whitespace-pre-wrap break-words text-[14px] leading-[1.75] text-[var(--ws-ink)]">
      {unit.segments.map((segment, index) => {
        if (segment.type === "equal") {
          return <span key={index}>{segment.value}</span>;
        }
        if (segment.type === "del") {
          return <DelToken key={index} value={segment.value} />;
        }
        return <InsToken key={index} value={segment.value} />;
      })}
    </p>
  );
}

function RiskCards({
  unit,
  allUnits,
  onSelectUnit,
}: {
  unit: AnalysisUnit;
  allUnits: AnalysisUnit[];
  onSelectUnit: (id: string) => void;
}) {
  const otherRiskUnits = useMemo(
    () => allUnits.filter((item) => item.id !== unit.id && item.risks.length > 0),
    [allUnits, unit.id],
  );

  return (
    <section
      aria-label="Perlu Diwaspadai"
      className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
    >
      <div className="flex items-center gap-2 text-[var(--ws-ink)]">
        <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--cnl-accent)]" aria-hidden="true" />
        <h2 className="ws-serif text-[22px] leading-[1.2] tracking-[-0.02em]">
          Perlu Diwaspadai
        </h2>
      </div>

      {unit.risks.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">
          Tidak ada temuan risiko kata modal, frasa multitafsir, atau perubahan sanksi pada bagian ini.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {unit.risks.map((flag, index) => (
            <li
              key={`${flag.code}-${index}`}
              className="rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3"
            >
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                  flag.severity === "high"
                    ? "bg-[var(--diff-warn-bg)] text-[var(--diff-warn-ink)]"
                    : "bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
                }`}
              >
                {SEVERITY_LABELS[flag.severity]}
              </span>
              <p className="mt-2 text-[14px] font-semibold leading-[1.35] text-[var(--ws-ink)]">
                {riskTitle(flag)}
              </p>
              <p className="mt-1 text-[13px] leading-[1.45] text-[var(--ws-ink-muted)]">
                {flag.message}
              </p>
            </li>
          ))}
        </ul>
      )}

      {otherRiskUnits.length > 0 ? (
        <div className="mt-4 border-t border-[var(--ws-border)] pt-3">
          <p className="text-[12px] font-semibold text-[var(--ws-ink-muted)]">
            Bagian lain dengan catatan risiko ({otherRiskUnits.length})
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {otherRiskUnits.map((other) => (
              <button
                key={other.id}
                type="button"
                onClick={() => onSelectUnit(other.id)}
                className="ws-interactive inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-2.5 text-[12px] font-medium text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
              >
                <span>{other.label}</span>
                <span className="ws-tabular text-[var(--ws-ink-muted)]">({other.risks.length})</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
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
  const [desktopView, setDesktopView] = useState<DesktopViewMode>("split");
  const [mobileTab, setMobileTab] = useState<MobileTab>("changes");
  const [showDetails, setShowDetails] = useState(false);
  const [startingChat, setStartingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const resumedIntentRef = useRef(false);

  const visibleUnits = useMemo(() => {
    if (!onlyChanged) return analysis.units;
    const changed = analysis.units.filter((unit) => unit.changeType !== "unchanged");
    return changed.length > 0 ? changed : analysis.units;
  }, [analysis.units, onlyChanged]);

  const [selectedId, setSelectedId] = useState<string>(() => visibleUnits[0]?.id ?? "");

  useEffect(() => {
    if (!visibleUnits.some((unit) => unit.id === selectedId)) {
      setSelectedId(visibleUnits[0]?.id ?? "");
    }
  }, [selectedId, visibleUnits]);

  const activeUnit = useMemo(
    () => visibleUnits.find((unit) => unit.id === selectedId) ?? visibleUnits[0] ?? analysis.units[0],
    [analysis.units, selectedId, visibleUnits],
  );

  const startAssistantSession = useCallback(
    async (chatTitle: string, context: { kind: "comparison"; ref: string; unitId?: string; selectedText: string }) => {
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
    if (!comparisonId || !activeUnit || startingChat) return;
    const rawSelection = typeof window !== "undefined"
      ? window.getSelection()?.toString().replace(/\s+/g, " ").trim() ?? ""
      : "";
    const normalizedOld = activeUnit.oldText.replace(/\s+/g, " ").trim();
    const normalizedNew = activeUnit.newText.replace(/\s+/g, " ").trim();
    const selectedText = rawSelection &&
      (normalizedOld.includes(rawSelection) || normalizedNew.includes(rawSelection))
      ? rawSelection
      : normalizedNew || normalizedOld;
    if (!selectedText) return;

    const chatTitle = `${title} — ${activeUnit.label}`.slice(0, 200);
    void startAssistantSession(chatTitle, {
      kind: "comparison",
      ref: comparisonId,
      unitId: activeUnit.id,
      selectedText,
    });
  }

  const changedCount = analysis.units.filter((u) => u.changeType !== "unchanged").length;
  const totalCount = analysis.units.length;
  const { stats } = analysis;

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <h1 className="ws-serif break-words text-[34px] leading-[1.15] tracking-[-0.025em] text-[var(--ws-ink)] lg:text-[45px]">
            {mode === "saved" ? title : "Hasil perbandingan"}
          </h1>
          {subtitle ? (
            <p className="break-words text-[14px] text-[var(--ws-ink-muted)]">{subtitle}</p>
          ) : null}
          {mode === "preview" && onTitleChange ? (
            <div className="pt-1">
              <label htmlFor="comparison-title-input" className="sr-only">
                Judul perbandingan
              </label>
              <input
                id="comparison-title-input"
                type="text"
                maxLength={200}
                value={editableTitle ?? ""}
                onChange={(event) => onTitleChange(event.target.value)}
                placeholder="Judul perbandingan"
                className="w-full max-w-[460px] rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 py-2 text-[16px] font-medium text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] lg:text-[14px]"
              />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mode === "preview" && onEditInput && !analysis.noChanges ? (
            <button
              type="button"
              onClick={onEditInput}
              className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[14px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ubah input</span>
            </button>
          ) : mode === "saved" ? (
            <Link
              href="/asisten?alat=bandingkan"
              className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[14px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              <FileDiff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Bandingkan versi baru</span>
            </Link>
          ) : null}

          {mode === "preview" && onSave ? (
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--ws-ink)] px-5 text-[14px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:opacity-60"
            >
              <Bookmark className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{saving ? "Menyimpan..." : "Simpan hasil"}</span>
            </button>
          ) : null}
          {mode === "saved" && comparisonId ? (
            <RdpuPdfButton comparisonId={comparisonId} />
          ) : null}
          {mode === "saved" && comparisonId && activeUnit ? (
            <button
              type="button"
              onClick={handleAskAssistant}
              disabled={startingChat}
              className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--ws-ink)] px-5 text-[14px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:opacity-60"
            >
              {startingChat ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{startingChat ? "Membuka Juris..." : "Tanya Juris"}</span>
            </button>
          ) : null}
        </div>
      </div>

      {chatError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-3 text-[13px] text-[var(--diff-del-ink)]"
        >
          <span>{chatError}</span>
          <button
            type="button"
            onClick={handleAskAssistant}
            disabled={startingChat}
            className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      ) : null}

      {saveError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-3 text-[13px] text-[var(--diff-del-ink)]"
        >
          <span>{saveError}</span>
          {onSave ? (
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-[var(--ws-surface)]"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Coba lagi</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Progressive disclosure summary bar */}
      {!analysis.noChanges ? (
        <section
          aria-label="Ringkasan perubahan"
          className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="ws-tabular inline-flex items-center gap-1.5 rounded-full bg-[var(--ws-surface-muted)] px-3 py-1 font-semibold text-[var(--ws-ink)]">
                <FileDiff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{stats.changedUnits} bagian berubah</span>
              </span>
              {stats.riskCount > 0 ? (
                <span className="ws-tabular inline-flex items-center gap-1.5 rounded-full bg-[var(--diff-warn-bg)] px-3 py-1 font-semibold text-[var(--diff-warn-ink)]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{stats.riskCount} Perlu Diwaspadai</span>
                </span>
              ) : null}
              {stats.added > 0 || stats.removed > 0 ? (
                <span className="ws-tabular text-[var(--ws-ink-muted)]">
                  +{stats.added} bagian baru · −{stats.removed} bagian dihapus
                </span>
              ) : null}
            </div>

            <button
              type="button"
              aria-expanded={showDetails}
              onClick={() => setShowDetails((prev) => !prev)}
              className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] px-3 text-[12px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              {showDetails ? (
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{showDetails ? "Tutup rincian" : "Rincian ringkasan"}</span>
            </button>
          </div>

          {showDetails ? (
            <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-[var(--ws-border)] pt-3 text-[13px] sm:grid-cols-4">
              <div>
                <dt className="text-[var(--ws-ink-muted)]">Total bagian terbaca</dt>
                <dd className="ws-tabular font-semibold text-[var(--ws-ink)]">{totalCount}</dd>
              </div>
              <div>
                <dt className="text-[var(--ws-ink-muted)]">Bagian berubah</dt>
                <dd className="ws-tabular font-semibold text-[var(--ws-ink)]">{changedCount}</dd>
              </div>
              <div>
                <dt className="text-[var(--ws-ink-muted)]">Ditambah / Dihapus</dt>
                <dd className="ws-tabular font-semibold text-[var(--ws-ink)]">
                  +{stats.added} / −{stats.removed}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--ws-ink-muted)]">Perlu Diwaspadai</dt>
                <dd className="ws-tabular font-semibold text-[var(--ws-ink)]">{stats.riskCount}</dd>
              </div>
            </dl>
          ) : null}
        </section>
      ) : null}

      {/* No changes state (Frame 24) */}
      {analysis.noChanges ? (
        <section
          aria-label="Tidak ada perubahan"
          className="max-w-[700px] space-y-4 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
        >
          <div className="space-y-1.5">
            <h2 className="text-[16px] font-bold text-[var(--ws-ink)]">
              Tidak ada perubahan
            </h2>
            <p className="text-[14px] leading-[1.5] text-[var(--ws-ink-muted)]">
              Teks kedua versi sama. Ubah salah satu input untuk membandingkan versi lainnya.
            </p>
          </div>
          {mode === "preview" && onEditInput ? (
            <button
              type="button"
              onClick={onEditInput}
              className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[14px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              <span>Ubah input</span>
            </button>
          ) : null}
        </section>
      ) : activeUnit ? (
        <>
          {/* Mobile (< 1024px): 3-tab navigation + Unified Diff (Frame 05 HP & 23 HP) */}
          <div className="space-y-4 lg:hidden">
            <div
              role="tablist"
              aria-label="Bagian hasil perbandingan"
              className="flex flex-wrap items-center gap-2"
            >
              {(
                [
                  { key: "outline", label: "Outline", icon: List },
                  { key: "changes", label: "Perubahan", icon: FileDiff },
                  { key: "analysis", label: "Analisis", icon: AlertTriangle },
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
                    className={`ws-interactive inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-semibold ${
                      selected
                        ? "border-[var(--ws-ink)] bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                        : "border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {mobileTab === "outline" ? (
              <section
                aria-label="Daftar pasal"
                className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[15px] font-bold text-[var(--ws-ink)]">
                    <List className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <h2>Daftar pasal</h2>
                  </div>
                  <button
                    type="button"
                    aria-pressed={onlyChanged}
                    onClick={() => setOnlyChanged((prev) => !prev)}
                    className={`ws-interactive min-h-[34px] rounded-full px-2.5 text-[12px] font-semibold ${
                      onlyChanged
                        ? "bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                        : "bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
                    }`}
                  >
                    Hanya berubah
                  </button>
                </div>

                <ul className="mt-3 divide-y divide-[var(--ws-border)]">
                  {visibleUnits.map((unit) => {
                    const selected = unit.id === activeUnit.id;
                    return (
                      <li key={unit.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(unit.id);
                            setMobileTab("changes");
                          }}
                          className={`flex min-h-[52px] w-full items-center justify-between gap-2 px-2 py-2.5 text-left ${
                            selected ? "bg-[var(--ws-surface-muted)]" : ""
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold text-[var(--ws-ink)]">
                              {unit.label}
                            </p>
                            <p className="text-[13px] text-[var(--ws-ink-muted)]">
                              {CHANGE_TYPE_LABELS[unit.changeType]}
                            </p>
                          </div>
                          {unit.risks.length > 0 ? (
                            <span className="shrink-0 rounded-full bg-[var(--diff-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--diff-warn-ink)]">
                              {unit.risks.length} risiko
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            {mobileTab === "changes" ? (
              <div className="space-y-4">
                <section
                  aria-label="Perubahan terpadu"
                  className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="ws-serif text-[25px] leading-[1.2] text-[var(--ws-ink)]">
                        {activeUnit.label}
                      </h2>
                      {activeUnit.chapterLabel ? (
                        <p className="mt-0.5 text-[13px] text-[var(--ws-ink-muted)]">
                          {activeUnit.chapterLabel}
                        </p>
                      ) : null}
                    </div>
                    <DiffLegend />
                  </div>
                  <div className="my-3 h-px bg-[var(--ws-border)]" />
                  <UnifiedSegments unit={activeUnit} />
                </section>

                <RiskCards
                  unit={activeUnit}
                  allUnits={analysis.units}
                  onSelectUnit={(id) => setSelectedId(id)}
                />
              </div>
            ) : null}

            {mobileTab === "analysis" ? (
              <RiskCards
                unit={activeUnit}
                allUnits={analysis.units}
                onSelectUnit={(id) => {
                  setSelectedId(id);
                  setMobileTab("changes");
                }}
              />
            ) : null}
          </div>

          {/* Desktop (>= 1024px): 3-pane Diff Workspace (Frame 05 & 23) */}
          <div className="hidden space-y-4 lg:block">
            <div className="flex items-center justify-between gap-4">
              <DiffLegend />
              <div
                role="group"
                aria-label="Mode tampilan perubahan"
                className="inline-flex rounded-[9px] bg-[var(--ws-surface-muted)] p-1"
              >
                <button
                  type="button"
                  aria-pressed={desktopView === "split"}
                  onClick={() => setDesktopView("split")}
                  className={`ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] px-3 text-[12px] font-semibold ${
                    desktopView === "split"
                      ? "bg-[var(--ws-surface)] text-[var(--ws-ink)] shadow-xs"
                      : "text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Berdampingan</span>
                </button>
                <button
                  type="button"
                  aria-pressed={desktopView === "unified"}
                  onClick={() => setDesktopView("unified")}
                  className={`ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] px-3 text-[12px] font-semibold ${
                    desktopView === "unified"
                      ? "bg-[var(--ws-surface)] text-[var(--ws-ink)] shadow-xs"
                      : "text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
                  }`}
                >
                  <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Terpadu</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-[200px_minmax(0,1fr)_272px] items-start gap-4">
              {/* Left pane: Daftar pasal */}
              <aside
                aria-label="Daftar pasal"
                className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-3"
              >
                <div className="flex items-center gap-2 px-1 text-[15px] font-semibold text-[var(--ws-ink)]">
                  <List className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
                  <h2>Daftar pasal</h2>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={onlyChanged}
                    onClick={() => setOnlyChanged((prev) => !prev)}
                    className={`ws-interactive min-h-[30px] rounded-full px-2.5 text-[12px] font-semibold ${
                      onlyChanged
                        ? "bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                        : "bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
                    }`}
                  >
                    Hanya berubah
                  </button>
                </div>

                <ul className="mt-3 max-h-[460px] divide-y divide-[var(--ws-border)] overflow-y-auto">
                  {visibleUnits.map((unit) => {
                    const selected = unit.id === activeUnit.id;
                    const Icon = unit.changeType === "unchanged" ? FileText : FileDiff;
                    return (
                      <li key={unit.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(unit.id)}
                          aria-current={selected ? "true" : undefined}
                          className={`ws-interactive flex w-full items-start gap-2.5 rounded-[10px] px-2.5 py-2.5 text-left ${
                            selected ? "bg-[var(--ws-surface-muted)]" : "hover:bg-[var(--ws-bg)]"
                          }`}
                        >
                          <Icon className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[14px] font-semibold text-[var(--ws-ink)]" title={unit.label}>
                              {unit.label}
                            </p>
                            <p className="text-[12px] text-[var(--ws-ink-muted)]">
                              {CHANGE_TYPE_LABELS[unit.changeType]}
                              {unit.risks.length > 0 ? ` · ${unit.risks.length} risiko` : ""}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </aside>

              {/* Center pane: Diff */}
              <section
                aria-label="Perubahan pasal"
                className="min-w-0 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="ws-serif text-[26px] leading-[1.2] text-[var(--ws-ink)]">
                      {activeUnit.label}
                    </h2>
                    {activeUnit.chapterLabel ? (
                      <p className="mt-0.5 text-[13px] text-[var(--ws-ink-muted)]">
                        {activeUnit.chapterLabel}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--ws-surface-muted)] px-2.5 py-1 text-[12px] font-semibold text-[var(--ws-ink)]">
                    {CHANGE_TYPE_LABELS[activeUnit.changeType]}
                  </span>
                </div>

                <div className="my-3.5 h-px bg-[var(--ws-border)]" />

                {desktopView === "split" ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="min-w-0 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3.5">
                      <h3 className="mb-2 text-[13px] font-semibold text-[var(--ws-ink)]">
                        {oldLabel}
                      </h3>
                      <SideTextSegments unit={activeUnit} side="old" />
                    </div>
                    <div className="min-w-0 rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3.5">
                      <h3 className="mb-2 text-[13px] font-semibold text-[var(--ws-ink)]">
                        {newLabel}
                      </h3>
                      <SideTextSegments unit={activeUnit} side="new" />
                    </div>
                  </div>
                ) : (
                  <UnifiedSegments unit={activeUnit} />
                )}
              </section>

              {/* Right pane: Perlu Diwaspadai */}
              <RiskCards
                unit={activeUnit}
                allUnits={analysis.units}
                onSelectUnit={(id) => setSelectedId(id)}
              />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
