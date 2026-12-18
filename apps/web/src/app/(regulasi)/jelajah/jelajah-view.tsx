"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, Loader2, Search, X } from "lucide-react";
import {
  extractFullIndonesianDate,
  mapSearchResultToChangeItem,
  normalizeRegulationHrefKey,
  REGULATION_CATEGORIES,
  REGULATION_CHANGES,
  type RegulationChangeItem,
  type RegulationChangeStatus,
  type RegulationKindCode,
} from "@/lib/regulation-catalog";
import {
  buildReadHref,
  findLocalResults,
  normalizeRegulationQuery,
  toUnifiedPasalHref,
  type RegulationResult,
  type RegulationSearch,
} from "@/lib/regulation-search";
import styles from "./jelajah.module.css";

type ToastState = {
  id: number;
  message: string;
} | null;

const STATUS_CLASS: Record<RegulationChangeStatus, string> = {
  Diubah: styles.statusDiubah,
  Baru: styles.statusBaru,
  Berlaku: styles.statusBerlaku,
  Rancangan: styles.statusRancangan,
  // Warn tone is shared by "Perlu Diwaspadai" and dicabut (DESIGN.md §7.3).
  Dicabut: styles.statusRancangan,
};

const STATUS_LABEL: Record<RegulationChangeStatus, string> = {
  Diubah: "Diubah",
  Baru: "Baru",
  Berlaku: "Berlaku",
  Rancangan: "Perlu Diwaspadai",
  Dicabut: "Dicabut",
};

const KIND_SHORT_LABEL: Record<RegulationKindCode, string> = {
  uu: "Undang-Undang",
  pp: "Peraturan Pemerintah",
  perpres: "Peraturan Presiden",
  perppu: "Perppu",
  permen: "Peraturan Menteri",
  perda: "Peraturan Daerah",
};

const KIND_BADGE_CODE: Record<RegulationKindCode, string> = {
  uu: "UU",
  pp: "PP",
  perpres: "Perpres",
  perppu: "Perppu",
  permen: "Permen",
  perda: "Perda",
};

function StatusBadge({ status }: { status: RegulationChangeStatus }) {
  return (
    <span className={`${styles.statusBadge} ${STATUS_CLASS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function JelajahView({
  initialKind = null,
  initialQuery = "",
  initialSearch = null,
  initialChanges = REGULATION_CHANGES,
}: {
  initialKind?: RegulationKindCode | null;
  initialQuery?: string;
  initialSearch?: RegulationSearch | null;
  initialChanges?: RegulationChangeItem[];
}) {
  const router = useRouter();

  const [query, setQuery] = React.useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = React.useState(
    initialQuery.length >= 2 ? initialQuery : "",
  );
  const [searchResponse, setSearchResponse] = React.useState<RegulationSearch | null>(
    initialSearch,
  );
  const [isSearching, setIsSearching] = React.useState(false);

  const [suggestions, setSuggestions] = React.useState<RegulationResult[]>([]);
  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);

  const [selectedKind, setSelectedKind] = React.useState<RegulationKindCode | null>(initialKind);
  const [filterLiveItems, setFilterLiveItems] = React.useState<RegulationChangeItem[]>([]);
  const [isFilterLoading, setIsFilterLoading] = React.useState(false);
  const [toast, setToast] = React.useState<ToastState>(null);

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const searchWrapRef = React.useRef<HTMLDivElement>(null);
  const workspaceRef = React.useRef<HTMLDivElement>(null);
  const searchAbortRef = React.useRef<AbortController | null>(null);
  const filterAbortRef = React.useRef<AbortController | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  const showToast = React.useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      filterAbortRef.current?.abort();
    };
  }, []);

  const fetchFilterLiveResults = React.useCallback(
    async (
      searchQuery: string,
      options: { kindCode?: RegulationKindCode } = {},
    ) => {
      filterAbortRef.current?.abort();
      const controller = new AbortController();
      filterAbortRef.current = controller;
      setIsFilterLoading(true);
      setFilterLiveItems([]);

      try {
        const res = await fetch(
          `/api/discovery/search?q=${encodeURIComponent(searchQuery)}&limit=20`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          if (!controller.signal.aborted) {
            setIsFilterLoading(false);
          }
          return;
        }
        const data = (await res.json()) as RegulationSearch;
        if (controller.signal.aborted) return;

        const mapped = data.results.map((result) =>
          mapSearchResultToChangeItem(result, toUnifiedPasalHref(result.href)),
        );

        if (options.kindCode) {
          const matchingKind = mapped.filter((item) => item.kindCode === options.kindCode);
          setFilterLiveItems(matchingKind);
        } else {
          setFilterLiveItems(mapped);
        }
        setIsFilterLoading(false);
      } catch {
        if (!controller.signal.aborted) {
          setIsFilterLoading(false);
        }
      }
    },
    [],
  );

  // Sync state if server props change via navigation (e.g. breadcrumb link to /jelajah?q=... or /jelajah)
  React.useEffect(() => {
    setQuery(initialQuery);
    setSubmittedQuery(initialQuery.length >= 2 ? initialQuery : "");
    setSearchResponse(initialSearch);
    if (!initialQuery) {
      setSelectedKind(initialKind);
    }
  }, [initialKind, initialQuery, initialSearch]);

  // Fetch live matches when landing directly on /jelajah?jenis=...
  React.useEffect(() => {
    if (!initialQuery && initialKind) {
      const category = REGULATION_CATEGORIES.find((cat) => cat.code === initialKind);
      if (category) {
        void fetchFilterLiveResults(category.searchQuery, { kindCode: initialKind });
      }
    }
  }, [fetchFilterLiveResults, initialKind, initialQuery]);

  // Focus search input with "/" shortcut
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const isInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      if (isInput) return;
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Close search dropdown on outside click
  React.useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!searchWrapRef.current?.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  // Live autocomplete query (top 5 quick suggestions)
  React.useEffect(() => {
    const clean = normalizeRegulationQuery(query);
    if (clean.length < 2) {
      setSuggestions([]);
      setActiveIndex(-1);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/discovery/search?q=${encodeURIComponent(clean)}&limit=5`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          setSuggestions(findLocalResults(clean, 5));
          return;
        }
        const data = (await res.json()) as RegulationSearch;
        setSuggestions(data.results.length > 0 ? data.results : findLocalResults(clean, 5));
      } catch {
        if (!controller.signal.aborted) {
          setSuggestions(findLocalResults(clean, 5));
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const scrollWorkspaceTopIfNeeded = () => {
    const node = workspaceRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.top < 80) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      node.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  const executeInlineSearch = async (rawQuery: string) => {
    const clean = normalizeRegulationQuery(rawQuery);
    setDropdownOpen(false);
    setActiveIndex(-1);

    if (clean.length < 2) {
      searchAbortRef.current?.abort();
      setIsSearching(false);
      setSubmittedQuery("");
      setSearchResponse(null);
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", "/jelajah");
      }
      return;
    }

    setSubmittedQuery(clean);
    setSelectedKind(null);

    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/jelajah?q=${encodeURIComponent(clean)}`);
    }

    // Immediate local results while querying full API
    const localPreview = findLocalResults(clean, 20);
    setSearchResponse({ state: "ready", results: localPreview });
    setIsSearching(true);

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    try {
      const res = await fetch(
        `/api/discovery/search?q=${encodeURIComponent(clean)}&limit=20`,
        { signal: controller.signal },
      );
      if (!res.ok) {
        setSearchResponse({ state: "offline", results: localPreview });
        setIsSearching(false);
        return;
      }
      const data = (await res.json()) as RegulationSearch;
      setSearchResponse({
        state: data.state,
        results: data.results.length > 0 ? data.results : localPreview,
      });
      setIsSearching(false);
    } catch {
      if (!controller.signal.aborted) {
        setSearchResponse({ state: "offline", results: localPreview });
        setIsSearching(false);
      }
    }
  };

  const clearSearch = () => {
    searchAbortRef.current?.abort();
    setIsSearching(false);
    setQuery("");
    setSubmittedQuery("");
    setSearchResponse(null);
    setDropdownOpen(false);
    setActiveIndex(-1);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/jelajah");
    }
  };

  const handleHeroSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (dropdownOpen && activeIndex >= 0 && suggestions[activeIndex]) {
      router.push(buildReadHref(suggestions[activeIndex].href));
      return;
    }
    void executeInlineSearch(query);
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === "Escape") {
      setDropdownOpen(false);
    }
  };

  const resetAll = (notify = false) => {
    if (submittedQuery || query) {
      clearSearch();
    }
    filterAbortRef.current?.abort();
    setIsFilterLoading(false);
    setFilterLiveItems([]);
    setSelectedKind(null);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/jelajah");
    }
    scrollWorkspaceTopIfNeeded();
    if (notify) {
      showToast("Menampilkan semua perubahan terbaru.");
    }
  };

  const handleCategoryClick = (code: RegulationKindCode) => {
    if (submittedQuery) {
      clearSearch();
    }
    if (!submittedQuery && selectedKind === code) {
      resetAll(true);
      return;
    }
    const category = REGULATION_CATEGORIES.find((cat) => cat.code === code);
    setSelectedKind(code);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/jelajah?jenis=${encodeURIComponent(code)}`);
    }
    scrollWorkspaceTopIfNeeded();
    showToast(`Menampilkan jenis ${category?.title ?? code.toUpperCase()}.`);
    void fetchFilterLiveResults(category?.searchQuery ?? code, { kindCode: code });
  };

  const sortedChanges = React.useMemo(() => {
    const base = initialChanges.length > 0 ? initialChanges : REGULATION_CHANGES;
    return [...base].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [initialChanges]);

  const combinedCatalogPool = React.useMemo(() => {
    const seen = new Set<string>();
    const pool: RegulationChangeItem[] = [];
    for (const item of [...sortedChanges, ...REGULATION_CHANGES]) {
      const key = normalizeRegulationHrefKey(item.href);
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push(item);
    }
    return pool;
  }, [sortedChanges]);

  const filteredChanges = React.useMemo(() => {
    if (selectedKind) {
      const localMatches = combinedCatalogPool.filter((item) => item.kindCode === selectedKind);
      const seen = new Set<string>();
      const merged: RegulationChangeItem[] = [];
      for (const item of [...filterLiveItems, ...localMatches]) {
        const key = normalizeRegulationHrefKey(item.href);
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(item);
      }
      return merged;
    }

    return sortedChanges;
  }, [combinedCatalogPool, filterLiveItems, selectedKind, sortedChanges]);

  const hasActiveFilter = Boolean(selectedKind);
  const selectedCategoryTitle = selectedKind
    ? REGULATION_CATEGORIES.find((cat) => cat.code === selectedKind)?.title
    : null;

  const isShowingSearchResults = submittedQuery.length >= 2;
  const displayedSearchResults = searchResponse?.results ?? [];

  return (
    <div className={styles.shell}>
      <header className={styles.hero} aria-labelledby="jelajah-title">
        <h1 id="jelajah-title">Jelajah Regulasi</h1>
        <p className={styles.lead}>
          Cari peraturan Indonesia, pantau perubahan terbaru, dan bandingkan pasal secara langsung.
        </p>
      </header>

      {/* 2-Column Workspace (selaras /istilah) */}
      <div className={styles.workspace} ref={workspaceRef}>
        {/* Left Sticky Sidebar: Pilihan Jenis Peraturan */}
        <aside className={styles.sidebar} aria-label="Filter jenis peraturan">
          <nav aria-label="Pilihan jenis peraturan">
            <p className={styles.tocLabel}>Jenis Peraturan</p>
            <ul className={styles.tocList}>
              {REGULATION_CATEGORIES.map((category) => {
                const isSelected = !isShowingSearchResults && selectedKind === category.code;
                return (
                  <li key={category.code}>
                    <button
                      type="button"
                      className={`${styles.tocBtn} ${isSelected ? styles.tocBtnActive : ""}`}
                      aria-pressed={isSelected}
                      onClick={() => handleCategoryClick(category.code)}
                    >
                      <span>{KIND_SHORT_LABEL[category.code]}</span>
                      <span className={styles.tocCount}>{KIND_BADGE_CODE[category.code]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className={styles.sidebarNote}>
            <p>Bingung perbedaan peraturan? Lihat panduan ringkasnya.</p>
            <Link href="/istilah">
              <span>Kamus istilah &amp; singkatan</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </aside>

        {/* Right Column: Pencarian + List Peraturan */}
        <section
          id="perubahan-terbaru"
          className={styles.content}
          aria-label={isShowingSearchResults ? "Hasil pencarian peraturan" : "Perubahan terbaru"}
        >
          {/* Kolom Pencarian di dalam kolom list peraturan */}
          <div className={styles.searchBlock}>
            <div className={styles.searchWrap} ref={searchWrapRef}>
              <form
                role="search"
                className={styles.searchForm}
                onSubmit={handleHeroSearchSubmit}
              >
                <Search size={18} className={styles.searchIcon} aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="search"
                  className={styles.searchInput}
                  value={query}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setQuery(nextVal);
                    setDropdownOpen(true);
                    setActiveIndex(-1);
                    if (nextVal.trim() === "" && submittedQuery) {
                      clearSearch();
                    }
                  }}
                  onFocus={() => {
                    setSearchFocused(true);
                    setDropdownOpen(true);
                  }}
                  onBlur={() => setSearchFocused(false)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={
                    searchFocused
                      ? "Contoh: izin usaha UMKM, UU ITE, atau Pasal 27"
                      : "Cari peraturan, topik, atau nomor pasal..."
                  }
                  aria-label="Cari peraturan, topik, atau nomor pasal"
                  aria-expanded={dropdownOpen && suggestions.length > 0}
                  aria-controls="jelajah-search-listbox"
                  autoComplete="off"
                />
                {query ? (
                  <button
                    type="button"
                    className={styles.clearIconBtn}
                    onClick={clearSearch}
                    aria-label="Hapus kata kunci pencarian"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                ) : (
                  <kbd className={styles.kbdHint} aria-hidden="true">
                    /
                  </kbd>
                )}
                <button type="submit" className={styles.searchSubmit}>
                  Cari Peraturan
                </button>
              </form>

              {dropdownOpen && suggestions.length > 0 && (
                <div className={styles.searchDropdown}>
                  <ul id="jelajah-search-listbox" role="listbox" aria-label="Saran peraturan">
                    {suggestions.map((item, idx) => (
                      <li
                        key={item.href}
                        role="option"
                        aria-selected={activeIndex === idx}
                        className={styles.searchOption}
                        onPointerDown={(e) => e.preventDefault()}
                        onClick={() => router.push(buildReadHref(item.href))}
                      >
                        <span className={styles.optionKind}>{item.kind}</span>
                        <span className={styles.optionTitle}>{item.title}</span>
                        <span className={styles.optionYear}>{item.year ?? ""}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Status ringkas di bawah kolom cari (muncul saat mencari / memfilter) */}
            {(isShowingSearchResults || hasActiveFilter) && (
              <div className={styles.searchStatusRow} role="status" aria-live="polite">
                {isShowingSearchResults ? (
                  <>
                    <p className={styles.searchStatus}>
                      {isSearching ? (
                        <span className={styles.searchingInline}>
                          <Loader2 size={14} className={styles.spinIcon} aria-hidden="true" />
                          Mencari peraturan untuk “{submittedQuery}”…
                        </span>
                      ) : searchResponse?.state === "busy" ? (
                        `Pencarian katalog resmi sedang sibuk — menampilkan ${displayedSearchResults.length} hasil lokal untuk “${submittedQuery}”.`
                      ) : displayedSearchResults.length > 0 ? (
                        `Menampilkan ${displayedSearchResults.length} peraturan untuk “${submittedQuery}”.`
                      ) : (
                        `Tidak ditemukan peraturan untuk “${submittedQuery}”.`
                      )}
                    </p>
                    <button
                      type="button"
                      className={styles.statusResetBtn}
                      onClick={clearSearch}
                      aria-label="Hapus pencarian"
                      title="Hapus pencarian"
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <>
                    <p className={styles.searchStatus}>
                      {isFilterLoading ? (
                        <span className={styles.searchingInline}>
                          <Loader2 size={14} className={styles.spinIcon} aria-hidden="true" />
                          Memuat peraturan
                          {selectedCategoryTitle ? ` jenis ${selectedCategoryTitle}` : ""}…
                        </span>
                      ) : (
                        <>
                          Menampilkan <strong>{filteredChanges.length} peraturan</strong>
                          {selectedCategoryTitle ? ` pada jenis ${selectedCategoryTitle}` : ""}.
                        </>
                      )}
                    </p>
                    <button
                      type="button"
                      className={styles.statusResetBtn}
                      onClick={() => resetAll(true)}
                      aria-label="Tampilkan semua"
                      title="Tampilkan semua"
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Mobile-only filter jenis peraturan (sidebar tersembunyi di < 1024px) */}
          <div className={styles.mobileKinds} role="group" aria-label="Filter jenis peraturan">
            {REGULATION_CATEGORIES.map((category) => {
              const isSelected = !isShowingSearchResults && selectedKind === category.code;
              return (
                <button
                  key={category.code}
                  type="button"
                  className={`${styles.mobileChip} ${isSelected ? styles.mobileChipActive : ""}`}
                  aria-pressed={isSelected}
                  onClick={() => handleCategoryClick(category.code)}
                >
                  {KIND_BADGE_CODE[category.code]}
                </button>
              );
            })}
          </div>

          {isShowingSearchResults ? (
            displayedSearchResults.length === 0 && !isSearching ? (
              <div className={styles.emptyState}>
                <p>
                  Belum ada regulasi yang cocok untuk <strong>“{submittedQuery}”</strong>. Coba
                  gunakan kata kunci topik lain atau nomor peraturan.
                </p>
                <div className={styles.emptyActions}>
                  <button type="button" className={styles.resetBtn} onClick={clearSearch}>
                    Tampilkan semua peraturan
                  </button>
                  <Link href="/asisten?alat=bandingkan" className={styles.secondaryLink}>
                    Bandingkan draf sendiri
                  </Link>
                </div>
              </div>
            ) : (
              <div className={styles.feedList}>
                {displayedSearchResults.map((result) => {
                  const regulationRef =
                    result.kicker ??
                    `${result.kind.toUpperCase()}${result.year ? ` · ${result.year}` : ""}`;
                  const status: RegulationChangeStatus = result.status ?? "Berlaku";
                  const fullDate = extractFullIndonesianDate(
                    result.dateLabel,
                    result.updatedAt,
                  );

                  return (
                    <article key={result.href} className={styles.feedItem}>
                      <h2 className={styles.feedTitle}>
                        <Link
                          href={
                            result.hasComparison !== false
                              ? buildReadHref(result.href)
                              : result.href
                          }
                          prefetch={result.href.startsWith("/pasal/akn/") ? false : undefined}
                        >
                          {result.title}
                        </Link>
                      </h2>

                      <div className={styles.feedMeta}>
                        <div className={styles.feedMetaLeft}>
                          <StatusBadge status={status} />
                          <span className={styles.feedRegulationRef}>{regulationRef}</span>
                          {fullDate ? <span className={styles.feedDate}>· {fullDate}</span> : null}
                        </div>
                        <Link
                          href={result.href}
                          className={styles.compareLink}
                          prefetch={result.href.startsWith("/pasal/akn/") ? false : undefined}
                        >
                          {result.hasComparison !== false ? "Lihat Perubahan" : "Buka Peraturan"}
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : filteredChanges.length === 0 ? (
            <div className={styles.emptyState}>
              <p>Belum ada ringkasan perubahan untuk filter ini.</p>
              <button
                type="button"
                className={styles.resetBtn}
                onClick={() => resetAll(true)}
              >
                Tampilkan semua peraturan
              </button>
            </div>
          ) : (
            <div className={styles.feedList}>
              {filteredChanges.map((item) => {
                const fullDate = extractFullIndonesianDate(item.dateLabel, item.updatedAt);
                return (
                  <article key={item.id} className={styles.feedItem}>
                    <h2 className={styles.feedTitle}>
                      <Link
                        href={item.hasComparison ? buildReadHref(item.href) : item.href}
                        prefetch={item.href.startsWith("/pasal/akn/") ? false : undefined}
                      >
                        {item.title}
                      </Link>
                    </h2>

                    <div className={styles.feedMeta}>
                      <div className={styles.feedMetaLeft}>
                        <StatusBadge status={item.status} />
                        <span className={styles.feedRegulationRef}>{item.kicker}</span>
                        {fullDate ? <span className={styles.feedDate}>· {fullDate}</span> : null}
                      </div>
                      {item.hasComparison && (
                        <Link
                          href={item.href}
                          className={styles.compareLink}
                          prefetch={item.href.startsWith("/pasal/akn/") ? false : undefined}
                        >
                          Lihat Perubahan
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Floating Accessible Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          className={styles.toastWrap}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className={styles.toastCard}>
            <span className={styles.toastIcon} aria-hidden="true">
              <Check size={15} />
            </span>
            <span className={styles.toastMessage}>{toast.message}</span>
            <button
              type="button"
              className={styles.toastClose}
              aria-label="Tutup pemberitahuan"
              onClick={() => setToast(null)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
