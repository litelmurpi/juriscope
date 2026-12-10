import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getOptionalWorkspaceUser } from "@/app/(workspace)/_data";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { OfficialReaderWorkspace } from "@/components/regulasi/official-reader";
import { getDb } from "@/db";
import { collectionItems } from "@/db/schema";
import { getOfficialDocument } from "@/lib/official-document";
import type { OfficialDocument, OfficialDocumentResult, OfficialNode } from "@/lib/official-document/types";
import { getRegulation, regulationPath } from "@/lib/pasal-id";
import { RegulationBreadcrumb } from "../../regulation-breadcrumb";
import styles from "../../discovery.module.css";

export const metadata: Metadata = { title: "Detail regulasi | Juriscope" };
export const maxDuration = 120;

const statusLabels = new Map([
  ["berlaku", "Berlaku"],
  ["diubah", "Diubah"],
  ["dicabut", "Dicabut"],
]);

type FailedReason = Extract<OfficialDocumentResult, { state: "failed" }>["reason"];

const FAILED_REASON_COPY: Record<FailedReason, { heading: string; message: string }> = {
  "scanned-needs-ocr": {
    heading: "Naskah pindaian sedang disiapkan",
    message: "Naskah resmi berupa hasil pindaian; teks sedang disiapkan.",
  },
  "needs-ingestion": {
    heading: "Naskah sangat panjang sedang disiapkan",
    message:
      "Naskah ini sangat besar sehingga perlu diproses terlebih dahulu agar tampil lengkap tanpa terpotong. Sementara itu, buka naskah resmi lewat tautan sumber.",
  },
  "no-source": {
    heading: "Naskah resmi belum tersedia",
    message: "Tautan berkas naskah resmi untuk peraturan ini belum tersedia di sumber rujukan.",
  },
  "source-unreachable": {
    heading: "Sumber naskah sedang tidak dapat dijangkau",
    message: "Peladen naskah resmi sedang tidak merespons. Coba muat ulang halaman atau buka tautan sumber.",
  },
  "not-pdf": {
    heading: "Format berkas sumber bukan PDF",
    message: "Tautan sumber tidak menyediakan berkas PDF peraturan yang dapat diekstrak menjadi teks.",
  },
  timeout: {
    heading: "Waktu muat naskah habis",
    message: "Pengunduhan atau pemrosesan naskah resmi melebihi batas waktu. Silakan muat ulang halaman.",
  },
  "rate-limited": {
    heading: "Permintaan ke sumber sedang dibatasi",
    message: "Sumber naskah resmi membatasi akses sementara. Coba muat ulang beberapa saat lagi.",
  },
  "parse-error": {
    heading: "Struktur naskah belum dapat diproses",
    message: "Teks pada naskah resmi belum dapat dipetakan secara otomatis ke struktur pasal.",
  },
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

const INITIAL_READER_BYTE_BUDGET = 300_000;

function toStubRootNode(node: OfficialNode): OfficialNode {
  return {
    id: node.id,
    kind: node.kind,
    label: node.label,
    ...(node.labelSource ? { labelSource: node.labelSource } : {}),
    heading: node.heading,
    lines: [],
    pageStart: node.pageStart,
    pageEnd: node.pageEnd,
    children: [],
  };
}

function buildInitialReaderDocument(
  document: OfficialDocument,
  byteBudget = INITIAL_READER_BYTE_BUDGET,
): OfficialDocument {
  let usedBytes = 0;
  let budgetExceeded = false;
  let keptAny = false;

  const nodes = document.nodes.map((node) => {
    if (budgetExceeded) {
      return toStubRootNode(node);
    }
    const nodeBytes = Buffer.byteLength(JSON.stringify(node), "utf8");
    if (keptAny && usedBytes + nodeBytes > byteBudget) {
      budgetExceeded = true;
      // Split oversized container attachments (e.g. UU Cipta Kerja Lampiran I) into per-chapter stubs
      if (node.kind === "attachment" && node.children.length > 0 && node.lines.length <= 50) {
        const headerBytes = Buffer.byteLength(JSON.stringify({ ...node, children: [] }), "utf8");
        usedBytes += headerBytes;
        let childExceeded = false;
        const chunkedChildren = node.children.map((child) => {
          if (childExceeded) return toStubRootNode(child);
          const childBytes = Buffer.byteLength(JSON.stringify(child), "utf8");
          if (usedBytes + childBytes > byteBudget) {
            childExceeded = true;
            return toStubRootNode(child);
          }
          usedBytes += childBytes;
          return child;
        });
        return { ...node, children: chunkedChildren };
      }
      return toStubRootNode(node);
    }
    usedBytes += nodeBytes;
    keptAny = true;
    return node;
  });

  return budgetExceeded ? { ...document, nodes } : document;
}

async function OfficialText({
  sourceFallback,
  path,
  title,
  subtitle,
}: {
  sourceFallback: string | null;
  path: string;
  title: string;
  subtitle?: string;
}) {
  const [result, user] = await Promise.all([
    getOfficialDocument(path),
    getOptionalWorkspaceUser(),
  ]);
  const initialSaved = result.state === "ready" ? await isRegulationSaved(user?.id, path) : false;

  if (result.state === "failed") {
    const copy = FAILED_REASON_COPY[result.reason];
    const officialLink = result.sourceUrl ?? sourceFallback;
    return (
      <section aria-labelledby="regulation-text">
        <div className={styles.readerHeading}>
          <h2 id="regulation-text">Isi peraturan</h2>
        </div>
        <div className={styles.failedCard} role="status">
          <h3 className={styles.failedTitle}>{copy.heading}</h3>
          <p className={styles.failedMessage}>{copy.message}</p>
          {officialLink ? (
            <div className={styles.failedActions}>
              <a
                href={officialLink}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.failedActionLink}
                aria-label="Buka naskah resmi (buka di tab baru)"
              >
                <span>Buka naskah resmi</span>
                <ExternalLink size={15} aria-hidden="true" />
              </a>
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  const sourcePage = result.document.sources[0]?.url ?? sourceFallback;
  const initialDocument = buildInitialReaderDocument(result.document);

  return (
    <section aria-labelledby="regulation-text">
      <div className={styles.readerHeading}>
        <h2 id="regulation-text">Isi peraturan</h2>
      </div>
      <OfficialReaderWorkspace
        document={initialDocument}
        outline={result.outline}
        regulationPath={path}
        regulationTitle={title}
        regulationSubtitle={subtitle}
        sourcePage={sourcePage}
        isLoggedIn={Boolean(user)}
        initialSaved={initialSaved}
      />
    </section>
  );
}

export default async function RegulationPage({
  params,
}: {
  params: Promise<{ frbr: string[] }>;
}) {
  const { frbr } = await params;
  const path = regulationPath(frbr.join("/"));
  if (!path) notFound();

  // Warm/deduplicate extraction in the server pending map without passing the 4+ MB promise as an RSC prop
  void getOfficialDocument(path);
  const regResult = await getRegulation(path);

  if (regResult.state === "not-found") {
    notFound();
  }

  const work = regResult.state === "ready" ? regResult.work : null;
  const pageTitle = work?.title ?? "Detail regulasi";
  const category = work ? work.type_name ?? work.type : "Regulasi";
  const shortTitle =
    work?.number && work?.year
      ? `${work.type} Nomor ${work.number} Tahun ${work.year}`
      : pageTitle;
  const sourceFallback = regResult.state === "ready" ? regResult.sourceUrl : null;

  return (
    <JuriscopePageFrame>
      <article className={styles.page} data-regulation-detail="true">
        <RegulationBreadcrumb category={category} title={shortTitle} />
        <h1>{pageTitle}</h1>

        {work ? (
          <dl className={styles.details}>
            <div>
              <dt>Jenis</dt>
              <dd>{work.type_name ?? work.type}</dd>
            </div>
            {work.number ? (
              <div>
                <dt>Nomor</dt>
                <dd>{work.number}</dd>
              </div>
            ) : null}
            {work.year ? (
              <div>
                <dt>Tahun</dt>
                <dd>{work.year}</dd>
              </div>
            ) : null}
            {work.issuing_body ? (
              <div>
                <dt>Penerbit</dt>
                <dd>{work.issuing_body.name}</dd>
              </div>
            ) : null}
            <div>
              <dt>Status</dt>
              <dd>
                {work.status_uncertain
                  ? "Belum dapat dipastikan"
                  : statusLabels.get(work.status ?? "") ?? "Belum tersedia"}
              </dd>
            </div>
          </dl>
        ) : (
          <p className={styles.readerNote}>
            Metadata katalog sedang tidak tersedia; mencoba memuat naskah resmi secara langsung.
          </p>
        )}

        <Suspense fallback={<p role="status">Memuat isi peraturan…</p>}>
          <OfficialText
            sourceFallback={sourceFallback}
            path={path}
            title={pageTitle}
            subtitle={shortTitle}
          />
        </Suspense>
      </article>
    </JuriscopePageFrame>
  );
}
