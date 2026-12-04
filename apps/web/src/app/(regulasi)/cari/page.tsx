import type { Metadata } from "next";
import { Search } from "lucide-react";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { normalizeRegulationQuery } from "@/lib/regulation-search";
import { searchRegulations } from "@/lib/pasal-id";
import styles from "../discovery.module.css";

export const metadata: Metadata = { title: "Cari regulasi | Juriscope" };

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
            {search.state === "busy" && <p>Pencarian Pasal.id sedang sibuk. Coba lagi sebentar.</p>}
            {search.state === "offline" && <p>Pencarian Pasal.id belum tersedia.</p>}
            {search.state === "ready" && search.results.length === 0 && <p>Belum ada regulasi yang cocok.</p>}
            {search.results.length > 0 && (
              <ul>
                {search.results.map((result) => (
                  <li key={result.href}>
                    <a className={styles.result} href={result.href}>
                      <span className="cnl-search-kind">{result.kind}</span>
                      <span className="cnl-search-name">
                        <strong>{result.title}</strong>
                        {result.description && <small>{result.description}</small>}
                      </span>
                      <span className="cnl-search-year">{result.year}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </JuriscopePageFrame>
  );
}
