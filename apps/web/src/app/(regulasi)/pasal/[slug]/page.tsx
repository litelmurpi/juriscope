import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getOptionalWorkspaceUser } from "@/app/(workspace)/_data";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { findPreviewBySlug, getAllPreviewSlugs } from "@/lib/regulation-preview-data";
import { RegulationPreviewView } from "./preview-view";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return getAllPreviewSlugs().map((slug) => ({ slug }));
}

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const match = findPreviewBySlug(slug);
  if (!match) {
    return { title: "Pratinjau Perubahan | Juriscope" };
  }
  return {
    title: `${match.doc.shortCode} — ${match.doc.title} | Juriscope`,
    description: match.doc.summary,
  };
}

export default async function ArticlePreviewPage({ params, searchParams }: Props) {
  const [{ slug }, { mode }] = await Promise.all([params, searchParams]);
  const match = findPreviewBySlug(slug);
  if (!match) notFound();

  const user = await getOptionalWorkspaceUser();
  const initialMode = mode === "baca" ? "baca" : "perubahan";

  return (
    <JuriscopePageFrame currentPage="/jelajah" isLoggedIn={Boolean(user)}>
      <RegulationPreviewView
        doc={match.doc}
        slug={slug}
        initialArticleId={match.initialArticleId}
        initialUserId={user?.id ?? null}
        initialMode={initialMode}
      />
    </JuriscopePageFrame>
  );
}
