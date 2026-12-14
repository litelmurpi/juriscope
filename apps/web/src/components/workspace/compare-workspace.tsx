"use client";

import {
  AlertCircle,
  BookOpen,
  Check,
  Clipboard,
  Edit3,
  FileDiff,
  FilePlus2,
  FileText,
  Loader2,
  RotateCw,
  Trash2,
  Upload,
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

type Step = "input" | "extracting" | "review" | "result";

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

function deriveDefaultTitle(oldSide: SideState, newSide: SideState): string {
  if (oldSide.fileName && newSide.fileName) {
    return `${oldSide.fileName} vs ${newSide.fileName}`.slice(0, 200);
  }
  return "Perbandingan versi regulasi";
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
}: {
  user: WorkspaceUser | null;
  autoSaveOnMount?: boolean;
  initialMode?: CompareInputMode;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("input");
  const [oldSide, setOldSide] = useState<SideState>(() => createInitialSide("Versi lama", initialMode));
  const [newSide, setNewSide] = useState<SideState>(() => createInitialSide("Versi baru", initialMode));
  const [title, setTitle] = useState("Perbandingan versi regulasi");
  const [source, setSource] = useState<ComparisonSource>("pdf");
  const [analysis, setAnalysis] = useState<SandboxAnalyzeResponse | null>(null);
  const [analyzingReview, setAnalyzingReview] = useState(false);
  const [globalError, setGlobalError] = useState<{ title: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dragOverSide, setDragOverSide] = useState<"old" | "new" | null>(null);

  const retryIdRef = useRef<string>(newRetryId());
  const abortRef = useRef<AbortController | null>(null);
  const didRestoreRef = useRef(false);
  const oldTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const newTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const oldReviewRef = useRef<HTMLTextAreaElement | null>(null);
  const newReviewRef = useRef<HTMLTextAreaElement | null>(null);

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
      setStep("review");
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

  function handleFilePicked(key: "old" | "new", file: File | null) {
    if (!file) return;
    setGlobalError(null);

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
  }

  function handleSwitchMode(key: "old" | "new", nextMode: CompareInputMode) {
    setGlobalError(null);
    updateSide(key, (prev) => ({
      ...prev,
      mode: nextMode,
      error: null,
    }));
    if (nextMode === "paste") {
      requestAnimationFrame(() => {
        (key === "old" ? oldTextareaRef : newTextareaRef).current?.focus();
      });
    }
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

  async function handleProceedToReview() {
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

    if (title === "Perbandingan versi regulasi") {
      setTitle(deriveDefaultTitle(oldSide, newSide));
    }

    if (!oldNeedsExtract && !newNeedsExtract) {
      setStep("review");
      return;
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
          setAnalysis(payload);
          setStep("review");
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

      if (oldNeedsExtract && oldSide.file) {
        const result = await extractSinglePdf("old", oldSide.file, controller.signal);
        if ("error" in result) {
          setOldSide((prev) => ({ ...prev, error: result.error }));
          setStep("input");
          return;
        }
        const oldFp = fileFingerprint(oldSide.file);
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
        setNewSide((prev) => ({ ...prev, text: result.text, extractedFromFile: newFp, error: null }));
      }

      setStep("review");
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

  async function handleAnalyzeReviewed() {
    setGlobalError(null);
    const oldErr =
      !oldSide.text.trim()
        ? describeSandboxError("empty_input", "old")
        : oldSide.text.length > MAX_TEXT_LENGTH
          ? describeSandboxError("text_too_long", "old")
          : null;
    const newErr =
      !newSide.text.trim()
        ? describeSandboxError("empty_input", "new")
        : newSide.text.length > MAX_TEXT_LENGTH
          ? describeSandboxError("text_too_long", "new")
          : null;

    if (oldErr || newErr) {
      if (oldErr) setOldSide((prev) => ({ ...prev, error: oldErr }));
      if (newErr) setNewSide((prev) => ({ ...prev, error: newErr }));
      return;
    }

    setAnalyzingReview(true);
    try {
      const response = await fetch("/api/sandbox/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldText: oldSide.text, newText: newSide.text }),
      });
      const payload = (await response.json().catch(() => null)) as
        | SandboxAnalyzeResponse
        | WorkspaceError
        | null;

      if (!response.ok || !payload || !("units" in payload)) {
        const err = payload && "code" in payload ? payload : null;
        const info = describeSandboxError(err?.code ?? "internal_error", err?.side);
        setGlobalError({ title: info.title, message: info.message });
        return;
      }

      retryIdRef.current = newRetryId();
      setSaveError(null);
      setAnalysis(payload);
      setStep("result");
    } catch {
      setGlobalError({
        title: "Gagal menganalisis teks",
        message: "Koneksi terganggu. Teks yang sudah Anda sunting tetap tersimpan.",
      });
    } finally {
      setAnalyzingReview(false);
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
      <div className="space-y-6">
        <h1 className="ws-serif text-[34px] leading-[1.15] tracking-[-0.025em] text-[var(--ws-ink)] lg:text-[45px]">
          Menyiapkan perbandingan
        </h1>

        <section
          role="status"
          aria-live="polite"
          className="max-w-[700px] space-y-4 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
        >
          <div className="flex items-start gap-3">
            <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin motion-reduce:animate-none text-[var(--ws-ink)]" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-[16px] font-bold text-[var(--ws-ink)]">Membaca dua dokumen</h2>
              <p className="text-[14px] leading-[1.5] text-[var(--ws-ink-muted)]">
                Teks versi lama dan versi baru sedang disiapkan untuk ditinjau.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="ws-interactive inline-flex min-h-[44px] items-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[14px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
          >
            Batalkan
          </button>
        </section>
      </div>
    );
  }

  // Step: Review extracted text (Frame 03)
  if (step === "review") {
    return (
      <div className="space-y-6">
        <h1 className="ws-serif text-[34px] leading-[1.15] tracking-[-0.025em] text-[var(--ws-ink)] lg:text-[45px]">
          Tinjau teks
        </h1>

        {globalError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-3 text-[13px] text-[var(--diff-del-ink)]"
          >
            <div>
              <p className="font-semibold">{globalError.title}</p>
              <p>{globalError.message}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleAnalyzeReviewed()}
              disabled={analyzingReview}
              className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-4 text-[12px] font-semibold text-[var(--ws-surface)]"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Coba lagi</span>
            </button>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {(
            [
              { key: "old" as const, heading: "Versi lama", state: oldSide, ref: oldReviewRef },
              { key: "new" as const, heading: "Versi baru", state: newSide, ref: newReviewRef },
            ]
          ).map(({ key, heading, state, ref }) => (
            <section
              key={key}
              aria-label={`Tinjau ${heading}`}
              className="flex flex-col rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[17px] font-semibold text-[var(--ws-ink)]">
                  <FileText className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]" aria-hidden="true" />
                  <h2>{heading}</h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--diff-add-bg)] px-2.5 py-1 text-[12px] font-semibold text-[var(--diff-add-ink)]">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  <span>Siap</span>
                </span>
              </div>

              <div className="my-3 h-px bg-[var(--ws-border)]" />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--ws-ink-muted)]">
                <span className="truncate" title={state.fileName ?? state.label}>
                  {state.fileName ?? "Teks tempelan"}
                </span>
                <span className="ws-tabular">
                  {state.text.length.toLocaleString("id-ID")} / 50.000 karakter
                </span>
              </div>

              <label htmlFor={`review-text-${key}`} className="sr-only">
                Sunting teks {heading}
              </label>
              <textarea
                ref={ref}
                id={`review-text-${key}`}
                value={state.text}
                onChange={(event) => {
                  const val = event.target.value;
                  updateSide(key, (prev) => ({
                    ...prev,
                    text: val,
                    error:
                      val.length > MAX_TEXT_LENGTH
                        ? describeSandboxError("text_too_long", key)
                        : null,
                  }));
                }}
                rows={7}
                className="mt-3 w-full resize-y rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3 text-[16px] leading-[1.6] text-[var(--ws-ink)] lg:text-[14px]"
              />

              {state.error ? (
                <p role="alert" className="mt-2 text-[13px] font-medium text-[var(--diff-del-ink)]">
                  {state.error.message}
                </p>
              ) : null}

              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => ref.current?.focus()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-semibold text-[var(--ws-ink)] hover:underline hover:underline-offset-4"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit teks</span>
                </button>
              </div>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setGlobalError(null);
              setStep("input");
            }}
            className="ws-interactive inline-flex min-h-[44px] items-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-5 text-[14px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
          >
            Kembali ke input
          </button>

          <button
            type="button"
            onClick={() => void handleAnalyzeReviewed()}
            disabled={analyzingReview}
            className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--ws-ink)] px-5 text-[14px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:opacity-60"
          >
            {analyzingReview ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <FileDiff className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{analyzingReview ? "Menganalisis..." : "Lihat Perubahan"}</span>
          </button>
        </div>
      </div>
    );
  }

  // Step: Diff Result (Frame 05, 23, 24)
  if (step === "result" && analysis) {
    return (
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
          setStep("review");
        }}
      />
    );
  }

  // Step: Input (Frame 02, 04, 19, 25)
  const hasPreservedOtherSide =
    (oldSide.error && (newSide.file || newSide.text.trim())) ||
    (newSide.error && (oldSide.file || oldSide.text.trim()));

  return (
    <div className="space-y-6">
      <h1 className="ws-serif text-[34px] leading-[1.15] tracking-[-0.025em] text-[var(--ws-ink)] lg:text-[45px]">
        Bandingkan versi
      </h1>

      {globalError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-3 text-[13px] text-[var(--diff-del-ink)]"
        >
          <div>
            <p className="font-semibold">{globalError.title}</p>
            <p>{globalError.message}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleProceedToReview()}
            className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-4 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {(
          [
            {
              key: "old" as const,
              heading: "Versi lama",
              state: oldSide,
              textareaRef: oldTextareaRef,
            },
            {
              key: "new" as const,
              heading: "Versi baru",
              state: newSide,
              textareaRef: newTextareaRef,
            },
          ]
        ).map(({ key, heading, state, textareaRef }) => {
          const inputId = `pdf-upload-${key}`;
          const textId = `paste-text-${key}`;
          return (
            <section
              key={key}
              aria-label={heading}
              className="flex flex-col rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[18px] font-semibold text-[var(--ws-ink)]">{heading}</h2>
                {state.mode === "paste" ? (
                  <button
                    type="button"
                    onClick={() => handleSwitchMode(key, "pdf")}
                    className="ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[12.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Unggah PDF</span>
                  </button>
                ) : null}
              </div>

              {state.mode === "pdf" ? (
                <div className="mt-4 flex flex-1 flex-col">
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

                  {state.error ? (
                    <div
                      role="alert"
                      className="flex flex-1 flex-col justify-between space-y-4 rounded-[14px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)]/40 p-5"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--diff-del-ink)]"
                          aria-hidden="true"
                        />
                        <div className="space-y-1">
                          <p className="text-[15px] font-semibold text-[var(--ws-ink)]">
                            {state.error.title}
                          </p>
                          <p className="text-[13px] leading-[1.45] text-[var(--ws-ink-muted)]">
                            {state.error.message}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <label
                          htmlFor={inputId}
                          className="ws-interactive inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                        >
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          <span>Pilih file</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSwitchMode(key, "paste")}
                          className={`ws-interactive inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold ${
                            state.error.suggestPaste
                              ? "bg-[var(--ws-ink)] text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85"
                              : "border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                          }`}
                        >
                          <Clipboard className="h-4 w-4" aria-hidden="true" />
                          <span>Tempel teks</span>
                        </button>
                      </div>
                    </div>
                  ) : state.fileName ? (
                    <div className="flex min-h-[250px] flex-1 flex-col items-center justify-center gap-4 rounded-[14px] border-[1.5px] border-dashed border-[var(--ws-border)] bg-[var(--ws-surface)] px-5 py-8">
                      <div className="flex w-full max-w-[380px] items-center justify-between gap-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ws-surface-muted)] text-[var(--ws-ink-muted)]">
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p
                              className="truncate text-[14.5px] font-semibold text-[var(--ws-ink)]"
                              title={state.fileName}
                            >
                              {state.fileName}
                            </p>
                            <p className="ws-tabular text-[12.5px] text-[var(--ws-ink-muted)]">
                              PDF{state.fileSize ? ` · ${formatBytes(state.fileSize)}` : ""}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Hapus berkas ${heading}`}
                          onClick={() =>
                            updateSide(key, (prev) => ({
                              ...prev,
                              label: heading,
                              file: null,
                              fileName: null,
                              fileSize: null,
                              extractedFromFile: null,
                              error: null,
                            }))
                          }
                          className="ws-interactive flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <label
                          htmlFor={inputId}
                          className="ws-interactive inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                        >
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          <span>Ganti file</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSwitchMode(key, "paste")}
                          className="ws-interactive inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                        >
                          <Clipboard className="h-4 w-4" aria-hidden="true" />
                          <span>Tempel teks</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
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
                      className={`flex min-h-[250px] flex-1 flex-col items-center justify-center rounded-[14px] border-[1.5px] border-dashed px-5 py-10 text-center transition-colors ${
                        dragOverSide === key
                          ? "border-[var(--ws-ink)] bg-[var(--ws-bg)]"
                          : "border-[var(--ws-border)] bg-[var(--ws-surface)]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--ws-surface-muted)] text-[var(--ws-ink-muted)]"
                      >
                        <FilePlus2 className="h-6 w-6" strokeWidth={1.6} />
                      </span>
                      <p className="mt-4 text-[16px] font-semibold text-[var(--ws-ink)]">
                        Seret berkas PDF ke sini
                      </p>
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        <label
                          htmlFor={inputId}
                          className="ws-interactive inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[14px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                        >
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          <span>Pilih file</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSwitchMode(key, "paste")}
                          className="ws-interactive inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[14px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                        >
                          <Clipboard className="h-4 w-4" aria-hidden="true" />
                          <span>Tempel teks</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 flex flex-1 flex-col gap-2">
                  <div className="flex items-center justify-between text-[13px] text-[var(--ws-ink-muted)]">
                    <label htmlFor={textId} className="font-medium text-[var(--ws-ink)]">
                      Teks {heading.toLowerCase()}
                    </label>
                    <span className="ws-tabular">
                      {state.text.length.toLocaleString("id-ID")} / 50.000 karakter
                    </span>
                  </div>
                  <textarea
                    ref={textareaRef}
                    id={textId}
                    value={state.text}
                    onChange={(event) => {
                      const val = event.target.value;
                      updateSide(key, (prev) => ({
                        ...prev,
                        label: prev.label === heading || prev.fileName ? heading : prev.label,
                        text: val,
                        error:
                          val.length > MAX_TEXT_LENGTH
                            ? describeSandboxError("text_too_long", key)
                            : null,
                      }));
                    }}
                    placeholder={`Tempel teks pasal ${heading.toLowerCase()} di sini...`}
                    rows={6}
                    className="w-full flex-1 resize-y rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3 text-[16px] leading-[1.6] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] lg:text-[14px]"
                  />
                  {state.error ? (
                    <p role="alert" className="text-[13px] font-medium text-[var(--diff-del-ink)]">
                      {state.error.message}
                    </p>
                  ) : null}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {hasPreservedOtherSide ? (
        <p className="text-[13px] text-[var(--ws-ink-muted)]">
          Input pada sisi lainnya tetap tersimpan di layar ini.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleLoadQuickExample}
          className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[14px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Muat contoh cepat</span>
        </button>

        <button
          type="button"
          onClick={() => void handleProceedToReview()}
          className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--ws-ink)] px-5 text-[14px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85"
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          <span>Tinjau teks</span>
        </button>
      </div>
    </div>
  );
}
