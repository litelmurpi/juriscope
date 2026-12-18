"use client";

import {
  AlertCircle,
  ArrowLeftRight,
  FileDiff,
  FilePlus2,
  Loader2,
  RotateCw,
  Upload,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  MAX_PDF_BYTES,
  MAX_TEXT_LENGTH,
  type ComparisonDetailResponse,
  type ComparisonSource,
  type SandboxAnalyzeResponse,
  type WorkspaceError,
} from "@/lib/workspace/contract";
import {
  buildQuickExampleInput,
  clearPendingComparisonDraft,
  describeSandboxError,
  formatBytes,
  readPendingComparisonDraft,
  savePendingComparisonDraft,
  type CompareInputMode,
  type SideErrorInfo,
} from "./compare-draft";
import { ComparisonDiffView } from "./comparison-diff-view";
import type { WorkspaceUser } from "./types";

type Step = "input" | "extracting" | "result";

type SideState = {
  mode: CompareInputMode;
  label: string;
  file: File | null;
  fileName: string | null;
  fileSize: number | null;
  text: string;
  extractedFromFile: string | null;
  error: SideErrorInfo | null;
};

function createInitialSide(label: string, mode: CompareInputMode = "pdf"): SideState {
  return {
    mode,
    label,
    file: null,
    fileName: null,
    fileSize: null,
    text: "",
    extractedFromFile: null,
    error: null,
  };
}

function fileFingerprint(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

const COMPARISON_SEQ_KEY = "juriscope:comparison-seq";

function nextGenericComparisonTitle(): string {
  if (typeof window === "undefined") return "Perbandingan #1";
  try {
    const raw = window.localStorage.getItem(COMPARISON_SEQ_KEY);
    const current = raw ? Number.parseInt(raw, 10) : 0;
    const next = Number.isFinite(current) && current > 0 ? current + 1 : 1;
    window.localStorage.setItem(COMPARISON_SEQ_KEY, String(next));
    return `Perbandingan #${next}`;
  } catch {
    return "Perbandingan #1";
  }
}

function isDefaultGenericTitle(value: string): boolean {
  return !value.trim() || value === "Perbandingan versi regulasi" || /^Perbandingan #\d+$/.test(value.trim());
}

function newRetryId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-" + Date.now().toString(16).padStart(12, "0").slice(-12);
}

export function CompareWorkspace({
  user,
  autoSaveOnMount = false,
  initialMode = "pdf",
  sidebarCollapsed = false,
}: {
  user: WorkspaceUser | null;
  autoSaveOnMount?: boolean;
  initialMode?: CompareInputMode;
  sidebarCollapsed?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("input");
  const [oldSide, setOldSide] = useState<SideState>(() => createInitialSide("Versi lama", initialMode));
  const [newSide, setNewSide] = useState<SideState>(() => createInitialSide("Versi baru", initialMode));
  const [title, setTitle] = useState("Perbandingan #1");
  const [source, setSource] = useState<ComparisonSource>("pdf");
  const [analysis, setAnalysis] = useState<SandboxAnalyzeResponse | null>(null);
  const [globalError, setGlobalError] = useState<{ title: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dragOverSide, setDragOverSide] = useState<"old" | "new" | null>(null);
  const [extractingSide, setExtractingSide] = useState<{ old: boolean; new: boolean }>({
    old: false,
    new: false,
  });

  const retryIdRef = useRef<string>(newRetryId());
  const abortRef = useRef<AbortController | null>(null);
  const sideAbortRef = useRef<{ old: AbortController | null; new: AbortController | null }>({
    old: null,
    new: null,
  });
  const didRestoreRef = useRef(false);
  const oldTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const newTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const performSave = useCallback(
    async (payload: {
      retryId: string;
      title: string;
      source: ComparisonSource;
      oldLabel: string;
      newLabel: string;
      oldText: string;
      newText: string;
      oldMode: CompareInputMode;
      newMode: CompareInputMode;
      currentAnalysis?: SandboxAnalyzeResponse;
    }) => {
      setSaving(true);
      setSaveError(null);
      try {
        const response = await fetch("/api/comparisons", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: payload.retryId,
            title: payload.title.trim().slice(0, 200) || "Perbandingan versi regulasi",
            source: payload.source,
            oldLabel: payload.oldLabel.trim().slice(0, 200) || "Versi lama",
            newLabel: payload.newLabel.trim().slice(0, 200) || "Versi baru",
            oldText: payload.oldText,
            newText: payload.newText,
          }),
        });

        if (response.status === 401) {
          savePendingComparisonDraft({
            retryId: payload.retryId,
            title: payload.title,
            source: payload.source,
            oldLabel: payload.oldLabel,
            newLabel: payload.newLabel,
            oldText: payload.oldText,
            newText: payload.newText,
            oldMode: payload.oldMode,
            newMode: payload.newMode,
            analysis: payload.currentAnalysis,
            autoSave: true,
          });
          setSaving(false);
          router.push(`/masuk?callbackURL=${encodeURIComponent("/asisten?alat=bandingkan&simpan=1")}`);
          return;
        }

        if (!response.ok) {
          const errBody = (await response.json().catch(() => null)) as WorkspaceError | null;
          const info = describeSandboxError(errBody?.code ?? "internal_error");
          savePendingComparisonDraft({
            retryId: payload.retryId,
            title: payload.title,
            source: payload.source,
            oldLabel: payload.oldLabel,
            newLabel: payload.newLabel,
            oldText: payload.oldText,
            newText: payload.newText,
            oldMode: payload.oldMode,
            newMode: payload.newMode,
            analysis: payload.currentAnalysis,
            autoSave: false,
          });
          setSaveError(info.message);
          setSaving(false);
          return;
        }

        const saved = (await response.json()) as ComparisonDetailResponse;
        clearPendingComparisonDraft();
        router.push(`/bandingkan/${saved.comparison.id}`);
      } catch {
        setSaveError("Gagal menyimpan ke akun. Periksa koneksi lalu coba lagi.");
        setSaving(false);
      }
    },
    [router],
  );

  // Restore temporary sessionStorage draft (e.g. returning from /masuk?callbackURL=...)
  useEffect(() => {
    if (didRestoreRef.current) return;
    didRestoreRef.current = true;

    const draft = readPendingComparisonDraft();
    if (!draft) return;

    retryIdRef.current = draft.retryId;
    setTitle(draft.title);
    setSource(draft.source);
    setOldSide({
      mode: draft.oldMode,
      label: draft.oldLabel,
      file: null,
      fileName: draft.oldMode === "pdf" ? draft.oldLabel : null,
      fileSize: null,
      text: draft.oldText,
      extractedFromFile: null,
      error: null,
    });
    setNewSide({
      mode: draft.newMode,
      label: draft.newLabel,
      file: null,
      fileName: draft.newMode === "pdf" ? draft.newLabel : null,
      fileSize: null,
      text: draft.newText,
      extractedFromFile: null,
      error: null,
    });

    if (draft.analysis) {
      setAnalysis(draft.analysis);
      setStep("result");
    } else {
      setStep("input");
    }

    if (user && (draft.autoSave || autoSaveOnMount)) {
      void performSave({
        retryId: draft.retryId,
        title: draft.title,
        source: draft.source,
        oldLabel: draft.oldLabel,
        newLabel: draft.newLabel,
        oldText: draft.oldText,
        newText: draft.newText,
        oldMode: draft.oldMode,
        newMode: draft.newMode,
        currentAnalysis: draft.analysis,
      });
    } else if (!user && draft.autoSave) {
      savePendingComparisonDraft({ ...draft, autoSave: false });
    }
  }, [autoSaveOnMount, performSave, user]);

  function updateSide(key: "old" | "new", updater: (prev: SideState) => SideState) {
    if (key === "old") setOldSide(updater);
    else setNewSide(updater);
  }

  useEffect(() => {
    const controllers = sideAbortRef.current;
    return () => {
      controllers.old?.abort();
      controllers.new?.abort();
    };
  }, []);

  function handleFilePicked(key: "old" | "new", file: File | null) {
    if (!file) return;
    setGlobalError(null);
    sideAbortRef.current[key]?.abort();
    sideAbortRef.current[key] = null;
    setExtractingSide((prev) => ({ ...prev, [key]: false }));

    if (!isPdfFile(file)) {
      updateSide(key, (prev) => ({
        ...prev,
        file: null,
        fileName: null,
        fileSize: null,
        extractedFromFile: null,
        error: describeSandboxError("unsupported_format", key),
      }));
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      updateSide(key, (prev) => ({
        ...prev,
        file: null,
        fileName: null,
        fileSize: null,
        extractedFromFile: null,
        error: describeSandboxError("file_too_large", key),
      }));
      return;
    }

    const fp = fileFingerprint(file);
    updateSide(key, (prev) => ({
      ...prev,
      mode: "pdf",
      label: file.name,
      file,
      fileName: file.name,
      fileSize: file.size,
      extractedFromFile: null,
      error: null,
    }));

    const controller = new AbortController();
    sideAbortRef.current[key] = controller;
    setExtractingSide((prev) => ({ ...prev, [key]: true }));

    void extractSinglePdf(key, file, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if ("error" in result) {
          updateSide(key, (prev) => ({
            ...prev,
            file: null,
            fileName: null,
            fileSize: null,
            extractedFromFile: null,
            error: result.error,
          }));
          return;
        }
        updateSide(key, (prev) => ({
          ...prev,
          text: result.text,
          extractedFromFile: fp,
          error:
            result.text.length > MAX_TEXT_LENGTH
              ? describeSandboxError("text_too_long", key)
              : null,
        }));
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        updateSide(key, (prev) => ({
          ...prev,
          file: null,
          fileName: null,
          fileSize: null,
          extractedFromFile: null,
          error: {
            code: "network_error",
            title: "Koneksi terganggu saat membaca PDF",
            message: "Silakan unggah ulang berkas atau tempel teks secara langsung.",
            suggestPaste: true,
          },
        }));
      })
      .finally(() => {
        if (sideAbortRef.current[key] === controller) {
          sideAbortRef.current[key] = null;
          setExtractingSide((prev) => ({ ...prev, [key]: false }));
        }
      });
  }

  function handleSwapSides() {
    if (extractingSide.old || extractingSide.new) return;
    setGlobalError(null);
    setOldSide((prevOld) => {
      const nextOld: SideState = {
        ...newSide,
        label: newSide.fileName ? newSide.fileName : newSide.label === "Versi baru" ? "Versi lama" : newSide.label,
      };
      setNewSide({
        ...prevOld,
        label: prevOld.fileName ? prevOld.fileName : prevOld.label === "Versi lama" ? "Versi baru" : prevOld.label,
      });
      return nextOld;
    });
  }

  function handleLoadQuickExample() {
    const sample = buildQuickExampleInput();
    setGlobalError(null);
    setSaveError(null);
    setTitle(sample.title);
    setSource("paste");
    setOldSide({
      mode: "paste",
      label: sample.oldLabel,
      file: null,
      fileName: null,
      fileSize: null,
      text: sample.oldText,
      extractedFromFile: null,
      error: null,
    });
    setNewSide({
      mode: "paste",
      label: sample.newLabel,
      file: null,
      fileName: null,
      fileSize: null,
      text: sample.newText,
      extractedFromFile: null,
      error: null,
    });
  }

  function validateInputSide(side: SideState, key: "old" | "new"): SideErrorInfo | null {
    if (side.mode === "pdf") {
      if (side.file) return null;
      if (side.text.trim()) return null;
      return describeSandboxError("empty_input", key);
    }
    if (!side.text.trim()) return describeSandboxError("empty_input", key);
    if (side.text.length > MAX_TEXT_LENGTH) return describeSandboxError("text_too_long", key);
    return null;
  }

  async function extractSinglePdf(
    sideKey: "old" | "new",
    file: File,
    signal: AbortSignal,
  ): Promise<{ text: string } | { error: SideErrorInfo }> {
    const form = new FormData();
    if (sideKey === "old") {
      form.set("oldFile", file);
      form.set("newText", ".");
    } else {
      form.set("oldText", ".");
      form.set("newFile", file);
    }

    const response = await fetch("/api/sandbox/analyze", {
      method: "POST",
      body: form,
      signal,
    });
    const payload = (await response.json().catch(() => null)) as
      | SandboxAnalyzeResponse
      | WorkspaceError
      | null;

    if (response.ok && payload && "units" in payload) {
      return { text: sideKey === "old" ? payload.oldText : payload.newText };
    }
    const err = payload && "code" in payload ? payload : null;
    return { error: describeSandboxError(err?.code ?? "internal_error", sideKey) };
  }

  async function handleCompare() {
    setGlobalError(null);
    const oldErr = validateInputSide(oldSide, "old");
    const newErr = validateInputSide(newSide, "new");
    if (oldErr || newErr) {
      if (oldErr) updateSide("old", (prev) => ({ ...prev, error: oldErr }));
      if (newErr) updateSide("new", (prev) => ({ ...prev, error: newErr }));
      return;
    }

    const oldNeedsExtract =
      oldSide.mode === "pdf" &&
      oldSide.file !== null &&
      oldSide.extractedFromFile !== fileFingerprint(oldSide.file);
    const newNeedsExtract =
      newSide.mode === "pdf" &&
      newSide.file !== null &&
      newSide.extractedFromFile !== fileFingerprint(newSide.file);

    const nextSource: ComparisonSource =
      oldSide.mode === "pdf" || newSide.mode === "pdf" ? "pdf" : "paste";
    setSource(nextSource);

    if (isDefaultGenericTitle(title)) {
      setTitle(nextGenericComparisonTitle());
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setStep("extracting");

    try {
      const combinedSize =
        (oldNeedsExtract && oldSide.file ? oldSide.file.size : 0) +
        (newNeedsExtract && newSide.file ? newSide.file.size : 0);

      // Keep total multipart body under Vercel's 4.5 MB limit.
      if (oldNeedsExtract && newNeedsExtract && oldSide.file && newSide.file && combinedSize <= MAX_PDF_BYTES) {
        const form = new FormData();
        form.set("oldFile", oldSide.file);
        form.set("newFile", newSide.file);
        const response = await fetch("/api/sandbox/analyze", {
          method: "POST",
          body: form,
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => null)) as
          | SandboxAnalyzeResponse
          | WorkspaceError
          | null;

        if (response.ok && payload && "units" in payload) {
          const oldFp = fileFingerprint(oldSide.file);
          const newFp = fileFingerprint(newSide.file);
          setOldSide((prev) => ({ ...prev, text: payload.oldText, extractedFromFile: oldFp, error: null }));
          setNewSide((prev) => ({ ...prev, text: payload.newText, extractedFromFile: newFp, error: null }));
          retryIdRef.current = newRetryId();
          setSaveError(null);
          setAnalysis(payload);
          setStep("result");
          return;
        }

        const err = payload && "code" in payload ? payload : null;
        if (err?.oldText && oldSide.file) {
          const oldFp = fileFingerprint(oldSide.file);
          setOldSide((prev) => ({ ...prev, text: err.oldText!, extractedFromFile: oldFp, error: null }));
        }
        if (err?.newText && newSide.file) {
          const newFp = fileFingerprint(newSide.file);
          setNewSide((prev) => ({ ...prev, text: err.newText!, extractedFromFile: newFp, error: null }));
        }
        const failSide = err?.side;
        const errInfo = describeSandboxError(err?.code ?? "internal_error", failSide);
        if (failSide === "old") {
          setOldSide((prev) => ({ ...prev, error: errInfo }));
        } else if (failSide === "new") {
          setNewSide((prev) => ({ ...prev, error: errInfo }));
        } else {
          setGlobalError({ title: errInfo.title, message: errInfo.message });
        }
        setStep("input");
        return;
      }

      let resolvedOldText = oldSide.text;
      let resolvedNewText = newSide.text;

      if (oldNeedsExtract && oldSide.file) {
        const result = await extractSinglePdf("old", oldSide.file, controller.signal);
        if ("error" in result) {
          setOldSide((prev) => ({ ...prev, error: result.error }));
          setStep("input");
          return;
        }
        const oldFp = fileFingerprint(oldSide.file);
        resolvedOldText = result.text;
        setOldSide((prev) => ({ ...prev, text: result.text, extractedFromFile: oldFp, error: null }));
      }

      if (newNeedsExtract && newSide.file) {
        const result = await extractSinglePdf("new", newSide.file, controller.signal);
        if ("error" in result) {
          setNewSide((prev) => ({ ...prev, error: result.error }));
          setStep("input");
          return;
        }
        const newFp = fileFingerprint(newSide.file);
        resolvedNewText = result.text;
        setNewSide((prev) => ({ ...prev, text: result.text, extractedFromFile: newFp, error: null }));
      }

      const oldTextErr =
        !resolvedOldText.trim()
          ? describeSandboxError("empty_input", "old")
          : resolvedOldText.length > MAX_TEXT_LENGTH
            ? describeSandboxError("text_too_long", "old")
            : null;
      const newTextErr =
        !resolvedNewText.trim()
          ? describeSandboxError("empty_input", "new")
          : resolvedNewText.length > MAX_TEXT_LENGTH
            ? describeSandboxError("text_too_long", "new")
            : null;

      if (oldTextErr || newTextErr) {
        if (oldTextErr) setOldSide((prev) => ({ ...prev, error: oldTextErr }));
        if (newTextErr) setNewSide((prev) => ({ ...prev, error: newTextErr }));
        setStep("input");
        return;
      }

      const response = await fetch("/api/sandbox/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldText: resolvedOldText, newText: resolvedNewText }),
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => null)) as
        | SandboxAnalyzeResponse
        | WorkspaceError
        | null;

      if (!response.ok || !payload || !("units" in payload)) {
        const err = payload && "code" in payload ? payload : null;
        const info = describeSandboxError(err?.code ?? "internal_error", err?.side);
        setGlobalError({ title: info.title, message: info.message });
        setStep("input");
        return;
      }

      retryIdRef.current = newRetryId();
      setSaveError(null);
      setAnalysis(payload);
      setStep("result");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setStep("input");
        return;
      }
      setGlobalError({
        title: "Koneksi terganggu saat membaca dokumen",
        message: "Berkas dan teks Anda tetap tersimpan. Silakan coba lagi.",
      });
      setStep("input");
    } finally {
      abortRef.current = null;
    }
  }

  function handleSaveResult() {
    if (!analysis) return;
    if (!user) {
      savePendingComparisonDraft({
        retryId: retryIdRef.current,
        title,
        source,
        oldLabel: oldSide.label,
        newLabel: newSide.label,
        oldText: analysis.oldText,
        newText: analysis.newText,
        oldMode: oldSide.mode,
        newMode: newSide.mode,
        analysis,
        autoSave: true,
      });
      router.push(`/masuk?callbackURL=${encodeURIComponent("/asisten?alat=bandingkan&simpan=1")}`);
      return;
    }

    void performSave({
      retryId: retryIdRef.current,
      title,
      source,
      oldLabel: oldSide.label,
      newLabel: newSide.label,
      oldText: analysis.oldText,
      newText: analysis.newText,
      oldMode: oldSide.mode,
      newMode: newSide.mode,
      currentAnalysis: analysis,
    });
  }

  // Step: Extracting (Frame 26)
  if (step === "extracting") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-12 pt-16 sm:px-8 lg:px-10 lg:py-10">
        <div className="mx-auto my-auto w-full max-w-[560px] space-y-6">
          <div className="flex flex-col items-center">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 items-center justify-center rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-bg)] text-[var(--ws-ink)] shadow-[0_2px_10px_rgba(17,18,17,0.05)]"
            >
              <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" />
            </span>
            <h1 className="ws-serif mt-3.5 text-center text-[28px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] sm:text-[32px]">
              Menyiapkan perbandingan
            </h1>
            <p className="mt-1 text-center text-[13px] font-medium text-[var(--ws-ink-muted)]">
              Dokumen versi lama dan versi baru sedang dibaca dan dianalisis perubahannya.
            </p>
          </div>

          <section
            role="status"
            aria-live="polite"
            className="flex flex-col items-center gap-4 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5 text-center shadow-[0_2px_12px_rgba(17,18,17,0.05)]"
          >
            <div className="space-y-1">
              <h2 className="text-[15px] font-semibold text-[var(--ws-ink)]">Membandingkan dua dokumen</h2>
              <p className="text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">
                Proses ini biasanya berlangsung beberapa detik.
              </p>
            </div>

            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="ws-interactive inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              Batalkan
            </button>
          </section>
        </div>
      </div>
    );
  }

  // Step: Diff Result (Frame 05, 23, 24)
  if (step === "result" && analysis) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-12 pt-0 sm:px-8 lg:overflow-hidden lg:px-10 lg:pb-0">
        <div className="mx-auto flex min-h-0 w-full max-w-[1040px] flex-1 flex-col">
          <ComparisonDiffView
            title={title}
            subtitle={`${oldSide.label} / ${newSide.label}`}
            oldLabel={oldSide.label}
            newLabel={newSide.label}
            analysis={analysis}
            mode="preview"
            editableTitle={title}
            onTitleChange={setTitle}
            saving={saving}
            saveError={saveError}
            onSave={handleSaveResult}
            onEditInput={() => {
              setSaveError(null);
              setGlobalError(null);
              setStep("input");
            }}
          />
        </div>
      </div>
    );
  }

  // Step: Full-screen split notepad input
  const hasPreservedOtherSide =
    (oldSide.error && (newSide.file || newSide.text.trim())) ||
    (newSide.error && (oldSide.file || oldSide.text.trim()));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--ws-surface)]">
      {/* Topbar pixel-aligned with sidebar topbar (h-[52px] on desktop) */}
      <header
        className={`flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-[var(--ws-border)] bg-[var(--ws-surface)]/95 pr-4 backdrop-blur-xs sm:pr-6 lg:h-[52px] ${
          sidebarCollapsed ? "pl-16" : "pl-16 lg:pl-6"
        }`}
      >
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-semibold leading-[1.4] text-[var(--ws-ink)] sm:text-[16px]">
            Apa yang berubah?
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-3.5">
          <button
            type="button"
            onClick={handleLoadQuickExample}
            className="text-[13px] font-medium text-[var(--ws-ink-muted)] underline-offset-4 transition-colors hover:text-[var(--ws-ink)] hover:underline"
          >
            Contoh cepat
          </button>

          <button
            type="button"
            onClick={() => void handleCompare()}
            disabled={extractingSide.old || extractingSide.new}
            className="ws-interactive inline-flex h-[34px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-3.5 text-[13px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {extractingSide.old || extractingSide.new ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <FileDiff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {extractingSide.old || extractingSide.new ? "Membaca PDF..." : "Bandingkan"}
            </span>
          </button>
        </div>
      </header>

      {globalError ? (
        <div
          role="alert"
          className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--diff-del-ink)]/25 bg-[var(--diff-del-bg)] px-4 py-2.5 text-[13px] text-[var(--diff-del-ink)] sm:px-6"
        >
          <div>
            <span className="font-semibold">{globalError.title}: </span>
            <span>{globalError.message}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleCompare()}
            className="ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-3.5 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      ) : null}

      {/* Full-screen 50/50 split notepad with floating center swap trigger */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <button
          type="button"
          onClick={handleSwapSides}
          disabled={extractingSide.old || extractingSide.new}
          aria-label="Tukar Versi lama dan Versi baru"
          title="Tukar Versi lama dan Versi baru"
          className="ws-interactive hidden h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)] shadow-[0_2px_10px_rgba(17,18,17,0.08)] hover:border-[var(--ws-ink)] hover:bg-[var(--ws-bg)] disabled:cursor-not-allowed disabled:opacity-45 lg:absolute lg:left-1/2 lg:top-1/2 lg:z-20 lg:flex lg:-translate-x-1/2 lg:-translate-y-1/2"
        >
          <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-[var(--ws-border)] overflow-y-auto lg:grid-cols-2 lg:divide-x lg:divide-y-0 lg:overflow-hidden">

        {(
          [
            {
              key: "old" as const,
              heading: "Versi lama",
              dotClass: "bg-[#c94a4a]",
              state: oldSide,
              textareaRef: oldTextareaRef,
            },
            {
              key: "new" as const,
              heading: "Versi baru",
              dotClass: "bg-[#2d8a5b]",
              state: newSide,
              textareaRef: newTextareaRef,
            },
          ]
        ).map(({ key, heading, dotClass, state, textareaRef }) => {
          const inputId = `pdf-upload-${key}`;
          const textId = `paste-text-${key}`;
          const hasContent = Boolean(state.fileName || state.text.trim());
          return (
            <section
              key={key}
              aria-label={heading}
              onDragOver={(event) => {
                event.preventDefault();
                if (dragOverSide !== key) setDragOverSide(key);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDragOverSide(null);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDragOverSide(null);
                const dropped = event.dataTransfer.files[0] ?? null;
                handleFilePicked(key, dropped);
              }}
              className="relative flex min-h-[340px] flex-1 flex-col bg-[var(--ws-surface)] lg:min-h-0"
            >
              <input
                id={inputId}
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  handleFilePicked(key, file);
                }}
              />

              {/* Pane notepad sub-header */}
              <div className="flex min-h-[44px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--ws-border)] bg-[var(--ws-bg)]/70 px-4 py-2 sm:px-5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
                  <h2
                    className="truncate text-[13px] font-semibold text-[var(--ws-ink)]"
                    title={state.fileName ?? heading}
                  >
                    {state.fileName ?? heading}
                  </h2>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {key === "old" ? (
                    <button
                      type="button"
                      onClick={handleSwapSides}
                      disabled={extractingSide.old || extractingSide.new}
                      aria-label="Tukar Versi lama dan Versi baru"
                      className="ws-interactive inline-flex min-h-[28px] items-center gap-1 rounded-[8px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-2 text-[11.5px] font-medium text-[var(--ws-ink-muted)] hover:border-[var(--ws-ink)] hover:text-[var(--ws-ink)] disabled:opacity-40 lg:hidden"
                    >
                      <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                      <span>Tukar</span>
                    </button>
                  ) : null}
                  {hasContent || extractingSide[key] ? (
                    <button
                      type="button"
                      aria-label={`Hapus isi ${state.fileName ?? heading}`}
                      title="Hapus"
                      onClick={() => {
                        sideAbortRef.current[key]?.abort();
                        sideAbortRef.current[key] = null;
                        setExtractingSide((prev) => ({ ...prev, [key]: false }));
                        updateSide(key, () => createInitialSide(heading, "paste"));
                      }}
                      className="ws-interactive flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Inline error strip if any */}
              {state.error ? (
                <div
                  role="alert"
                  className="mx-4 mt-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--diff-del-ink)]/25 bg-[var(--diff-del-bg)]/60 px-3.5 py-2 text-[12.5px] text-[var(--diff-del-ink)] sm:mx-5"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <span className="font-semibold">{state.error.title}. </span>
                      <span>{state.error.message}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSide(key, (prev) => ({ ...prev, error: null }))}
                    className="ws-interactive rounded-[8px] border border-[var(--diff-del-ink)]/30 bg-[var(--ws-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--ws-ink)]"
                  >
                    Tutup
                  </button>
                </div>
              ) : null}

              {/* Pane body: Extracting PDF state OR full-bleed notepad textarea */}
              {extractingSide[key] ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
                >
                  <Loader2
                    className="h-6 w-6 animate-spin text-[var(--ws-ink)] motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <p className="text-[14px] font-semibold text-[var(--ws-ink)]">
                      Membaca isi PDF...
                    </p>
                    {state.fileName ? (
                      <p className="max-w-[320px] truncate text-[12.5px] text-[var(--ws-ink-muted)]">
                        {state.fileName}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sideAbortRef.current[key]?.abort();
                      sideAbortRef.current[key] = null;
                      setExtractingSide((prev) => ({ ...prev, [key]: false }));
                      updateSide(key, (prev) => ({
                        ...prev,
                        file: null,
                        fileName: null,
                        fileSize: null,
                        extractedFromFile: null,
                      }));
                    }}
                    className="ws-interactive inline-flex min-h-[34px] items-center rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                  >
                    Batalkan
                  </button>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <label htmlFor={textId} className="sr-only">
                    Teks {heading.toLowerCase()}
                  </label>
                  <textarea
                    ref={textareaRef}
                    id={textId}
                    value={state.text}
                    onChange={(event) => {
                      const val = event.target.value;
                      updateSide(key, (prev) => ({
                        ...prev,
                        label: prev.label === heading || prev.fileName ? (prev.fileName || heading) : prev.label,
                        text: val,
                        error:
                          val.length > MAX_TEXT_LENGTH
                            ? describeSandboxError("text_too_long", key)
                            : null,
                      }));
                    }}
                    placeholder={`Ketik atau tempel teks ${heading.toLowerCase()} di sini, atau seret berkas PDF ke area ini...`}
                    className="ws-notepad-textarea h-full min-h-[240px] w-full flex-1 resize-none bg-transparent px-4 py-3.5 text-[15px] leading-[1.75] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)]/65 outline-none focus:outline-none focus-visible:outline-none sm:px-5 lg:min-h-0 lg:text-[14.5px]"
                  />
                </div>
              )}

              {/* Bottom-left muted character counter + bottom-right standout upload button */}
              <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-1.5 sm:px-5">
                <span className="ws-tabular text-[11.5px] text-[var(--ws-ink-muted)]/55">
                  {state.text.length.toLocaleString("id-ID")} / 50.000 karakter
                </span>
                <label
                  htmlFor={inputId}
                  title={state.fileName ? `Ganti PDF (${state.fileName})` : `Unggah PDF untuk ${heading}`}
                  className="ws-interactive inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-[var(--ws-ink)]/25 bg-[var(--ws-bg)] px-3 text-[12.5px] font-semibold text-[var(--ws-ink)] shadow-[0_1px_2px_rgba(17,18,17,0.04)] hover:border-[var(--ws-ink)] hover:bg-[var(--ws-surface-muted)]"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{state.fileName ? "Ganti PDF" : "Unggah PDF"}</span>
                </label>
              </div>

              {/* Full-pane PDF drag overlay */}
              {dragOverSide === key ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-2 rounded-[12px] border-2 border-dashed border-[var(--ws-ink)] bg-[var(--ws-bg)]/90 text-center backdrop-blur-[2px]"
                >
                  <FilePlus2 className="h-7 w-7 text-[var(--ws-ink)]" strokeWidth={1.6} />
                  <p className="text-[14.5px] font-semibold text-[var(--ws-ink)]">
                    Lepaskan berkas PDF untuk {heading}
                  </p>
                </div>
              ) : null}
            </section>
          );
        })}
        </div>
      </div>

      {hasPreservedOtherSide ? (
        <div className="shrink-0 border-t border-[var(--ws-border)] bg-[var(--ws-bg)]/60 px-4 py-1.5 text-center text-[12px] text-[var(--ws-ink-muted)]">
          Input pada sisi lainnya tetap tersimpan.
        </div>
      ) : null}
    </div>
  );
}
