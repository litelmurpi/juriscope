"use client";

import * as React from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import type {
  GlossaryCategory,
  GlossaryEntry,
  HierarchyLevel,
} from "@/lib/glossary";
import styles from "./istilah.module.css";

interface CategoryGroup {
  category: GlossaryCategory;
  entries: GlossaryEntry[];
}

interface GlossaryBrowserProps {
  groups: readonly CategoryGroup[];
  hierarchy: readonly HierarchyLevel[];
  totalEntries: number;
}

function matchesText(haystack: string, needle: string): boolean {
  return haystack.toLocaleLowerCase("id-ID").includes(needle);
}

function matchesEntry(entry: GlossaryEntry, needle: string): boolean {
  return (
    matchesText(entry.term, needle) ||
    matchesText(entry.expansion, needle) ||
    matchesText(entry.description, needle) ||
    (entry.example ? matchesText(entry.example, needle) : false)
  );
}

function matchesHierarchyLevel(item: HierarchyLevel, needle: string): boolean {
  return (
    matchesText(item.label, needle) ||
    matchesText(item.shortLabel, needle) ||
    matchesText(item.note, needle)
  );
}

export function GlossaryBrowser({
  groups,
  hierarchy,
  totalEntries,
}: GlossaryBrowserProps) {
  const [query, setQuery] = React.useState("");
  const normalized = query.trim().toLocaleLowerCase("id-ID");

  const filteredGroups = React.useMemo(() => {
    if (!normalized) {
      return groups.map((group) => ({
        ...group,
        visibleHierarchy: group.category.id === "hierarki" ? hierarchy : [],
      }));
    }

    return groups
      .map((group) => {
        const categoryMatches =
          matchesText(group.category.title, normalized) ||
          matchesText(group.category.description, normalized);

        const entries = categoryMatches
          ? group.entries
          : group.entries.filter((entry) => matchesEntry(entry, normalized));

        const visibleHierarchy =
          group.category.id === "hierarki"
            ? categoryMatches
              ? hierarchy
              : hierarchy.filter((item) => matchesHierarchyLevel(item, normalized))
            : [];

        return {
          category: group.category,
          entries,
          visibleHierarchy,
        };
      })
      .filter((group) => group.entries.length > 0 || group.visibleHierarchy.length > 0);
  }, [groups, hierarchy, normalized]);

  const visibleCount = filteredGroups.reduce(
    (sum, group) => sum + group.entries.length,
    0,
  );

  const visibleEntryIds = React.useMemo(
    () =>
      new Set(
        filteredGroups.flatMap((group) => group.entries.map((entry) => entry.id)),
      ),
    [filteredGroups],
  );

  return (
    <div className={styles.workspace}>
      <aside className={styles.sidebar} aria-label="Panel navigasi kategori">
        <nav aria-label="Daftar kategori istilah">
          <p className={styles.tocLabel}>Kategori</p>
          {filteredGroups.length > 0 ? (
            <ul className={styles.tocList}>
              {filteredGroups.map(({ category, entries, visibleHierarchy }) => (
                <li key={category.id}>
                  <a className={styles.tocLink} href={`#${category.id}`}>
                    <span>{category.title}</span>
                    <span className={styles.tocCount}>
                      {entries.length > 0 ? entries.length : visibleHierarchy.length}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.tocEmpty}>Tidak ada kategori yang cocok.</p>
          )}
        </nav>
        <div className={styles.sidebarNote}>
          <p>
            Setiap istilah punya tautan langsung, misalnya{" "}
            <code>/istilah#pp</code> untuk Peraturan Pemerintah.
          </p>
          <Link href="/cari">Cari peraturan resmi</Link>
        </div>
      </aside>

      <div className={styles.content}>
        {filteredGroups.length > 0 ? (
          <nav className={styles.mobileJump} aria-label="Lompat ke kategori">
            {filteredGroups.map(({ category }) => (
              <a key={category.id} href={`#${category.id}`}>
                {category.title}
              </a>
            ))}
          </nav>
        ) : null}

        <div className={styles.searchBlock}>
          <label className={styles.searchLabel} htmlFor="glossary-search">
            Cari singkatan, istilah hukum, atau kode peraturan
          </label>
          <div className={styles.searchField}>
            <Search size={18} className={styles.searchIcon} aria-hidden="true" />
            <input
              id="glossary-search"
              type="search"
              className={styles.searchInput}
              placeholder="Contoh: PP, Perppu, jo., wajib, pasal karet"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
            />
            {query ? (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={() => setQuery("")}
                aria-label="Hapus kata kunci pencarian"
              >
                <X size={14} aria-hidden="true" />
                <span>Hapus</span>
              </button>
            ) : null}
          </div>
          <p className={styles.searchStatus} role="status" aria-live="polite">
            {normalized
              ? visibleCount > 0
                ? `Menampilkan ${visibleCount} dari ${totalEntries} istilah untuk "${query.trim()}".`
                : `Tidak ada istilah yang cocok untuk "${query.trim()}".`
              : `Menampilkan ${totalEntries} istilah dalam ${groups.length} kategori.`}
          </p>
        </div>

        {filteredGroups.length === 0 ? (
          <div className={styles.emptyState}>
            <p>
              Coba kata kunci lain seperti <strong>UU</strong>,{" "}
              <strong>PP</strong>, <strong>Perda</strong>, atau{" "}
              <strong>pasal karet</strong>.
            </p>
            <button
              type="button"
              className={styles.resetBtn}
              onClick={() => setQuery("")}
            >
              Tampilkan semua istilah
            </button>
          </div>
        ) : (
          filteredGroups.map(({ category, entries, visibleHierarchy }) => (
            <section
              key={category.id}
              id={category.id}
              className={styles.section}
              aria-labelledby={`heading-${category.id}`}
            >
              <header className={styles.sectionHead}>
                <h2 id={`heading-${category.id}`}>{category.title}</h2>
                <p>{category.description}</p>
              </header>

              {visibleHierarchy.length > 0 ? (
                <div className={styles.hierarchyBox}>
                  <p className={styles.hierarchyCaption}>
                    Urutan Pasal 7 ayat (1) UU 12/2011 (dari tertinggi ke daerah)
                  </p>
                  <ol className={styles.hierarchyList}>
                    {visibleHierarchy.map((level) => (
                      <li
                        key={level.order}
                        value={level.order}
                        className={styles.hierarchyItem}
                      >
                        <span className={styles.hierarchyOrder} aria-hidden="true">
                          {level.order}
                        </span>
                        <div className={styles.hierarchyText}>
                          <div className={styles.hierarchyTitleRow}>
                            <span className={styles.hierarchyName}>
                              {level.label}
                            </span>
                            {visibleEntryIds.has(level.entryId) ? (
                              <a
                                href={`#${level.entryId}`}
                                className={styles.hierarchyTag}
                              >
                                {level.shortLabel}
                              </a>
                            ) : (
                              <span className={styles.hierarchyTagStatic}>
                                {level.shortLabel}
                              </span>
                            )}
                            {level.secondaryEntryId &&
                            visibleEntryIds.has(level.secondaryEntryId) ? (
                              <a
                                href={`#${level.secondaryEntryId}`}
                                className={styles.hierarchyTag}
                              >
                                Detail Perppu
                              </a>
                            ) : null}
                          </div>
                          <p className={styles.hierarchyNote}>{level.note}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}

              {entries.length > 0 ? (
                <dl className={styles.dl}>
                  {entries.map((entry) => (
                    <div key={entry.id} id={entry.id} className={styles.entry}>
                      <dt className={styles.entryHeader}>
                        <span className={styles.term}>{entry.term}</span>
                        <span className={styles.expansion}>{entry.expansion}</span>
                        <a
                          href={`#${entry.id}`}
                          className={styles.anchorLink}
                          aria-label={`Tautan langsung ke ${entry.term}`}
                        >
                          #
                        </a>
                      </dt>
                      <dd className={styles.entryBody}>
                        <p className={styles.description}>{entry.description}</p>
                        {entry.example ? (
                          <p className={styles.example}>
                            <span>{entry.exampleLabel ?? "Contoh"}:</span>{" "}
                            {entry.example}
                          </p>
                        ) : null}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </section>
          ))
        )}
      </div>
    </div>
  );
}
