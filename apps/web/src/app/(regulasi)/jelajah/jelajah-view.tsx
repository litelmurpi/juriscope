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
  Pencil,
  Search,
  Sparkles,
} from "lucide-react";
import {
  POPULAR_TOPICS,
  REGULATION_CATEGORIES,
  REGULATION_CHANGES,
  type RegulationChangeStatus,
  type RegulationKindCode,
} from "@/lib/regulation-catalog";
import {
  findLocalResults,
  normalizeRegulationQuery,
  type RegulationResult,
  type RegulationSearch,
} from "@/lib/regulation-search";
import styles from "./jelajah.module.css";

const WATCHLIST_KEY = "juriscope:watchlist";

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

export function JelajahView() {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [suggestions, setSuggestions] = React.useState<RegulationResult[]>([]);
  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);

  const [selectedTopic, setSelectedTopic] = React.useState<string | null>(null);
  const [selectedKind, setSelectedKind] = React.useState<RegulationKindCode | null>(null);
  const [showSavedOnly, setShowSavedOnly] = React.useState(false);
  const [showAll, setShowAll] = React.useState(false);
  const [watchedIds, setWatchedIds] = React.useState<string[]>(["pp-20-2025-pdp"]);

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const searchWrapRef = React.useRef<HTMLDivElement>(null);
  const feedSectionRef = React.useRef<HTMLElement>(null);

  // Load saved watchlist from localStorage
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(WATCHLIST_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) {
          setWatchedIds(parsed);
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const toggleWatch = (id: string) => {
    setWatchedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  // Focus hero search with "/" shortcut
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

  // Live autocomplete query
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
        const res = await fetch(`/api/discovery/search?q=${encodeURIComponent(clean)}`, {
          signal: controller.signal,
        });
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

  const handleHeroSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (dropdownOpen && activeIndex >= 0 && suggestions[activeIndex]) {
      router.push(suggestions[activeIndex].href);
      return;
    }
    const clean = normalizeRegulationQuery(query);
    if (clean.length >= 2) {
      router.push(`/cari?q=${encodeURIComponent(clean)}`);
    }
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

  const scrollToFeed = () => {
    feedSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleTopicClick = (topic: string) => {
    setShowSavedOnly(false);
    setSelectedKind(null);
    setSelectedTopic((prev) => (prev === topic ? null : topic));
    scrollToFeed();
  };

  const handleCategoryClick = (code: RegulationKindCode) => {
    setShowSavedOnly(false);
    setSelectedTopic(null);
    setSelectedKind((prev) => (prev === code ? null : code));
    scrollToFeed();
  };

  const resetFilters = () => {
    setSelectedTopic(null);
    setSelectedKind(null);
    setShowSavedOnly(false);
  };

  const filteredChanges = React.useMemo(() => {
    return REGULATION_CHANGES.filter((item) => {
      if (showSavedOnly && !watchedIds.includes(item.id)) return false;
      if (selectedKind && item.kindCode !== selectedKind) return false;
      if (selectedTopic && !item.topics.includes(selectedTopic)) return false;
      return true;
    });
  }, [selectedKind, selectedTopic, showSavedOnly, watchedIds]);

  const hasActiveFilter = Boolean(selectedTopic || selectedKind || showSavedOnly);
  const visibleChanges =
    showAll || hasActiveFilter ? filteredChanges : filteredChanges.slice(0, 3);

  const selectedCategoryTitle = selectedKind
    ? REGULATION_CATEGORIES.find((cat) => cat.code === selectedKind)?.title
    : null;

  return (
    <div className={styles.shell}>
      {/* Hero Section — Centered Editorial Search */}
      <section className={styles.hero} aria-labelledby="jelajah-hero-title">
        <div className={styles.heroInner}>
          
          <h1 id="jelajah-hero-title" className={styles.heroTitle}>
            Pahami apa yang berubah dalam peraturan Indonesia.
          </h1>

          <p className={styles.heroSubtitle}>
            Telusuri undang-undang dan peraturan terbaru, perbandingan pasal kata demi kata, dan rujukan dokumen resmi.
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
                  setQuery(e.target.value);
                  setDropdownOpen(true);
                  setActiveIndex(-1);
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
                      onClick={() => router.push(item.href)}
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

          <div className={styles.topicsRow} role="group" aria-label="Topik populer">
            <span>Topik populer:</span>
            {POPULAR_TOPICS.slice(0, 3).map((topic) => {
              const isActive = selectedTopic === topic;
              return (
                <button
                  key={topic}
                  type="button"
                  className={`${styles.topicBtn} ${isActive ? styles.topicBtnActive : ""}`}
                  aria-pressed={isActive}
                  onClick={() => handleTopicClick(topic)}
                >
                  {topic}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 2: Ringkasan Perubahan Terbaru */}
      <section
        id="perubahan-terbaru"
        ref={feedSectionRef}
        className={styles.section}
        aria-labelledby="recent-changes-title"
      >
        <div className={styles.sectionHeader}>
          <div>
            <h2 id="recent-changes-title" className={styles.sectionTitle}>
              {showSavedOnly ? "Koleksi Peraturan Saya" : "Ringkasan Perubahan Terbaru"}
            </h2>
            <p className={styles.sectionDesc}>
              {showSavedOnly
                ? "Daftar peraturan yang kamu tandai untuk dipantau perubahannya."
                : "Peraturan yang baru diterbitkan atau mengubah ketentuan sebelumnya, diringkas agar mudah dipahami."}
            </p>
          </div>

          <div className={styles.sectionActions}>
            <button
              type="button"
              className={`${styles.savedToggle} ${showSavedOnly ? styles.savedToggleActive : ""}`}
              aria-pressed={showSavedOnly}
              onClick={() => {
                setSelectedKind(null);
                setSelectedTopic(null);
                setShowSavedOnly((prev) => !prev);
              }}
            >
              <Bell size={14} aria-hidden="true" />
              <span>Koleksi Saya</span>
              {watchedIds.length > 0 && (
                <span className={styles.savedCount}>{watchedIds.length}</span>
              )}
            </button>

            {!hasActiveFilter ? (
              <button
                type="button"
                className={styles.sectionAction}
                onClick={() => setShowAll((prev) => !prev)}
              >
                {showAll ? "Tampilkan ringkas" : "Lihat semua perubahan"}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            ) : (
              <Link href="/cari" className={styles.sectionAction}>
                Cari di seluruh arsip
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

        {hasActiveFilter && (
          <div className={styles.filterStrip} role="status">
            <span>
              Menampilkan <strong>{filteredChanges.length} peraturan</strong>
              {selectedTopic ? ` untuk topik “${selectedTopic}”` : ""}
              {selectedCategoryTitle ? ` pada jenis ${selectedCategoryTitle}` : ""}
              {showSavedOnly ? " dalam Koleksi Saya" : ""}
            </span>
            <button type="button" className={styles.filterReset} onClick={resetFilters}>
              Tampilkan semua
            </button>
          </div>
        )}

        {visibleChanges.length === 0 ? (
          <div className={styles.emptyState}>
            <p>
              {showSavedOnly
                ? "Belum ada peraturan yang kamu simpan. Tekan ikon lonceng pada peraturan untuk memantaunya."
                : "Belum ada ringkasan perubahan untuk filter ini di katalog lokal."}
            </p>
            <button type="button" className={styles.filterReset} onClick={resetFilters}>
              Kembali ke semua perubahan
            </button>
          </div>
        ) : (
          <div className={styles.feedList}>
            {visibleChanges.map((item) => {
              const isWatched = watchedIds.includes(item.id);
              return (
                <article key={item.id} className={styles.feedItem}>
                  <div className={styles.feedTop}>
                    <span className={styles.feedKicker}>{item.kicker}</span>
                    <button
                      type="button"
                      className={`${styles.watchBtn} ${isWatched ? styles.watchBtnActive : ""}`}
                      aria-pressed={isWatched}
                      aria-label={
                        isWatched
                          ? `Berhenti memantau ${item.title}`
                          : `Pantau perubahan ${item.title}`
                      }
                      title={isWatched ? "Tersimpan di Koleksi Saya" : "Pantau perubahan"}
                      onClick={() => toggleWatch(item.id)}
                    >
                      {isWatched ? <BellRing size={17} /> : <Bell size={17} />}
                    </button>
                  </div>

                  <h3 className={styles.feedTitle}>
                    <Link href={item.href}>{item.title}</Link>
                  </h3>

                  <p className={styles.feedSummary}>{item.summary}</p>

                  <div className={styles.feedMeta}>
                    <StatusBadge status={item.status} />
                    <span>
                      {item.issuer} · {item.dateLabel}
                    </span>
                    {item.hasComparison && (
                      <Link href={item.href} className={styles.compareLink}>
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
            const isSelected = selectedKind === category.code;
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
    </div>
  );
}
