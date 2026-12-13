"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  BellRing,
  CheckCircle2,
  Loader2,
  LogIn,
  Pencil,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  clearPendingIntent,
  readPendingIntent,
  savePendingIntent,
} from "@/components/workspace/pending-intent";
import { useSession } from "@/lib/auth-client";
import {
  POPULAR_TOPICS,
  REGULATION_CATEGORIES,
  REGULATION_CHANGES,
  type RegulationChangeStatus,
  type RegulationKindCode,
} from "@/lib/regulation-catalog";
import {
  buildReadHref,
  findLocalResults,
  normalizeRegulationQuery,
  type RegulationResult,
  type RegulationSearch,
} from "@/lib/regulation-search";
import styles from "./jelajah.module.css";

const NOTIFICATIONS_KEY_PREFIX = "juriscope:notifications:";

type WatchTarget = {
  id: string;
  title: string;
};

type AuthPromptState =
  | { mode: "item"; item: WatchTarget }
  | { mode: "filter" }
  | null;

export interface JelajahUser {
  id: string;
  name: string;
}

function StatusBadge({ status }: { status: RegulationChangeStatus }) {
  if (status === "Diubah") {
    return (
      <span className={`${styles.statusBadge} ${styles.statusDiubah}`}>
        <Pencil aria-hidden="true" />
        Diubah
      </span>
    );
  }
  if (status === "Baru") {
    return (
      <span className={`${styles.statusBadge} ${styles.statusBaru}`}>
        <Sparkles aria-hidden="true" />
        Baru
      </span>
    );
  }
  if (status === "Berlaku") {
    return (
      <span className={`${styles.statusBadge} ${styles.statusBerlaku}`}>
        <CheckCircle2 aria-hidden="true" />
        Berlaku
      </span>
    );
  }
  return (
    <span className={`${styles.statusBadge} ${styles.statusRancangan}`}>
      <AlertCircle aria-hidden="true" />
      Perlu Diwaspadai
    </span>
  );
}

function readStoredNotifications(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${NOTIFICATIONS_KEY_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((entry) => typeof entry === "string")) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function writeStoredNotifications(userId: string, ids: string[]): void {
  try {
    window.localStorage.setItem(`${NOTIFICATIONS_KEY_PREFIX}${userId}`, JSON.stringify(ids));
  } catch {
    // Ignore storage write errors
  }
}

export function JelajahView({
  initialUser = null,
  initialKind = null,
  initialQuery = "",
  initialSearch = null,
}: {
  initialUser?: JelajahUser | null;
  initialKind?: RegulationKindCode | null;
  initialQuery?: string;
  initialSearch?: RegulationSearch | null;
}) {
  const router = useRouter();
  const { data: session, isPending } = useSession();

  const currentUser = React.useMemo<JelajahUser | null>(() => {
    if (isPending) return initialUser;
    if (!session?.user) return null;
    return {
      id: session.user.id,
      name: session.user.name || session.user.email || "Pengguna Juriscope",
    };
  }, [initialUser, isPending, session]);

  const isLoggedIn = Boolean(currentUser);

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

  const [selectedTopic, setSelectedTopic] = React.useState<string | null>(null);
  const [selectedKind, setSelectedKind] = React.useState<RegulationKindCode | null>(initialKind);
  const [showSavedOnly, setShowSavedOnly] = React.useState(false);
  const [watchedIds, setWatchedIds] = React.useState<string[]>([]);
  const [authPrompt, setAuthPrompt] = React.useState<AuthPromptState>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const searchWrapRef = React.useRef<HTMLDivElement>(null);
  const feedSectionRef = React.useRef<HTMLElement>(null);
  const loginBtnRef = React.useRef<HTMLButtonElement>(null);
  const resumedIntentRef = React.useRef(false);
  const searchAbortRef = React.useRef<AbortController | null>(null);

  // Sync state if server props change via navigation (e.g. breadcrumb link to /jelajah?q=... or /jelajah)
  React.useEffect(() => {
    setQuery(initialQuery);
    setSubmittedQuery(initialQuery.length >= 2 ? initialQuery : "");
    setSearchResponse(initialSearch);
    if (!initialQuery) {
      setSelectedKind(initialKind);
    }
  }, [initialKind, initialQuery, initialSearch]);

  // Load notifications strictly for the authenticated user; clear when logged out
  React.useEffect(() => {
    if (!currentUser) {
      setWatchedIds([]);
      setShowSavedOnly(false);
      return;
    }
    setWatchedIds(readStoredNotifications(currentUser.id));
  }, [currentUser]);

  // Resume pending notification action after returning from /masuk
  React.useEffect(() => {
    if (!currentUser || resumedIntentRef.current) return;
    const pending = readPendingIntent();
    if (!pending) return;

    if (pending.kind === "enable_notification") {
      resumedIntentRef.current = true;
      clearPendingIntent();
      const existing = readStoredNotifications(currentUser.id);
      const next = existing.includes(pending.regulationId)
        ? existing
        : [...existing, pending.regulationId];
      writeStoredNotifications(currentUser.id, next);
      setWatchedIds(next);
      setNotice(`Notifikasi perubahan diaktifkan untuk “${pending.regulationTitle}”.`);
    } else if (pending.kind === "open_notifications_filter") {
      resumedIntentRef.current = true;
      clearPendingIntent();
      setSelectedKind(null);
      setSelectedTopic(null);
      setShowSavedOnly(true);
    }
  }, [currentUser]);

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

  // Manage Escape key and focus for login prompt dialog
  React.useEffect(() => {
    if (!authPrompt) return;
    const raf = window.requestAnimationFrame(() => {
      loginBtnRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAuthPrompt(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [authPrompt]);

  const scrollToFeed = () => {
    feedSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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
    setSelectedTopic(null);
    setSelectedKind(null);
    setShowSavedOnly(false);

    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/jelajah?q=${encodeURIComponent(clean)}`);
    }

    // Immediate local results while querying full API
    const localPreview = findLocalResults(clean, 20);
    setSearchResponse({ state: "ready", results: localPreview });
    setIsSearching(true);
    scrollToFeed();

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

  const handleNotificationToggle = (item: WatchTarget) => {
    if (!currentUser) {
      setAuthPrompt({ mode: "item", item });
      return;
    }

    setWatchedIds((prev) => {
      const wasActive = prev.includes(item.id);
      const next = wasActive ? prev.filter((id) => id !== item.id) : [...prev, item.id];
      writeStoredNotifications(currentUser.id, next);
      setNotice(
        wasActive
          ? `Notifikasi untuk “${item.title}” dinonaktifkan.`
          : `Notifikasi perubahan diaktifkan untuk “${item.title}”.`,
      );
      return next;
    });
  };

  const navigateToAuth = (targetPage: "/masuk" | "/daftar") => {
    const returnUrl = submittedQuery
      ? `/jelajah?q=${encodeURIComponent(submittedQuery)}`
      : "/jelajah";
    if (authPrompt?.mode === "item") {
      savePendingIntent({
        kind: "enable_notification",
        regulationId: authPrompt.item.id,
        regulationTitle: authPrompt.item.title,
        returnUrl,
      });
    } else if (authPrompt?.mode === "filter") {
      savePendingIntent({
        kind: "open_notifications_filter",
        returnUrl,
      });
    }
    setAuthPrompt(null);
    router.push(`${targetPage}?callbackURL=${encodeURIComponent(returnUrl)}`);
  };

  const handleTopicClick = (topic: string | null) => {
    setShowSavedOnly(false);
    setSelectedKind(null);
    setSelectedTopic((prev) => (topic === null || prev === topic ? null : topic));
  };

  const handleCategoryClick = (code: RegulationKindCode) => {
    if (submittedQuery) {
      clearSearch();
    }
    setShowSavedOnly(false);
    setSelectedTopic(null);
    setSelectedKind((prev) => (prev === code ? null : code));
    scrollToFeed();
  };

  const resetFilters = () => {
    setSelectedTopic(null);
    setSelectedKind(null);
    setShowSavedOnly(false);
    if (typeof window !== "undefined" && !submittedQuery) {
      window.history.replaceState(null, "", "/jelajah");
    }
  };

  const sortedChanges = React.useMemo(
    () => [...REGULATION_CHANGES].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [],
  );

  const activeWatchedIds = isLoggedIn ? watchedIds : [];

  const filteredChanges = React.useMemo(() => {
    return sortedChanges.filter((item) => {
      if (showSavedOnly && !activeWatchedIds.includes(item.id)) return false;
      if (selectedKind && item.kindCode !== selectedKind) return false;
      if (selectedTopic && !item.topics.includes(selectedTopic)) return false;
      return true;
    });
  }, [activeWatchedIds, selectedKind, selectedTopic, showSavedOnly, sortedChanges]);

  const hasActiveFilter = Boolean(selectedTopic || selectedKind || showSavedOnly);

  const selectedCategoryTitle = selectedKind
    ? REGULATION_CATEGORIES.find((cat) => cat.code === selectedKind)?.title
    : null;

  const isShowingSearchResults = submittedQuery.length >= 2;
  const displayedSearchResults = searchResponse?.results ?? [];

  return (
    <div className={styles.shell}>
      {/* Hero Section — Centered Editorial Search */}
      <section className={styles.hero} aria-labelledby="jelajah-hero-title">
        <div className={styles.heroInner}>
          <h1 id="jelajah-hero-title" className={styles.heroTitle}>
            Pahami apa yang berubah dalam peraturan Indonesia.
          </h1>

          <p className={styles.heroSubtitle}>
            Telusuri undang-undang dan peraturan terbaru, perbandingan pasal kata demi kata, dan
            rujukan dokumen resmi.
          </p>

          <div className={styles.searchWrap} ref={searchWrapRef}>
            <form
              role="search"
              className={styles.searchForm}
              onSubmit={handleHeroSearchSubmit}
            >
              <Search className={styles.searchIcon} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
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
                    ? "Contoh: izin usaha UMKM"
                    : "Cari peraturan, topik, atau nomor pasal."
                }
                aria-label="Cari peraturan, topik, atau nomor pasal"
                aria-expanded={dropdownOpen && suggestions.length > 0}
                aria-controls="jelajah-search-listbox"
                autoComplete="off"
              />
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
        </div>
      </section>

      {/* Section 2: Hasil Pencarian (when searching) OR Perubahan Terbaru (default) */}
      <section
        id="perubahan-terbaru"
        ref={feedSectionRef}
        className={styles.section}
        aria-labelledby="recent-changes-title"
      >
        {isShowingSearchResults ? (
          <>
            <div className={styles.sectionHeader}>
              <div>
                <h2 id="recent-changes-title" className={styles.sectionTitle}>
                  Hasil Pencarian untuk “{submittedQuery}”
                </h2>
                <p className={styles.sectionDesc} role="status">
                  {isSearching ? (
                    <span className={styles.searchingInline}>
                      <Loader2 size={14} className={styles.spinIcon} aria-hidden="true" />
                      Mencari peraturan yang relevan…
                    </span>
                  ) : searchResponse?.state === "busy" ? (
                    "Layanan pencarian Pasal.id sedang sibuk. Menampilkan hasil yang cocok dari katalog lokal."
                  ) : displayedSearchResults.length > 0 ? (
                    `Ditemukan ${displayedSearchResults.length} peraturan yang cocok.`
                  ) : (
                    "Tidak ditemukan peraturan yang cocok dengan kata kunci tersebut."
                  )}
                </p>
              </div>

              <div className={styles.sectionActions}>
                <button type="button" className={styles.filterReset} onClick={clearSearch}>
                  Kembali ke Perubahan Terbaru
                </button>
              </div>
            </div>

            {displayedSearchResults.length === 0 && !isSearching ? (
              <div className={styles.emptyState}>
                <p>
                  Belum ada regulasi yang cocok untuk <strong>“{submittedQuery}”</strong>. Coba
                  gunakan kata kunci topik lain atau nomor peraturan.
                </p>
                <button type="button" className={styles.filterReset} onClick={clearSearch}>
                  Kembali ke Perubahan Terbaru
                </button>
              </div>
            ) : (
              <div className={styles.feedList}>
                {displayedSearchResults.map((result) => {
                  const itemId = result.id ?? result.href;
                  const isWatched = activeWatchedIds.includes(itemId);
                  const kicker =
                    result.kicker ??
                    `${result.kind.toUpperCase()}${result.year ? ` · ${result.year}` : ""}`;
                  const status: RegulationChangeStatus = result.status ?? "Berlaku";
                  const metaInfo = [
                    result.issuer ?? "Pemerintah Republik Indonesia",
                    result.dateLabel ?? (result.year ? `Tahun ${result.year}` : "Arsip Resmi"),
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <article key={result.href} className={styles.feedItem}>
                      <div className={styles.feedTop}>
                        <span className={styles.feedKicker}>{kicker}</span>
                        <button
                          type="button"
                          className={`${styles.watchBtn} ${isWatched ? styles.watchBtnActive : ""}`}
                          aria-pressed={isLoggedIn ? isWatched : undefined}
                          aria-label={
                            isWatched
                              ? `Nonaktifkan notifikasi untuk ${result.title}`
                              : `Aktifkan notifikasi untuk ${result.title}`
                          }
                          title={
                            !isLoggedIn
                              ? "Masuk terlebih dahulu untuk mengaktifkan notifikasi peraturan ini"
                              : isWatched
                                ? "Notifikasi aktif — klik untuk menonaktifkan"
                                : "Aktifkan notifikasi tentang peraturan ini"
                          }
                          onClick={() =>
                            handleNotificationToggle({ id: itemId, title: result.title })
                          }
                        >
                          {isWatched ? (
                            <BellRing size={17} aria-hidden="true" />
                          ) : (
                            <Bell size={17} aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <h3 className={styles.feedTitle}>
                        <Link
                          href={
                            result.hasComparison !== false ? buildReadHref(result.href) : result.href
                          }
                          prefetch={result.href.startsWith("/pasal/akn/") ? false : undefined}
                        >
                          {result.title}
                        </Link>
                      </h3>

                      {result.description && (
                        <p className={styles.feedSummary}>{result.description}</p>
                      )}

                      <div className={styles.feedMeta}>
                        <StatusBadge status={status} />
                        <span>{metaInfo}</span>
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
            )}
          </>
        ) : (
          <>
            <div className={styles.sectionHeader}>
              <div>
                <h2 id="recent-changes-title" className={styles.sectionTitle}>
                  {showSavedOnly ? "Notifikasi Peraturan Saya" : "Perubahan Terbaru"}
                </h2>
                <p className={styles.sectionDesc}>
                  {showSavedOnly
                    ? "Daftar peraturan yang kamu aktifkan notifikasinya untuk dipantau setiap ada perubahan."
                    : "Peraturan yang baru diterbitkan atau mengubah ketentuan sebelumnya, diurutkan dari pembaruan paling akhir."}
                </p>
              </div>
            </div>

            {/* Quick Topic Filter Bar */}
            <div className={styles.topicToolbar} role="group" aria-label="Filter topik peraturan">
              <button
                type="button"
                className={`${styles.topicChip} ${!hasActiveFilter ? styles.topicChipActive : ""}`}
                aria-pressed={!hasActiveFilter}
                onClick={resetFilters}
              >
                Semua Terbaru
              </button>
              {POPULAR_TOPICS.map((topic) => {
                const isActive = selectedTopic === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    className={`${styles.topicChip} ${isActive ? styles.topicChipActive : ""}`}
                    aria-pressed={isActive}
                    onClick={() => handleTopicClick(topic)}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>

            {notice && (
              <div className={styles.noticeBanner} role="status">
                <div className={styles.noticeContent}>
                  <BellRing size={15} aria-hidden="true" />
                  <span>{notice}</span>
                </div>
                <button
                  type="button"
                  className={styles.noticeClose}
                  aria-label="Tutup pemberitahuan"
                  onClick={() => setNotice(null)}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            )}

            {hasActiveFilter && (
              <div className={styles.filterStrip} role="status">
                <span>
                  Menampilkan <strong>{filteredChanges.length} peraturan</strong>
                  {selectedTopic ? ` untuk topik “${selectedTopic}”` : ""}
                  {selectedCategoryTitle ? ` pada jenis ${selectedCategoryTitle}` : ""}
                  {showSavedOnly ? " dengan notifikasi aktif" : ""}
                </span>
                <button type="button" className={styles.filterReset} onClick={resetFilters}>
                  Tampilkan semua
                </button>
              </div>
            )}

            {filteredChanges.length === 0 ? (
              <div className={styles.emptyState}>
                <p>
                  {showSavedOnly
                    ? "Belum ada notifikasi peraturan yang aktif. Tekan ikon lonceng pada peraturan yang ingin kamu pantau."
                    : "Belum ada ringkasan perubahan untuk filter ini di katalog lokal."}
                </p>
                <button type="button" className={styles.filterReset} onClick={resetFilters}>
                  Kembali ke perubahan terbaru
                </button>
              </div>
            ) : (
              <div className={styles.feedList}>
                {filteredChanges.map((item) => {
                  const isWatched = activeWatchedIds.includes(item.id);
                  return (
                    <article key={item.id} className={styles.feedItem}>
                      <div className={styles.feedTop}>
                        <span className={styles.feedKicker}>{item.kicker}</span>
                        <button
                          type="button"
                          className={`${styles.watchBtn} ${isWatched ? styles.watchBtnActive : ""}`}
                          aria-pressed={isLoggedIn ? isWatched : undefined}
                          aria-label={
                            isWatched
                              ? `Nonaktifkan notifikasi untuk ${item.title}`
                              : `Aktifkan notifikasi untuk ${item.title}`
                          }
                          title={
                            !isLoggedIn
                              ? "Masuk terlebih dahulu untuk mengaktifkan notifikasi peraturan ini"
                              : isWatched
                                ? "Notifikasi aktif — klik untuk menonaktifkan"
                                : "Aktifkan notifikasi tentang peraturan ini"
                          }
                          onClick={() => handleNotificationToggle(item)}
                        >
                          {isWatched ? (
                            <BellRing size={17} aria-hidden="true" />
                          ) : (
                            <Bell size={17} aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <h3 className={styles.feedTitle}>
                        <Link
                          href={item.hasComparison ? buildReadHref(item.href) : item.href}
                          prefetch={item.href.startsWith("/pasal/akn/") ? false : undefined}
                        >
                          {item.title}
                        </Link>
                      </h3>

                      <p className={styles.feedSummary}>{item.summary}</p>

                      <div className={styles.feedMeta}>
                        <StatusBadge status={item.status} />
                        <span>
                          {item.issuer} · {item.dateLabel}
                        </span>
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
          </>
        )}
      </section>

      {/* Section 3: Telusuri Berdasarkan Jenis Peraturan (3x2 Grid) */}
      <section
        className={`${styles.section} ${styles.sectionLast}`}
        aria-labelledby="categories-title"
      >
        <div className={styles.sectionHeader}>
          <h2 id="categories-title" className={styles.sectionTitle}>
            Telusuri Berdasarkan Jenis Peraturan
          </h2>
        </div>

        <div className={styles.categoryGrid}>
          {REGULATION_CATEGORIES.map((category) => {
            const isSelected = !isShowingSearchResults && selectedKind === category.code;
            return (
              <button
                key={category.code}
                type="button"
                className={`${styles.categoryCard} ${isSelected ? styles.categoryCardActive : ""}`}
                aria-pressed={isSelected}
                onClick={() => handleCategoryClick(category.code)}
              >
                <span className={styles.categoryTitle}>{category.title}</span>
                <span className={styles.categoryMeta}>
                  {category.count} · {category.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Login Gate Dialog for Regulation Notifications */}
      {authPrompt && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setAuthPrompt(null)}
          role="presentation"
        >
          <div
            className={styles.modalCard}
            role="dialog"
            aria-modal="true"
            aria-labelledby="jelajah-auth-dialog-title"
            aria-describedby="jelajah-auth-dialog-desc"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalTop}>
              <span className={styles.modalIconWrap} aria-hidden="true">
                <Bell size={18} />
              </span>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Tutup dialog"
                onClick={() => setAuthPrompt(null)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <h2 id="jelajah-auth-dialog-title" className={styles.modalTitle}>
              {authPrompt.mode === "item"
                ? "Masuk untuk mengaktifkan notifikasi"
                : "Masuk untuk melihat notifikasi aktif"}
            </h2>

            <p id="jelajah-auth-dialog-desc" className={styles.modalDesc}>
              {authPrompt.mode === "item" ? (
                <>
                  Kamu perlu masuk ke akun Juriscope terlebih dahulu untuk mengaktifkan
                  notifikasi perubahan tentang{" "}
                  <strong>“{authPrompt.item.title}”</strong>.
                </>
              ) : (
                "Kamu perlu masuk terlebih dahulu untuk melihat dan mengelola daftar peraturan yang notifikasinya diaktifkan."
              )}
            </p>

            <div className={styles.modalActions}>
              <button
                ref={loginBtnRef}
                type="button"
                className={styles.modalPrimaryBtn}
                onClick={() => navigateToAuth("/masuk")}
              >
                <LogIn size={15} aria-hidden="true" />
                <span>Masuk Sekarang</span>
              </button>
              <button
                type="button"
                className={styles.modalCancelBtn}
                onClick={() => setAuthPrompt(null)}
              >
                Nanti saja
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
