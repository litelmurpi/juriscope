import type { Metadata } from "next";
import { getSavedComparisonPageData } from "@/app/(workspace)/_data";
import { ComparisonDiffView } from "@/components/workspace/comparison-diff-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

// Keep this route outside the workspace loading boundary so notFound() can return HTTP 404.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Perbandingan tersimpan | Juriscope" };

export default async function SavedComparisonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, result: { comparison, analysis } } = await getSavedComparisonPageData(id);

  return (
    <WorkspaceShell activeNav="compare" headerLabel="Perbandingan tersimpan" user={user}>
      <ComparisonDiffView
        mode="saved"
        comparisonId={comparison.id}
        isLoggedIn={Boolean(user)}
        title={comparison.title}
        subtitle={`${comparison.oldLabel} / ${comparison.newLabel}`}
        oldLabel={comparison.oldLabel}
        newLabel={comparison.newLabel}
        analysis={analysis}
      />
    </WorkspaceShell>
  );
}
