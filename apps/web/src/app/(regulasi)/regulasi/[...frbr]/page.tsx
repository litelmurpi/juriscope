import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { getRegulation, regulationPath } from "@/lib/pasal-id";
import { readOfficialRegulation } from "@/lib/official-regulation";
import { RegulationBreadcrumb } from "../../regulation-breadcrumb";
import { RegulationPdf } from "../../regulation-pdf";
import styles from "../../discovery.module.css";

export const metadata: Metadata = { title: "Detail regulasi | Juriscope" };

const statusLabels = new Map([
  ["berlaku", "Berlaku"],
  ["diubah", "Diubah"],
  ["dicabut", "Dicabut"],
]);

const readerMessages = {
  "too-large": "Naskah ini terlalu besar untuk ditampilkan sebagai teks.",
  unreadable: "Teks pasal tidak dapat dibaca dari PDF ini.",
  unavailable: "Naskah resmi belum tersedia untuk ditampilkan di sini.",
  offline: "Naskah resmi gagal dimuat. Coba muat ulang halaman.",
};

async function OfficialText({ source, path }: { source: string | null; path: string }) {
  const result = await readOfficialRegulation(source, path);
  const sourcePage = source && !/\.pdf$/i.test(new URL(source).pathname) ? source : null;
  const previewUrl = result.state === "too-large" || result.state === "unreadable" ? result.pdfUrl : null;

  return (
    <section aria-labelledby="regulation-text">
      <div className={styles.readerHeading}>
        <h2 id="regulation-text">Isi peraturan</h2>
        {sourcePage && <a className={styles.sourcePageLink} href={sourcePage} target="_blank" rel="noopener noreferrer"
          aria-label="Naskah resmi (buka di tab baru)">
          Naskah resmi <ExternalLink size={14} aria-hidden="true" />
        </a>}
      </div>
      {result.state === "ready" || result.state === "text" ? (
        <>
          <p className={styles.readerNote}>
            Hasil ekstraksi naskah resmi{result.partial ? ", ditampilkan sebagian" : ""}.
          </p>
          {result.state === "ready" ? (
            <div className={styles.reader}>
              <nav className={styles.contents} aria-label="Daftar pasal">
                <h3>Daftar pasal</h3>
                <ul>
                  {result.articles.map(({ number }) => (
                    <li key={number}><a href={"#pasal-" + number.toLowerCase()}>Pasal {number}</a></li>
                  ))}
                </ul>
              </nav>
              <div className={styles.articleList}>
                {result.articles.map(({ number, text, page }) => (
                  <section className={styles.passage} id={"pasal-" + number.toLowerCase()} key={number}>
                    <h3>Pasal {number}</h3>
                    <p className={styles.passageText}>{text}</p>
                    <span className={styles.sourceLink}>Halaman {page} pada naskah resmi</span>
                  </section>
                ))}
              </div>
            </div>
          ) : (
            <div className={styles.passage}>
              <h3>Teks yang terbaca</h3>
              <p className={styles.passageText}>{result.text}</p>
            </div>
          )}
        </>
      ) : (
        <>
          <p>{readerMessages[result.state]}</p>
          {previewUrl && <RegulationPdf key={previewUrl} url={previewUrl} />}
        </>
      )}
    </section>
  );
}

export default async function RegulationPage({ params }: {
  params: Promise<{ frbr: string[] }>;
}) {
  const { frbr } = await params;
  const path = regulationPath(frbr.join("/"));
  if (!path) notFound();

  const result = await getRegulation(path);
  if (result.state === "not-found") notFound();

  return (
    <JuriscopePageFrame>
      <article className={styles.page}>
        {result.state === "offline" ? (
          <>
            <RegulationBreadcrumb category="Regulasi" title="Detail regulasi" />
            <h1>Detail regulasi belum tersedia</h1>
            <p>Coba muat ulang halaman ini sebentar lagi.</p>
          </>
        ) : (
          <>
            <RegulationBreadcrumb category={result.work.type_name ?? result.work.type}
              title={result.work.number && result.work.year
                ? result.work.type + " Nomor " + result.work.number + " Tahun " + result.work.year
                : result.work.title} />
            <h1>{result.work.title}</h1>
            <dl className={styles.details}>
              <div><dt>Jenis</dt><dd>{result.work.type_name ?? result.work.type}</dd></div>
              {result.work.number && <div><dt>Nomor</dt><dd>{result.work.number}</dd></div>}
              {result.work.year && <div><dt>Tahun</dt><dd>{result.work.year}</dd></div>}
              {result.work.issuing_body && <div><dt>Penerbit</dt><dd>{result.work.issuing_body.name}</dd></div>}
              <div><dt>Status</dt><dd>{result.work.status_uncertain ? "Belum dapat dipastikan" : statusLabels.get(result.work.status ?? "") ?? "Belum tersedia"}</dd></div>
            </dl>
            <Suspense fallback={<p role="status">Memuat isi peraturan…</p>}>
              <OfficialText source={result.sourceUrl} path={path} />
            </Suspense>
          </>
        )}
      </article>
    </JuriscopePageFrame>
  );
}
