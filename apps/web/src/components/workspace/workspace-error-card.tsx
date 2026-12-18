"use client";

import { AlertCircle, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function WorkspaceErrorCard({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleRetry() {
    if (onRetry) {
      onRetry();
      return;
    }
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div
      role="alert"
      className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold leading-[1.35] text-[var(--ws-ink)]">
            {title}
          </h2>
          <p className="mt-1 text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">
            {message}
          </p>
          <button
            type="button"
            onClick={handleRetry}
            disabled={isPending}
            className="ws-interactive mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-[var(--ws-ink)] px-4 text-[13px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85 disabled:opacity-60"
          >
            <RotateCw
              className={`h-3.5 w-3.5 ${isPending ? "animate-spin motion-reduce:animate-none" : ""}`}
              aria-hidden="true"
            />
            <span>{isPending ? "Memuat ulang..." : "Coba lagi"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
