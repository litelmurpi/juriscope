import type { Metadata } from "next";
import { getSavedComparisonPageData } from "@/app/(workspace)/_data";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { ComparisonDiffView } from "@/components/workspace/comparison-diff-view";

// Keep this route outside the workspace loading boundary so notFound() can return HTTP 404.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Perbandingan tersimpan | Juriscope" };

export default async function SavedComparisonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, result: { comparison, analysis } } = await getSavedComparisonPageData(id);

  return (
    <JuriscopePageFrame currentPage="/bandingkan" isLoggedIn>
      <div className="ws-embedded mx-auto min-h-[calc(100dvh-68px)] w-full max-w-[1160px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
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
      </div>
    </JuriscopePageFrame>
  );
}
