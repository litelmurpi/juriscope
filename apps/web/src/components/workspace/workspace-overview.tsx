"use client";

import Link from "next/link";
import {
  Bookmark,
  Check,
  FileDiff,
  FilePenLine,
  FileText,
  Globe,
  History,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Send,
  ThumbsUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  ActivityItem,
  CollectionItem,
  CollectionKind,
  WorkspaceOverviewData,
} from "./types";
import { WorkspaceErrorCard } from "./workspace-error-card";

const COLLECTION_TABS: { key: CollectionKind | "all"; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "regulation", label: "Regulasi" },
  { key: "document", label: "Dokumen" },
  { key: "comparison", label: "Perbandingan" },
  { key: "saved_result", label: "Hasil tersimpan" },
];

function collectionIcon(kind: CollectionKind) {
  switch (kind) {
    case "regulation":
      return Bookmark;
    case "document":
      return FileText;
    case "comparison":
      return FileDiff;
    case "saved_result":
      return FileText;
  }
}

function activityMeta(kind: ActivityItem["kind"]) {
  switch (kind) {
    case "draft":
      return { icon: FilePenLine, pill: "Draf" };
    case "published":
      return { icon: Check, pill: "Dipublikasikan" };
    case "support":
      return { icon: ThumbsUp, pill: "Dukungan" };
  }
}

export function WorkspaceOverview({ data }: { data: WorkspaceOverviewData }) {
  const [activeTab, setActiveTab] = useState<CollectionKind | "all">("all");

  const filteredCollection = useMemo(() => {
    if (data.collection.status !== "ready") return [];
    const list =
      activeTab === "all"
        ? data.collection.data
        : data.collection.data.filter((item) => item.kind === activeTab);
    return list.slice(0, 3);
  }, [activeTab, data.collection]);

  const recentActivity = useMemo(() => {
    if (data.activity.status !== "ready") return [];
    return data.activity.data.slice(0, 3);
  }, [data.activity]);

  return (
    <div className="space-y-7">
      <div className="space-y-4">
        <h1 className="ws-serif text-[36px] leading-[1.2] tracking-[-0.025em] text-[var(--ws-ink)] lg:text-[48px] lg:leading-[1.15]">
          Ruang kerja saya
        </h1>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <form
            role="search"
            action="/koleksi"
            className="ws-search-box flex h-[44px] w-full items-center gap-2.5 rounded-[9px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 lg:max-w-[502px]"
          >
            <label htmlFor="ws-overview-search" className="sr-only">
              Cari di koleksi
            </label>
            <Search
              className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]"
              aria-hidden="true"
            />
            <input
              id="ws-overview-search"
              name="q"
              type="search"
              placeholder="Cari di koleksi"
              className="min-w-0 flex-1 bg-transparent text-[16px] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] lg:text-[14px]"
            />
          </form>

          <Link
            href="/bandingkan"
            className="ws-interactive inline-flex min-h-[42px] w-fit items-center gap-2 rounded-full bg-[var(--ws-ink)] px-[18px] text-[14px] font-semibold text-white hover:bg-[#2a2a2a]"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Bandingkan versi</span>
          </Link>
        </div>
      </div>

      {/* Top row: Last comparison + Legal assistant */}
      <section
        aria-label="Ringkasan tindakan utama"
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.94fr)_minmax(0,1fr)]"
      >
        {data.overview.status === "error" ? (
          <div className="lg:col-span-2">
            <WorkspaceErrorCard
              title="Ringkasan ruang kerja gagal dimuat"
              message={data.overview.message}
            />
          </div>
        ) : (
          <>
            {/* Dark Hero Card (Frame 00) */}
            <article className="ws-dark-card flex min-h-[250px] flex-col justify-between rounded-[12px] bg-[var(--ws-hero-bg)] p-[22px] text-white lg:min-h-[260px]">
              {data.overview.data.lastComparison ? (
                <>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ws-hero-mute)]">
                      <FileDiff className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Perbandingan terakhir</span>
                    </div>
                    <h2
                      className="ws-serif mt-3 truncate text-[31px] leading-[1.2] tracking-[-0.02em] text-white lg:text-[35px]"
                      title={data.overview.data.lastComparison.title}
                    >
                      {data.overview.data.lastComparison.title}
                    </h2>
                    <p
                      className="mt-1 truncate text-[13px] text-[var(--ws-hero-mute)]"
                      title={data.overview.data.lastComparison.subtitle}
                    >
                      {data.overview.data.lastComparison.subtitle}
                    </p>
                    <div className="my-3.5 h-px bg-[var(--ws-hero-line)]" />
                    <p className="text-[14px] leading-[1.6] text-white">
                      {data.overview.data.lastComparison.snippetPrefix}{" "}
                      {data.overview.data.lastComparison.removedWord ? (
                        <del className="mx-0.5 inline-block rounded-[4px] bg-[var(--ws-diff-del-dark-bg)] px-1.5 py-0.5 text-[var(--ws-diff-del-dark-ink)]">
                          {data.overview.data.lastComparison.removedWord}
                        </del>
                      ) : null}
                      {data.overview.data.lastComparison.addedWord ? (
                        <ins className="mx-0.5 inline-block rounded-[4px] bg-[var(--ws-diff-add-dark-bg)] px-1.5 py-0.5 text-[var(--ws-diff-add-dark-ink)] no-underline">
                          {data.overview.data.lastComparison.addedWord}
                        </ins>
                      ) : null}{" "}
                      {data.overview.data.lastComparison.snippetSuffix}
                    </p>
                  </div>

                  <div className="mt-5">
                    <Link
                      href={data.overview.data.lastComparison.href}
                      className="ws-interactive inline-flex min-h-[42px] items-center justify-center rounded-full bg-white px-5 text-[14px] font-semibold text-[var(--ws-ink)] hover:bg-[#efefef]"
                    >
                      Lanjutkan perbandingan
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ws-hero-mute)]">
                      <FileDiff className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Perbandingan terakhir</span>
                    </div>
                    <h2 className="ws-serif mt-3 text-[28px] leading-[1.2] tracking-[-0.02em] text-white lg:text-[32px]">
                      Belum ada perbandingan
                    </h2>
                    <div className="my-3.5 h-px bg-[var(--ws-hero-line)]" />
                    <p className="max-w-[42ch] text-[14px] leading-[1.55] text-[var(--ws-hero-mute)]">
                      Unggah dua berkas PDF atau tempel teks pasal untuk melihat perubahan kata dan dampaknya.
                    </p>
                  </div>

                  <div className="mt-5">
                    <Link
                      href="/bandingkan"
                      className="ws-interactive inline-flex min-h-[42px] items-center justify-center rounded-full bg-white px-5 text-[14px] font-semibold text-[var(--ws-ink)] hover:bg-[#efefef]"
                    >
                      Bandingkan dua versi
                    </Link>
                  </div>
                </>
              )}
            </article>

            {/* Legal Assistant Card (Frame 00) */}
            <article className="flex min-h-[220px] flex-col justify-between rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-[18px] lg:min-h-[260px]">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 text-[16px] font-bold text-[var(--ws-ink)]">
                  <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <h2>Asisten hukum</h2>
                </div>

                {data.overview.data.lastAssistantSession ? (
                  <div className="mt-3.5 space-y-2.5">
                    <span
                      className="inline-flex max-w-full items-center gap-1.5 rounded-[14px] bg-[var(--ws-surface-muted)] px-2.5 py-1 text-[12px] font-semibold text-[var(--ws-ink)]"
                      title={data.overview.data.lastAssistantSession.contextLabel}
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {data.overview.data.lastAssistantSession.contextLabel}
                      </span>
                    </span>
                    <p
                      className="line-clamp-2 text-[14px] font-medium leading-[1.4] text-[var(--ws-ink)]"
                      title={data.overview.data.lastAssistantSession.lastQuestion}
                    >
                      {data.overview.data.lastAssistantSession.lastQuestion}
                    </p>
                    <p className="text-[12px] text-[var(--ws-ink-subtle)]">
                      {data.overview.data.lastAssistantSession.note}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-1.5">
                    <p className="text-[14px] font-medium text-[var(--ws-ink)]">
                      Belum ada sesi asisten
                    </p>
                    <p className="text-[12px] leading-[1.45] text-[var(--ws-ink-subtle)]">
                      Tanyakan dampak perubahan pasal dengan rujukan teks resmi.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-5">
                <Link
                  href={data.overview.data.lastAssistantSession?.href ?? "/asisten"}
                  className="ws-interactive flex h-[40px] items-center justify-between rounded-[8px] border border-[var(--ws-border)] bg-[var(--ws-bg)] pl-3 pr-1.5 text-[13px] font-medium text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
                >
                  <span className="truncate">
                    {data.overview.data.lastAssistantSession
                      ? "Buka sesi terakhir"
                      : "Mulai sesi asisten hukum"}
                  </span>
                  <span className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[6px] bg-[var(--ws-ink)] text-white">
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              </div>
            </article>
          </>
        )}
      </section>

      {/* Bottom row: Collection + Activity */}
      <section
        aria-label="Koleksi dan aktivitas"
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.94fr)_minmax(0,1fr)]"
      >
        {/* Koleksi saya preview */}
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Bookmark className="h-4 w-4 shrink-0 text-[var(--ws-ink)]" aria-hidden="true" />
              <h2 className="ws-serif text-[25px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)]">
                Koleksi saya
              </h2>
            </div>
            <Link
              href="/koleksi"
              className="inline-flex min-h-[36px] items-center text-[13px] font-semibold text-[var(--ws-ink)] hover:underline hover:underline-offset-4"
            >
              Lihat semua
            </Link>
          </div>

          {data.collection.status === "error" ? (
            <WorkspaceErrorCard
              title="Koleksi gagal dimuat"
              message={data.collection.message}
            />
          ) : (
            <div className="overflow-hidden rounded-[11px] border border-[var(--ws-border)] bg-[var(--ws-surface)]">
              <div
                role="tablist"
                aria-label="Filter jenis koleksi"
                className="flex flex-wrap items-center gap-x-1 border-b border-[var(--ws-border)] px-3 sm:flex-nowrap"
              >
                {COLLECTION_TABS.map((tab) => {
                  const selected = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.key)}
                      className={`relative min-h-[40px] shrink-0 whitespace-nowrap px-2.5 text-[12.5px] transition-colors sm:min-h-[42px] sm:text-[13px] ${
                        selected
                          ? "font-semibold text-[var(--ws-ink)]"
                          : "font-medium text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
                      }`}
                    >
                      {tab.label}
                      {selected ? (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-2 bottom-0 h-[2px] bg-[var(--ws-ink)]"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {data.collection.data.length === 0 ? (
                <div className="p-5">
                  <p className="text-[14px] font-semibold text-[var(--ws-ink)]">
                    Belum ada isi koleksi
                  </p>
                  <p className="mt-1 text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">
                    Simpan regulasi dari katalog atau unggah dokumen yang ingin kamu bandingkan.
                  </p>
                  <Link
                    href="/cari"
                    className="ws-interactive mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[var(--ws-ink)] px-4 text-[13px] font-semibold text-white hover:bg-[#2a2a2a]"
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Jelajahi regulasi</span>
                  </Link>
                </div>
              ) : filteredCollection.length === 0 ? (
                <div className="p-5">
                  <p className="text-[14px] font-medium text-[var(--ws-ink)]">
                    Belum ada item pada kategori ini
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("all")}
                    className="mt-2 min-h-[36px] text-[13px] font-semibold text-[var(--ws-ink)] underline underline-offset-4"
                  >
                    Tampilkan semua koleksi
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--ws-border)]">
                  {filteredCollection.map((item: CollectionItem) => {
                    const Icon = collectionIcon(item.kind);
                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          title={item.title}
                          aria-label={`${item.title}, ${item.meta}`}
                          className="ws-interactive flex items-center gap-3 px-4 py-3 hover:bg-[#f7f7f7]"
                        >
                          <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[8px] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              className="truncate text-[14px] font-semibold text-[var(--ws-ink)]"
                              title={item.title}
                            >
                              {item.title}
                            </p>
                            <p
                              className="truncate text-[12px] text-[var(--ws-ink-subtle)]"
                              title={item.meta}
                            >
                              {item.meta}
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Aktivitas saya preview */}
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <History className="h-4 w-4 shrink-0 text-[var(--ws-ink)]" aria-hidden="true" />
              <h2 className="ws-serif text-[25px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)]">
                Aktivitas saya
              </h2>
            </div>
            <Link
              href="/aktivitas"
              className="inline-flex min-h-[36px] items-center text-[13px] font-semibold text-[var(--ws-ink)] hover:underline hover:underline-offset-4"
            >
              Lihat semua
            </Link>
          </div>

          {data.activity.status === "error" ? (
            <WorkspaceErrorCard
              title="Aktivitas gagal dimuat"
              message={data.activity.message}
            />
          ) : recentActivity.length === 0 ? (
            <div className="rounded-[11px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5">
              <p className="text-[14px] font-semibold text-[var(--ws-ink)]">
                Belum ada aktivitas
              </p>
              <p className="mt-1 text-[13px] leading-[1.5] text-[var(--ws-ink-muted)]">
                Draf usulan redaksi dan masukan terbit pada pasal akan muncul di sini.
              </p>
              <Link
                href="/cari"
                className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-semibold text-[var(--ws-ink)] underline underline-offset-4"
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Jelajahi regulasi</span>
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--ws-border)] overflow-hidden rounded-[11px] border border-[var(--ws-border)] bg-[var(--ws-surface)]">
              {recentActivity.map((item) => {
                const meta = activityMeta(item.kind);
                const Icon = meta.icon;
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      title={item.title}
                      aria-label={`${item.title}, ${item.regulationTitle}, ${meta.pill}`}
                      className="ws-interactive block px-4 py-3.5 hover:bg-[#f7f7f7]"
                    >
                      <div className="flex items-start gap-2.5">
                        <Icon
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className="truncate text-[14px] font-semibold text-[var(--ws-ink)]"
                            title={item.title}
                          >
                            {item.title}
                          </p>
                          <p
                            className="mt-0.5 truncate text-[12px] text-[var(--ws-ink-subtle)]"
                            title={item.regulationTitle}
                          >
                            {item.regulationTitle}
                          </p>
                          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--ws-surface-muted)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ws-ink-muted)]">
                            <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{meta.pill}</span>
                          </span>
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
