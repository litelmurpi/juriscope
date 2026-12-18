import { AsyncLocalStorage } from "node:async_hooks";
import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExtractionProgress } from "./extraction-status";
import { getOptionalWorkspaceUser } from "@/app/(workspace)/_data";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { getDb } from "@/db";
import { collectionItems } from "@/db/schema";
import { getOfficialDocument } from "@/lib/official-document";
import {
  peekMemoryCachedDocument,
  readCachedDiff,
  readCachedMetadata,
  readCachedPairing,
} from "@/lib/official-document/cache";
import type { OfficialDiffApiResponse } from "@/lib/official-document/diff-types";
import { buildInitialReaderDocument } from "@/lib/official-document/initial-document";
import { getRegulation, regulationPath } from "@/lib/pasal-id";
import { findPreviewBySlug } from "@/lib/regulation-preview-data";
import { orderPairChronologically } from "./official-diff-helpers";
import {
  OfficialPasalView,
  type InitialDiffHydration,
  type OfficialWorkMetadata,
  type StreamedOfficialMetadata,
} from "./official-pasal-view";
import { RegulationPreviewView } from "./preview-view";
import styles from "./pasal.module.css";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// React's development Flight stream traces awaited I/O, including raw document cache reads.
const loadOutsideRender = process.env.NODE_ENV === "development" ? AsyncLocalStorage.snapshot() : null;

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
              <span className={styles.docPageMeta}>· Menyiapkan naskah resmi</span>
            </div>
            <div className={styles.paperSheet}>
              <div className={styles.officialFailedBox}>
                <h2 className={styles.officialFailedTitle}>Naskah resmi sedang disiapkan</h2>
                <ExtractionProgress />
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

async function readCachedDiffForTarget(
  frbrPath: string,
  compareFrbr?: string | null,
): Promise<InitialDiffHydration | null> {
  const normCurrent = frbrPath.replace(/^\//, "").toLowerCase();
  const normCompare = compareFrbr ? compareFrbr.replace(/^\//, "").toLowerCase() : null;

  if (normCompare && normCompare !== normCurrent) {
    const [currentMeta, compareMeta] = await Promise.all([
      readCachedMetadata(normCurrent).catch(() => undefined),
      readCachedMetadata(normCompare).catch(() => undefined),
    ]);
    const ordered = orderPairChronologically(
      normCurrent,
      {
        title: currentMeta?.work.title ?? null,
        year: currentMeta?.work.year ?? null,
        number: currentMeta?.work.number ?? null,
      },
      normCompare,
      compareMeta
        ? {
            title: compareMeta.work.title,
            year: compareMeta.work.year ?? null,
          }
        : null,
    );
    const cached = await readCachedDiff(ordered.beforeFrbr, ordered.afterFrbr).catch(() => undefined);
    if (!cached || cached.chainStatus === "incomplete") return null;
    const requestKey = new URLSearchParams({
      before: ordered.beforeFrbr,
      after: ordered.afterFrbr,
    }).toString();
    return { requestKey, data: cached };
  }

  const pairing = await readCachedPairing(normCurrent).catch(() => undefined);
  if (!pairing || pairing.status !== "paired" || !pairing.beforeFrbr || !pairing.afterFrbr) {
    return null;
  }
  const cached = await readCachedDiff(pairing.beforeFrbr, pairing.afterFrbr).catch(() => undefined);
  if (!cached || cached.chainStatus === "incomplete") return null;

  const data: OfficialDiffApiResponse = {
    ...cached,
    mode: "auto",
    pairingReason: pairing.pairingReason,
    candidates: pairing.candidates.length > 0 ? pairing.candidates : cached.candidates,
    ...(pairing.chainFrbrs.length > 0 ? { chainFrbrs: pairing.chainFrbrs } : {}),
  };
  const requestKey = new URLSearchParams({ discover: normCurrent }).toString();
  return { requestKey, data };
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
  const userAndSavedPromise = getOptionalWorkspaceUser().then(async (user) => ({
    user,
    saved: await isRegulationSaved(user?.id, frbrPath),
  }));
  const diffHydrationPromise =
    initialMode === "perubahan"
      ? readCachedDiffForTarget(frbrPath, initialCompareFrbr)
      : Promise.resolve(null);

  const loadReader = () =>
    getOfficialDocument(frbrPath).then((result) =>
      result.state === "ready" ? buildInitialReaderDocument(result) : result,
    );
  const [docResult, { user, saved: initialSaved }, initialDiffData] = await Promise.all([
    loadOutsideRender ? loadOutsideRender(loadReader) : loadReader(),
    userAndSavedPromise,
    diffHydrationPromise,
  ]);

  let work: OfficialWorkMetadata | null = null;
  let sourceFallback: string | null = null;
  let metadataPromise: Promise<StreamedOfficialMetadata | null> | undefined;

  if (docResult.state !== "failed") {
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

  return (
    <OfficialPasalView
      frbrPath={frbrPath}
      work={work}
      sourceFallback={sourceFallback}
      metadataPromise={metadataPromise}
      documentResult={docResult}
      initialUserId={user?.id ?? null}
      initialSaved={initialSaved}
      initialMode={initialMode}
      initialTab={initialTab}
      initialDraft={initialDraft}
      initialCompareFrbr={initialCompareFrbr ?? null}
      initialDiffData={initialDiffData}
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
            initialTab={tab}
          />
        </JuriscopePageFrame>
      );
    }
  }

  // Jalur 2: Regulasi Resmi Pasal.id / FRBR
  const frbrPath = regulationPath(slug.join("/"));
  if (!frbrPath) notFound();

  const memDoc = peekMemoryCachedDocument(frbrPath.toLowerCase());
  if (memDoc && memDoc.state === "ready") {
    return (
      <JuriscopePageFrame currentPage="/jelajah">
        <OfficialPasalLoader
          frbrPath={frbrPath}
          initialMode={initialMode}
          initialTab={tab}
          initialDraft={draft}
          initialCompareFrbr={initialCompareFrbr}
        />
      </JuriscopePageFrame>
    );
  }

  return (
    <JuriscopePageFrame currentPage="/jelajah">
      <Suspense fallback={<OfficialPasalSkeleton frbrPath={frbrPath} work={null} />}>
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
