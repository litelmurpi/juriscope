import Link from "next/link";
import { toUnifiedPasalHref } from "@/lib/regulation-search";
import {
  Bookmark,
  Download,
  FileDiff,
  FileText,
  Globe,
  Layers,
  Search,
  Upload,
  X,
} from "lucide-react";
import type { CollectionKind, CollectionPageData } from "./types";
import { WorkspaceErrorCard } from "./workspace-error-card";

type FilterKind = CollectionKind | "all";

const FILTERS: { key: FilterKind; label: string; icon: typeof Layers }[] = [
  { key: "all", label: "Semua", icon: Layers },
  { key: "regulation", label: "Regulasi", icon: Bookmark },
  { key: "document", label: "Dokumen", icon: FileText },
  { key: "comparison", label: "Perbandingan", icon: FileDiff },
  { key: "saved_result", label: "Hasil tersimpan", icon: Download },
];

function itemIcon(kind: CollectionKind) {
  switch (kind) {
    case "regulation":
      return Bookmark;
    case "document":
      return FileText;
    case "comparison":
      return FileDiff;
    case "saved_result":
      return Download;
  }
}

export function CollectionView({
  data,
  embedded = false,
  basePath = "/koleksi",
}: {
  data: Pick<CollectionPageData, "initialQuery" | "initialKind" | "items">;
  embedded?: boolean;
  basePath?: string;
}) {
  const { initialQuery: query, initialKind: activeFilter } = data;
  const hasFilters = !!query || activeFilter !== "all";
  const isProfilePath = basePath === "/profil";

  function collectionHref(nextQuery: string, kind: FilterKind) {
    const params = new URLSearchParams();
    if (isProfilePath) params.set("tab", "koleksi");
    if (nextQuery) params.set("q", nextQuery);
    if (kind !== "all") params.set("jenis", kind);
    return params.size ? `${basePath}?${params}` : basePath;
  }

  return (
    <div className="space-y-6">
      {!embedded ? (
        <h1 className="ws-serif text-[34px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] lg:text-[45px] lg:leading-[1.15]">
          Koleksi saya
        </h1>
      ) : null}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <form action={basePath} method="get" role="search" className="ws-search-box flex h-[44px] w-full items-center gap-2.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 lg:max-w-[580px]">
          <label htmlFor="ws-collection-search" className="sr-only">
            Cari di koleksi
          </label>
          <button type="submit" aria-label="Cari" className="flex h-8 w-7 shrink-0 items-center justify-center text-[var(--ws-ink-muted)]">
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
          {isProfilePath ? <input type="hidden" name="tab" value="koleksi" /> : null}
          {activeFilter !== "all" && <input type="hidden" name="jenis" value={activeFilter} />}
          <input
            id="ws-collection-search"
            type="search"
            name="q"
            defaultValue={query}
            maxLength={200}
            placeholder="Cari di koleksi"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-[var(--ws-ink)] placeholder:text-[var(--ws-ink-muted)] lg:text-[14px]"
          />
          {query ? (
            <a
              href={collectionHref("", activeFilter)}
              aria-label="Hapus kata pencarian"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ws-ink-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </form>

        <Link
          href="/asisten?alat=bandingkan"
          className="ws-interactive inline-flex min-h-[44px] w-fit items-center gap-2 rounded-full bg-[var(--ws-ink)] px-[18px] text-[13px] font-semibold text-[var(--ws-surface)] hover:bg-[var(--ws-ink)]/85"
        >
          <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Unggah dokumen</span>
        </Link>
      </div>

      {/* Filter pills */}
      <div
        role="group"
        aria-label="Filter jenis koleksi"
        className="flex flex-wrap items-center gap-2"
      >
        {FILTERS.map((filter) => {
          const Icon = filter.icon;
          const active = activeFilter === filter.key;
          return (
            <a
              key={filter.key}
              href={collectionHref(query, filter.key)}
              aria-current={active ? "true" : undefined}
              className={`ws-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold sm:min-h-[36px] ${
                active
                  ? "border-[var(--ws-ink)] bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                  : "border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)] hover:border-[var(--ws-ink-muted)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{filter.label}</span>
            </a>
          );
        })}
      </div>

      {data.items.status === "error" ? (
        <WorkspaceErrorCard
          title="Daftar koleksi gagal dimuat"
          message={data.items.message}
        />
      ) : data.items.data.length === 0 && !hasFilters ? (
        <section
          aria-label="Koleksi kosong"
          className="space-y-4"
        >
          <div className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ws-surface-muted)] text-[var(--ws-ink-muted)]">
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold text-[var(--ws-ink)]">
                  Belum ada isi koleksi
                </h2>
                <p className="mt-1 text-[14px] leading-[1.45] text-[var(--ws-ink-muted)]">
                  Simpan regulasi dari katalog atau unggah dokumen yang ingin kamu bandingkan.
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
      ) : data.items.data.length === 0 ? (
        <div className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5">
          <p className="text-[15px] font-semibold text-[var(--ws-ink)]">
            Tidak ada hasil yang cocok
            {query.trim() ? ` untuk "${query.trim()}"` : ""}
          </p>
          <a
            href={collectionHref("", "all")}
            className="ws-interactive mt-3 inline-flex min-h-[40px] items-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-bg)] px-4 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
          >
            Atur ulang filter
          </a>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--ws-border)] overflow-hidden rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)]">
          {data.items.data.map((item) => {
            const Icon = itemIcon(item.kind);
            return (
              <li key={item.id}>
                <Link
                  href={toUnifiedPasalHref(item.href)}
                  title={item.title}
                  aria-label={`${item.title}, ${item.meta}`}
                  className="ws-interactive flex items-center gap-3.5 px-4 py-4 hover:bg-[var(--ws-bg)]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]">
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
  );
}
