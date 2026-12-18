"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, RotateCw } from "lucide-react";
import styles from "./pasal.module.css";

// The server extraction gives no progress events, so the current stage is
// inferred from elapsed time. The 85 s ceiling mirrors the server extraction budget.
const EXTRACTION_STEPS = [
  { from: 0, label: "Mengunduh naskah resmi" },
  { from: 8, label: "Membaca struktur bab dan pasal" },
  { from: 45, label: "Menyiapkan tampilan baca" },
] as const;
export const EXTRACTION_CEILING_S = 85;

function useElapsedSeconds() {
  const [elapsed, setElapsed] = React.useState(0);
  React.useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);
  return elapsed;
}

function formatSeconds(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m} mnt ${String(s).padStart(2, "0")} dtk` : `${s} dtk`;
}

export function ExtractionProgress({
  initialElapsedSeconds = 0,
  ceilingSeconds = EXTRACTION_CEILING_S,
}: {
  initialElapsedSeconds?: number;
  ceilingSeconds?: number;
} = {}) {
  const elapsed = initialElapsedSeconds + useElapsedSeconds();
  const current = EXTRACTION_STEPS.reduce((acc, step, i) => (elapsed >= step.from ? i : acc), 0);
  const remaining = Math.max(ceilingSeconds - elapsed, 0);

  if (!remaining) {
    return (
      <DocumentStatusBox
        heading="Waktu muat naskah habis"
        message="Muat ulang halaman untuk mencoba lagi."
        officialSourceHref={null}
      >
        <button type="button" className={styles.recheckBtn} onClick={() => window.location.reload()}>
          <RotateCw size={13} aria-hidden="true" />
          Muat ulang
        </button>
      </DocumentStatusBox>
    );
  }

  return (
    <div className={styles.extractStatus}>
      <div className={styles.extractTrack} aria-hidden="true">
        <span className={styles.extractBar} />
      </div>
      <ol className={styles.extractSteps}>
        {EXTRACTION_STEPS.map((step, i) => (
          <li
            key={step.label}
            className={
              i < current ? styles.extractStepDone : i === current ? styles.extractStepActive : undefined
            }
            aria-current={i === current ? "step" : undefined}
          >
            <span className={styles.extractStepDot} aria-hidden="true" />
            {step.label}
          </li>
        ))}
      </ol>
      <p className={styles.extractMeta}>
        <span>Berjalan {formatSeconds(elapsed)}</span>
        <span aria-hidden="true">·</span>
        <span>
          {`Naskah besar bisa butuh hingga ±${formatSeconds(remaining)} lagi`}
        </span>
      </p>
      {/* Announce stage changes only, not every tick. */}
      <p className="sr-only" role="status">
        {EXTRACTION_STEPS[current].label}
      </p>
    </div>
  );
}

/** Retries once automatically, then leaves the retry button available. */
export function AutoRecheck({ intervalSeconds }: { intervalSeconds: number }) {
  const router = useRouter();
  const [left, setLeft] = React.useState<number | null>(intervalSeconds);
  const [isPending, startTransition] = React.useTransition();

  const recheck = React.useCallback(() => {
    setLeft(null);
    startTransition(() => router.refresh());
  }, [router]);

  React.useEffect(() => {
    setLeft(intervalSeconds);
  }, [intervalSeconds]);

  const counting = left !== null && !isPending;
  React.useEffect(() => {
    if (!counting) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setLeft((prev) => prev === null ? null : prev - 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [counting]);

  React.useEffect(() => {
    if (left !== null && left <= 0 && !isPending) recheck();
  }, [left, isPending, recheck]);

  return (
    <div className={styles.recheckRow}>
      {isPending || left !== null ? (
        <>
          <span className={styles.recheckPulse} aria-hidden="true" />
          <span>{left === null ? "Memeriksa ulang…" : `Diperiksa ulang otomatis dalam ${formatSeconds(left)}`}</span>
        </>
      ) : null}
      <button type="button" className={styles.recheckBtn} onClick={recheck} disabled={isPending}>
        <RotateCw size={13} aria-hidden="true" />
        Periksa sekarang
      </button>
    </div>
  );
}

export function DocumentStatusBox({
  heading,
  message,
  officialSourceHref,
  children,
}: {
  heading: string;
  message: string;
  officialSourceHref: string | null;
  children?: React.ReactNode;
}) {
  return (
    <div className={styles.officialFailedBox} role="status">
      <h2 className={styles.officialFailedTitle}>{heading}</h2>
      <p className={styles.officialFailedMsg}>{message}</p>
      {children}
      {officialSourceHref ? (
        <div className={styles.pdfInfoActions}>
          <a
            href={officialSourceHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.actionBtnPrimary}
          >
            <ExternalLink size={14} aria-hidden="true" />
            <span>Buka naskah resmi</span>
          </a>
        </div>
      ) : null}
    </div>
  );
}
