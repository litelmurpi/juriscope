"use client";

import Link from "next/link";
import {
  Check,
  FilePenLine,
  Globe,
  History,
  Layers,
  MessageSquare,
  ThumbsUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toUnifiedPasalHref } from "@/lib/regulation-search";
import type { ActivityKind, ActivityPageData } from "./types";
import { WorkspaceErrorCard } from "./workspace-error-card";

type FilterKind = ActivityKind | "all";

const FILTERS: { key: FilterKind; label: string; icon: typeof Layers }[] = [
  { key: "all", label: "Semua", icon: Layers },
  { key: "draft", label: "Draf", icon: FilePenLine },
  { key: "published", label: "Terbit", icon: Check },
  { key: "support", label: "Dukungan", icon: ThumbsUp },
];

function activityPresentation(kind: ActivityKind) {
  switch (kind) {
    case "draft":
      return { icon: FilePenLine, badge: "Draf" };
    case "published":
      return { icon: MessageSquare, badge: "Terbit" };
    case "support":
      return { icon: ThumbsUp, badge: "Dukungan" };
  }
}

const STANCE_LABELS = {
  support: "Dukung",
  suggestion: "Usul Revisi",
  oppose: "Tolak",
} as const;

export function ActivityView({
  data,
  embedded = false,
}: {
  data: Pick<ActivityPageData, "initialKind" | "items">;
  embedded?: boolean;
}) {
  const [activeFilter, setActiveFilter] = useState<FilterKind>(data.initialKind);

  const filteredItems = useMemo(() => {
    if (data.items.status !== "ready") return [];
    if (activeFilter === "all") return data.items.data;
    return data.items.data.filter((item) => item.kind === activeFilter);
  }, [activeFilter, data.items]);

  return (
    <div className="space-y-6">
      {!embedded ? (
        <h1 className="ws-serif text-[34px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] lg:text-[45px] lg:leading-[1.15]">
          Aktivitas saya
        </h1>
      ) : null}

      <div
        role="group"
        aria-label="Filter riwayat aktivitas"
        className="flex flex-wrap items-center gap-2"
      >
        {FILTERS.map((filter) => {
          const Icon = filter.icon;
          const active = activeFilter === filter.key;
          return (
            <button
              key={filter.key}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveFilter(filter.key)}
              className={`ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold sm:min-h-[36px] ${
                active
                  ? "border-[var(--ws-ink)] bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                  : "border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)] hover:border-[var(--ws-ink-muted)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{filter.label}</span>
            </button>
          );
        })}
      </div>

      {data.items.status === "error" ? (
        <WorkspaceErrorCard
          title="Riwayat aktivitas gagal dimuat"
          message={data.items.message}
        />
      ) : data.items.data.length === 0 ? (
        <section aria-label="Aktivitas kosong" className="space-y-4">
          <div className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ws-surface-muted)] text-[var(--ws-ink-muted)]">
                <History className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold text-[var(--ws-ink)]">
                  Belum ada aktivitas
                </h2>
                <p className="mt-1 text-[14px] leading-[1.45] text-[var(--ws-ink-muted)]">
                  Draf usulan redaksi, komentar terbit, dan dukungan pada pasal muncul di sini.
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/jelajah"
            className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--ws-ink)] px-[18px] text-[13px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85"
          >
            <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Jelajahi regulasi</span>
          </Link>
        </section>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5">
          <p className="text-[15px] font-semibold text-[var(--ws-ink)]">
            Belum ada aktivitas pada kategori ini
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter("all")}
            className="ws-interactive mt-3 inline-flex min-h-[40px] items-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-bg)] px-4 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
          >
            Tampilkan semua aktivitas
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--ws-border)] overflow-hidden rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)]">
          {filteredItems.map((item) => {
            const presentation = activityPresentation(item.kind);
            const Icon = presentation.icon;
            return (
              <li key={item.id}>
                <Link
                  href={toUnifiedPasalHref(item.href)}
                  title={item.title}
                  aria-label={`${item.title}, ${item.regulationTitle}, ${presentation.badge}`}
                  className="ws-interactive flex items-center justify-between gap-3 px-4 py-4 hover:bg-[var(--ws-bg)]"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ws-surface-muted)] text-[var(--ws-ink-muted)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-[15px] font-semibold text-[var(--ws-ink)]"
                        title={item.title}
                      >
                        {item.title}
                      </p>
                      <p
                        className="mt-0.5 truncate text-[13px] text-[var(--ws-ink-muted)]"
                        title={`${item.regulationTitle} / ${item.actionLabel}`}
                      >
                        {item.regulationTitle} / {item.actionLabel}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {item.stance ? (
                      <span className="rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ws-ink-muted)]">
                        {STANCE_LABELS[item.stance]}
                      </span>
                    ) : null}
                    {typeof item.upvotes === "number" && item.upvotes > 0 ? (
                      <span className="ws-tabular inline-flex items-center gap-1 rounded-full bg-[var(--ws-surface-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ws-ink)]">
                        <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                        <span>{item.upvotes}</span>
                      </span>
                    ) : null}
                    <span className="rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-3 py-1 text-[12px] font-semibold text-[var(--ws-ink)]">
                      {presentation.badge}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
