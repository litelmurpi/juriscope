"use client";

import { AlertTriangle, FileText, Loader2, RotateCw, User } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { aiExplainResponseSchema, personaSchema } from "@/lib/workspace/contract";

type Persona = z.infer<typeof personaSchema>;
export type ExplainResponse = z.infer<typeof aiExplainResponseSchema>;

const PERSONAS: { key: Persona; label: string }[] = [
  { key: "warga", label: "Warga umum" },
  { key: "mahasiswa", label: "Mahasiswa" },
  { key: "pekerja", label: "Pekerja" },
  { key: "umkm", label: "Pelaku UMKM" },
];

export function ArticleImpactPanel({
  articleRef,
  articleNumber,
  sharedCache,
  onStoreCache,
}: {
  articleRef: string;
  articleNumber: string;
  sharedCache?: Record<string, ExplainResponse>;
  onStoreCache?: (key: string, payload: ExplainResponse) => void;
}) {
  const [persona, setPersona] = useState<Persona>("warga");
  const [localCache, setLocalCache] = useState<Record<string, ExplainResponse>>({});
  const cache = sharedCache ?? localCache;
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cacheKey = `${articleRef}:${persona}`;
  const activeData = cache[cacheKey];
  const loading = loadingKey === cacheKey;
  const error = errorKey === cacheKey ? errorMsg : null;
  const articleHasAnyCachedPersona = PERSONAS.some((p) => Boolean(cache[`${articleRef}:${p.key}`]));

  const loadExplanation = useCallback(
    async (targetRef: string, targetPersona: Persona, force = false) => {
      const key = `${targetRef}:${targetPersona}`;
      if (!force && cache[key]) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoadingKey(key);
      setErrorKey(null);
      setErrorMsg(null);
      try {
        const response = await fetch("/api/ai/explain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ articleRef: targetRef, persona: targetPersona }),
          signal: controller.signal,
        });
        if (!response.ok) {
          setErrorKey(key);
          setErrorMsg("Ringkasan dampak belum dapat dimuat. Teks pasal tetap dapat dibaca.");
          setLoadingKey(null);
          return;
        }
        const payload = (await response.json()) as ExplainResponse;
        if (onStoreCache) {
          onStoreCache(key, payload);
        } else {
          setLocalCache((prev) => ({ ...prev, [key]: payload }));
        }
        setLoadingKey(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErrorKey(key);
        setErrorMsg("Koneksi terganggu saat memuat ringkasan. Coba lagi.");
        setLoadingKey(null);
      }
    },
    [cache, onStoreCache],
  );

  // Abort in-flight AI request only on unmount or when changing away from its target
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, [articleRef]);

  const personaLabel = PERSONAS.find((p) => p.key === persona)?.label ?? "Warga";

  return (
    <section aria-label="Dampaknya Buat Saya" className="space-y-4">
      <div
        role="tablist"
        aria-label="Pilih peran terdampak"
        className="flex flex-wrap gap-1.5"
      >
        {PERSONAS.map((item) => {
          const selected = persona === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setPersona(item.key);
                if (articleHasAnyCachedPersona && !cache[`${articleRef}:${item.key}`]) {
                  void loadExplanation(articleRef, item.key);
                }
              }}
              className={`ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border px-3 text-[12px] font-semibold ${
                selected
                  ? "border-[var(--ws-ink)] bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                  : "border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)] hover:border-[var(--ws-ink-muted)]"
              }`}
            >
              <User className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading && !activeData ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-4 text-[13px] text-[var(--ws-ink-muted)]"
        >
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          <span>Menyiapkan dampak Pasal {articleNumber} untuk {personaLabel}...</span>
        </div>
      ) : error && !activeData ? (
        <div
          role="alert"
          className="space-y-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4"
        >
          <p className="text-[13px] font-semibold text-[var(--ws-ink)]">
            Ringkasan belum tersedia
          </p>
          <p className="text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadExplanation(articleRef, persona, true)}
            className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      ) : !activeData ? (
        <div className="space-y-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-4">
          <p className="text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">
            Lihat ringkasan dampak Pasal {articleNumber} untuk{" "}
            <strong className="font-semibold text-[var(--ws-ink)]">{personaLabel}</strong> berbasis naskah resmi.
          </p>
          <button
            type="button"
            onClick={() => void loadExplanation(articleRef, persona, true)}
            className="ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            <span>Jelaskan dampaknya</span>
          </button>
        </div>
      ) : activeData ? (
        <div className="space-y-3">
          {/* Mode indicator */}
          <div
            className={`rounded-[10px] border px-3 py-2 text-[12px] font-semibold ${
              activeData.mode === "fallback"
                ? "border-[var(--cnl-accent)]/30 bg-[var(--diff-warn-bg)] text-[var(--diff-warn-ink)]"
                : "border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
            }`}
          >
            <span>
              {activeData.mode === "fallback"
                ? "Ringkasan otomatis tanpa AI"
                : activeData.mode === "cache"
                  ? "Ringkasan tersimpan berbasis teks pasal"
                  : "Penjelasan AI berbasis teks pasal"}
            </span>
          </div>

          <article className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-3.5">
            <h3 className="text-[13px] font-bold text-[var(--ws-ink)]">Inti ketentuan</h3>
            <p className="mt-1 text-[13px] leading-[1.55] text-[var(--ws-ink-muted)]">
              {activeData.summary}
            </p>
          </article>

          <article className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-3.5">
            <h3 className="text-[13px] font-bold text-[var(--ws-ink)]">
              Dampak untuk {personaLabel}
            </h3>
            <p className="mt-1 text-[13px] leading-[1.55] text-[var(--ws-ink-muted)]">
              {activeData.impact}
            </p>
          </article>

          {activeData.watchOut.length > 0 ? (
            <article className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3.5">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--ws-ink)]">
                <AlertTriangle className="h-3.5 w-3.5 text-[var(--cnl-accent)]" aria-hidden="true" />
                <h3>Perlu Diwaspadai</h3>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">
                {activeData.watchOut.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </article>
          ) : null}

          {activeData.citations.length > 0 ? (
            <article className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-bg)] p-3.5">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-[var(--ws-ink)]">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <h3>Kutipan sumber</h3>
              </div>
              <ul className="mt-2 space-y-2">
                {activeData.citations.map((cit, idx) => (
                  <li key={idx} className="text-[12px] leading-[1.5] text-[var(--ws-ink-muted)]">
                    <span className="font-semibold text-[var(--ws-ink)]">{cit.label}: </span>
                    “{cit.quote}”
                  </li>
                ))}
              </ul>
            </article>
          ) : null}

          <p className="rounded-[10px] border border-[var(--ws-border)] bg-[var(--ws-bg)] px-3 py-2 text-[11.5px] leading-[1.45] text-[var(--ws-ink-muted)]">
            Catatan: Ringkasan ini membantu memahami teks dan bukan nasihat hukum resmi. Selalu rujuk naskah peraturan resmi.
          </p>
        </div>
      ) : null}
    </section>
  );
}
