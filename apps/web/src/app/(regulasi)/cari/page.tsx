import type { Metadata } from "next";
import type { ReactNode } from "react";
import { FileText, Search } from "lucide-react";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { normalizeRegulationQuery } from "@/lib/regulation-search";
import { searchRegulations } from "@/lib/pasal-id";
import styles from "../discovery.module.css";

export const metadata: Metadata = { title: "Cari regulasi | Juriscope" };

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildTermPattern(term: string) {
  const escaped = escapeRegExp(term);
  if (/^\d+$/.test(term)) {
    return `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{N}])`;
  }
  return `(?<![\\p{L}\\p{N}])${escaped}`;
}

function buildHighlightRegex(query: string): RegExp | null {
  const normalized = query.trim().replace(/\s+/g, " ");
  if (!normalized) return null;

  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const validTokens = rawTokens.filter((token) => /^\d+$/.test(token) || token.length >= 3);
  if (validTokens.length === 0) return null;

  const candidates = validTokens.length > 1
    ? [normalized, ...validTokens]
    : validTokens;
  const terms = Array.from(new Set(candidates)).sort((a, b) => b.length - a.length);

  return new RegExp(`(${terms.map(buildTermPattern).join("|")})`, "giu");
}

function highlightQuery(text: string, query: string, keyPrefix = "hl"): ReactNode {
  const pattern = buildHighlightRegex(query);
  if (!pattern) return text;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      nodes.push(text.slice(lastIndex, index));
    }
    nodes.push(
      <mark key={`${keyPrefix}-${index}`} className={styles.highlight}>
        {match[0]}
      </mark>,
    );
    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : text;
}

type SnippetSegment = { text: string; marked: boolean };

function parseSnippetSegments(raw: string): SnippetSegment[] {
  const markerRegex = /<(mark|em|b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  const segments: SnippetSegment[] = [];
  let lastIndex = 0;

  const pushClean = (value: string, marked: boolean) => {
    const clean = value.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    if (clean) segments.push({ text: clean, marked });
  };

  for (const match of raw.matchAll(markerRegex)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      pushClean(raw.slice(lastIndex, index), false);
    }
    pushClean(match[2] ?? "", true);
    lastIndex = index + match[0].length;
  }

  if (lastIndex < raw.length) {
    pushClean(raw.slice(lastIndex), false);
  }

  return segments;
}

function renderSnippet(rawSnippet: string, query: string): ReactNode {
  const segments = parseSnippetSegments(rawSnippet);
  if (segments.length === 0) return null;

  const fullText = segments.map((segment) => segment.text).join("").trim();
  if (!fullText) return null;

  let firstMatchIndex = -1;
  let offset = 0;
  for (const segment of segments) {
    if (segment.marked) {
      firstMatchIndex = offset;
      break;
    }
    offset += segment.text.length;
  }

  if (firstMatchIndex < 0) {
    const pattern = buildHighlightRegex(query);
    const match = pattern ? pattern.exec(fullText) : null;
    firstMatchIndex = match?.index ?? 0;
  }

  const maxChars = 200;
  let start = 0;
  let end = fullText.length;

  if (fullText.length > maxChars) {
    start = Math.max(0, firstMatchIndex - 70);
    end = Math.min(fullText.length, start + maxChars);
    if (end === fullText.length) {
      start = Math.max(0, end - maxChars);
    }
    if (start > 0) {
      const nextSpace = fullText.indexOf(" ", start);
      if (nextSpace !== -1 && nextSpace + 1 <= firstMatchIndex) {
        start = nextSpace + 1;
      }
    }
    if (end < fullText.length) {
      const prevSpace = fullText.lastIndexOf(" ", end);
      if (prevSpace > firstMatchIndex + 10 && prevSpace > start + 80) {
        end = prevSpace;
      }
    }
  }

  const nodes: ReactNode[] = [];
  if (start > 0) nodes.push("…");

  let cursor = 0;
  segments.forEach((segment, idx) => {
    const segStart = cursor;
    const segEnd = cursor + segment.text.length;
    cursor = segEnd;

    const sliceStart = Math.max(start, segStart);
    const sliceEnd = Math.min(end, segEnd);
    if (sliceStart >= sliceEnd) return;

    const slice = segment.text.slice(sliceStart - segStart, sliceEnd - segStart);
    if (segment.marked) {
      nodes.push(
        <mark key={`api-hl-${idx}`} className={styles.highlight}>
          {slice}
        </mark>,
      );
    } else {
      nodes.push(highlightQuery(slice, query, `seg-${idx}`));
    }
  });

  if (end < fullText.length) nodes.push("…");
  return nodes;
}

type StatusMeta = { label: string; className: string };

function getStatusMeta(status: string | null | undefined, uncertain?: boolean): StatusMeta | null {
  if (uncertain) {
    return { label: "Belum dapat dipastikan", className: styles.statusNeutral };
  }
  const key = status?.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!key) return null;

  const map: Record<string, StatusMeta> = {
    berlaku: { label: "Berlaku", className: styles.statusValid },
    diubah: { label: "Diubah", className: styles.statusAmended },
    dicabut: { label: "Dicabut", className: styles.statusRevoked },
    dicabut_sebagian: { label: "Dicabut sebagian", className: styles.statusRevoked },
    tidak_berlaku: { label: "Tidak berlaku", className: styles.statusRevoked },
    rancangan: { label: "Rancangan", className: styles.statusNeutral },
  };

  return map[key] ?? null;
}

function formatNumberYear(number: string | null | undefined, year: number | null) {
  if (number && year !== null) return `${number}/${year}`;
  if (year !== null) return String(year);
  if (number) return `No. ${number}`;
  return null;
}

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const query = normalizeRegulationQuery(typeof q === "string" ? q : "");
  const search = query.length >= 2 ? await searchRegulations(query, 20) : null;

  return (
    <JuriscopePageFrame>
      <section className={styles.page} aria-labelledby="search-title">
        <h1 id="search-title">Cari regulasi</h1>
        <form role="search" className="cnl-search-form" action="/cari">
          <label className="cnl-sr" htmlFor="results-query">Judul, topik, atau nomor pasal</label>
          <Search size={18} strokeWidth={1.7} aria-hidden="true" />
          <input id="results-query" name="q" type="search" required minLength={2} maxLength={120}
            defaultValue={query} placeholder="Judul, topik, atau pasal" />
          <button type="submit">Cari regulasi</button>
        </form>
        {search && (
          <div className={styles.results}>
            <h2>Hasil untuk “{query}”</h2>
            {search.state === "busy" && <p>Pencarian sedang sibuk. Coba lagi sebentar.</p>}
            {search.state === "offline" && <p>Data regulasi belum dapat dimuat. Coba lagi nanti.</p>}
            {search.state === "ready" && search.results.length === 0 && <p>Data regulasi tidak ditemukan.</p>}
            {search.results.length > 0 && (
              <ul className={styles.resultList}>
                {search.results.map((result) => {
                  const subjectText = result.subject ?? result.title;
                  const numberYear = formatNumberYear(result.number, result.year);
                  const statusMeta = getStatusMeta(result.status, result.statusUncertain);
                  const hasFooter = Boolean(result.documentUrl || result.institution);

                  return (
                    <li key={result.href}>
                      <article className={styles.resultCard}>
                        <header className={styles.cardHeader}>
                          <span className={styles.cardKind}>{result.kind}</span>
                          {numberYear && (
                            <span className={styles.cardNumberYear}>{numberYear}</span>
                          )}
                          {statusMeta && (
                            <span className={`${styles.cardStatus} ${statusMeta.className}`}>
                              {statusMeta.label}
                            </span>
                          )}
                        </header>

                        <div className={styles.cardBody}>
                          {result.fullName && (
                            <p className={styles.cardFullName}>
                              {highlightQuery(result.fullName, query, "full")}
                            </p>
                          )}
                          <h3 className={styles.cardTitle}>
                            <a className={styles.cardLink} href={result.href}>
                              {highlightQuery(subjectText, query, "subj")}
                            </a>
                          </h3>
                          {result.passageSnippet ? (
                            <p className={styles.cardSnippet}>
                              {result.passageHeading && (
                                <span className={styles.cardSnippetHeading}>
                                  {result.passageHeading} —{" "}
                                </span>
                              )}
                              {renderSnippet(result.passageSnippet, query)}
                            </p>
                          ) : result.matchedPassage ? (
                            <p className={styles.cardPassage}>{result.matchedPassage}</p>
                          ) : null}
                        </div>

                        {hasFooter && (
                          <footer className={styles.cardFooter}>
                            {result.documentUrl && (
                              <div className={styles.cardDocGroup}>
                                <span className={styles.cardDocLabel}>Dokumen</span>
                                <a
                                  className={styles.cardDocLink}
                                  href={result.documentUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Naskah resmi ${result.title} (buka di tab baru)`}
                                >
                                  <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
                                  <span>Naskah resmi</span>
                                </a>
                              </div>
                            )}
                            {result.institution && (
                              <span className={styles.cardInstitution}>{result.institution}</span>
                            )}
                          </footer>
                        )}
                      </article>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>
    </JuriscopePageFrame>
  );
}
