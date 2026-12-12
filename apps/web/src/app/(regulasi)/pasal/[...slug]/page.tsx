import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getOptionalWorkspaceUser } from "@/app/(workspace)/_data";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { getDb } from "@/db";
import { collectionItems } from "@/db/schema";
import { getOfficialDocument } from "@/lib/official-document";
import { readCachedDocument } from "@/lib/official-document/cache";
import { buildInitialReaderDocument } from "@/lib/official-document/initial-document";
import { getRegulation, regulationPath } from "@/lib/pasal-id";
import { findPreviewBySlug } from "@/lib/regulation-preview-data";
import {
  OfficialPasalView,
  type OfficialWorkMetadata,
  type StreamedOfficialMetadata,
} from "./official-pasal-view";
import { RegulationPreviewView } from "./preview-view";
import styles from "./pasal.module.css";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Props = {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<{
    mode?: string;
    tab?: string;
    draft?: string;
    pembanding?: string;
  }>;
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

function OfficialPasalSkeleton({
  frbrPath,
  work,
}: {
  frbrPath: string;
  work: OfficialWorkMetadata | null;
}) {
  const parts = frbrPath.split("/");
  const kindLabel = work?.type_name ?? work?.type ?? (parts[3] ?? "Regulasi").toUpperCase();
  const shortCode =
    work?.number && work?.year
      ? `${work.type.toUpperCase()} No. ${work.number}/${work.year}`
      : frbrPath.toUpperCase();

  return (
    <div className={styles.shell} aria-busy="true" aria-label="Memuat naskah peraturan">
      <div className={styles.container}>
        <nav aria-label="Jejak navigasi" className={styles.breadcrumb}>
          <ol>
            <li>
              <Link href="/jelajah">Jelajah</Link>
            </li>
            <li>
              <span>{kindLabel}</span>
            </li>
            <li aria-current="page">{shortCode}</li>
          </ol>
        </nav>

        <header className={styles.header}>
          <p className={styles.kicker}>{kindLabel.toUpperCase()}</p>
          <h1 className={styles.title}>{work?.title ?? "Memuat naskah peraturan resmi…"}</h1>
        </header>

        <div className={styles.workspaceGrid}>
          <div className={styles.skeletonCard}>
            <div className={styles.skeletonBar} style={{ width: "60%" }} />
            <div className={styles.skeletonBar} style={{ width: "90%" }} />
            <div className={styles.skeletonBar} style={{ width: "75%" }} />
          </div>
          <div className={styles.docFrame}>
            <div className={styles.docToolbar}>
              <span className={styles.docFileName}>{shortCode}</span>
              <span className={styles.docPageMeta} role="status">
                · Mengekstrak naskah resmi PDF…
              </span>
            </div>
            <div className={styles.paperSheet}>
              <div className={styles.officialFailedBox}>
                <div className={styles.skeletonBar} style={{ width: "45%" }} />
                <div className={styles.skeletonBar} style={{ width: "92%" }} />
                <div className={styles.skeletonBar} style={{ width: "86%" }} />
                <div className={styles.skeletonBar} style={{ width: "78%" }} />
              </div>
            </div>
          </div>
          <div className={styles.skeletonCard}>
            <div className={styles.skeletonBar} style={{ width: "55%" }} />
            <div className={styles.skeletonBar} style={{ width: "88%" }} />
            <div className={styles.skeletonBar} style={{ width: "70%" }} />
          </div>
        </div>
      </div>
    </div>
  );
}

async function OfficialPasalLoader({
  frbrPath,
  initialMode,
  initialTab,
  initialDraft,
  initialCompareFrbr,
}: {
  frbrPath: string;
  initialMode: "baca" | "perubahan";
  initialTab?: string;
  initialDraft?: string;
  initialCompareFrbr?: string | null;
}) {
  const regPromise = getRegulation(frbrPath).catch(
    () => ({ state: "offline" as const, reason: "source-unreachable" as const }),
  );
  const [docResult, user] = await Promise.all([
    getOfficialDocument(frbrPath),
    getOptionalWorkspaceUser(),
  ]);

  let work: OfficialWorkMetadata | null = null;
  let sourceFallback: string | null = null;
  let metadataPromise: Promise<StreamedOfficialMetadata | null> | undefined;

  if (docResult.state === "ready") {
    metadataPromise = regPromise.then((r) =>
      r.state === "ready" ? { work: r.work, sourceFallback: r.sourceUrl } : null,
    );
  } else {
    const regResult = await regPromise;
    if (regResult.state === "not-found") {
      notFound();
    }
    if (regResult.state === "ready") {
      work = regResult.work;
      sourceFallback = regResult.sourceUrl;
    }
  }

  const initialSaved = await isRegulationSaved(user?.id, frbrPath);

  const preparedResult =
    docResult.state === "ready"
      ? {
          state: "ready" as const,
          document: buildInitialReaderDocument(docResult.document),
          outline: docResult.outline,
        }
      : docResult;

  return (
    <OfficialPasalView
      frbrPath={frbrPath}
      work={work}
      sourceFallback={sourceFallback}
      metadataPromise={metadataPromise}
      documentResult={preparedResult}
      initialUserId={user?.id ?? null}
      initialSaved={initialSaved}
      initialMode={initialMode}
      initialTab={initialTab}
      initialDraft={initialDraft}
      initialCompareFrbr={initialCompareFrbr ?? null}
    />
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;

  if (slug.length === 1) {
    const match = findPreviewBySlug(slug[0]);
    if (match) {
      return {
        title: `${match.doc.shortCode} — ${match.doc.title} | Juriscope`,
        description: match.doc.summary,
      };
    }
  }

  const frbrPath = regulationPath(slug.join("/"));
  if (!frbrPath) {
    return { title: "Pratinjau Perubahan | Juriscope" };
  }

  const regResult = await getRegulation(frbrPath);
  if (regResult.state === "ready") {
    const { work } = regResult;
    const shortCode =
      work.number && work.year
        ? `${work.type.toUpperCase()} No. ${work.number}/${work.year}`
        : work.type.toUpperCase();
    return {
      title: `${shortCode} — ${work.title} | Juriscope`,
      description: work.type_name ?? work.title,
    };
  }

  return { title: "Detail Regulasi | Juriscope" };
}

export default async function UnifiedPasalPage({ params, searchParams }: Props) {
  const [{ slug }, { mode, tab, draft, pembanding }] = await Promise.all([params, searchParams]);
  const initialMode = mode === "baca" ? "baca" : "perubahan";
  const pembandingParam = Array.isArray(pembanding) ? pembanding[0] : pembanding;
  const initialCompareFrbr = pembandingParam ? regulationPath(pembandingParam)?.toLowerCase() ?? null : null;

  // Jalur 1: Katalog Lokal 1-segmen
  if (slug.length === 1) {
    const match = findPreviewBySlug(slug[0]);
    if (match) {
      const user = await getOptionalWorkspaceUser();
      return (
        <JuriscopePageFrame currentPage="/jelajah" isLoggedIn={Boolean(user)}>
          <RegulationPreviewView
            doc={match.doc}
            slug={slug[0]}
            initialArticleId={match.initialArticleId}
            initialUserId={user?.id ?? null}
            initialMode={initialMode}
          />
        </JuriscopePageFrame>
      );
    }
  }

  // Jalur 2: Regulasi Resmi Pasal.id / FRBR
  const frbrPath = regulationPath(slug.join("/"));
  if (!frbrPath) notFound();

  const cachedDoc = await readCachedDocument(frbrPath.toLowerCase());
  let skeletonWork: OfficialWorkMetadata | null = null;
  if (!cachedDoc || cachedDoc.state !== "ready") {
    const regResult = await getRegulation(frbrPath);
    if (regResult.state === "not-found") notFound();
    if (regResult.state === "ready") {
      skeletonWork = regResult.work;
    }
  }

  void getOfficialDocument(frbrPath);

  return (
    <JuriscopePageFrame currentPage="/jelajah">
      <Suspense fallback={<OfficialPasalSkeleton frbrPath={frbrPath} work={skeletonWork} />}>
        <OfficialPasalLoader
          frbrPath={frbrPath}
          initialMode={initialMode}
          initialTab={tab}
          initialDraft={draft}
          initialCompareFrbr={initialCompareFrbr}
        />
      </Suspense>
    </JuriscopePageFrame>
  );
}
