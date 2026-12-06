import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getOptionalWorkspaceUser } from "@/app/(workspace)/_data";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { OfficialArticleWorkspace } from "@/components/regulasi/official-article-workspace";
import { getDb } from "@/db";
import { collectionItems } from "@/db/schema";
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

async function isRegulationSaved(userId: string | undefined, path: string): Promise<boolean> {
  if (!userId) return false;
  const db = getDb();
  if (!db) return false;
  const normalizedFrbr = "/" + path.replace(/^\//, "").toLowerCase();
  const rows = await db
    .select({ id: collectionItems.id })
    .from(collectionItems)
    .where(
      and(
        eq(collectionItems.ownerId, userId),
        eq(collectionItems.kind, "regulation"),
        eq(collectionItems.frbr, normalizedFrbr),
      ),
    )
    .limit(1)
    .catch(() => []);
  return rows.length > 0;
}

async function OfficialText({
  source,
  path,
  title,
  subtitle,
}: {
  source: string | null;
  path: string;
  title: string;
  subtitle?: string;
}) {
  const [result, user] = await Promise.all([
    readOfficialRegulation(source, path),
    getOptionalWorkspaceUser(),
  ]);
  const initialSaved = result.state === "ready" ? await isRegulationSaved(user?.id, path) : false;
  const sourcePage = source && !/\.pdf$/i.test(new URL(source).pathname) ? source : null;
  const previewUrl = result.state === "too-large" || result.state === "unreadable" ? result.pdfUrl : null;

  return (
    <section aria-labelledby="regulation-text">
      <div className={styles.readerHeading}>
        <h2 id="regulation-text">Isi peraturan</h2>
        {result.state !== "ready" && sourcePage && (
          <a className={styles.sourcePageLink} href={sourcePage} target="_blank" rel="noopener noreferrer"
            aria-label="Naskah resmi (buka di tab baru)">
            Naskah resmi <ExternalLink size={14} aria-hidden="true" />
          </a>
        )}
      </div>
      {result.state === "ready" ? (
        <OfficialArticleWorkspace
          regulationPath={path}
          regulationTitle={title}
          regulationSubtitle={subtitle}
          sourcePage={sourcePage}
          partial={result.partial}
          articles={result.articles}
          isLoggedIn={Boolean(user)}
          initialSaved={initialSaved}
        />
      ) : result.state === "text" ? (
        <>
          <p className={styles.readerNote}>
            Hasil ekstraksi naskah resmi{result.partial ? ", ditampilkan sebagian" : ""}.
          </p>
          <div className={styles.passage}>
            <h3>Teks yang terbaca</h3>
            <p className={styles.passageText}>{result.text}</p>
          </div>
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
              <OfficialText
                source={result.sourceUrl}
                path={path}
                title={result.work.title}
                subtitle={result.work.number && result.work.year
                  ? `${result.work.type} Nomor ${result.work.number} Tahun ${result.work.year}`
                  : result.work.type_name ?? result.work.type}
              />
            </Suspense>
          </>
        )}
      </article>
    </JuriscopePageFrame>
  );
}
