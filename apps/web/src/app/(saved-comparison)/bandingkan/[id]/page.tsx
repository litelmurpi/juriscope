import { FileDiff } from "lucide-react";
import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { getSavedComparisonPageData } from "@/app/(workspace)/_data";

// Keep this route outside the workspace loading boundary so notFound() can return HTTP 404.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Perbandingan tersimpan | Juriscope" };

export default async function SavedComparisonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, result: { comparison, analysis } } = await getSavedComparisonPageData(id);
  const { stats } = analysis;

  return (
    <WorkspaceShell activeNav="compare" headerLabel="Perbandingan tersimpan" user={user}>
      <article className="space-y-4 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5">
        <div className="flex items-start gap-3">
          <FileDiff className="mt-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="ws-serif break-words text-[32px] leading-tight">{comparison.title}</h1>
            <p className="break-words text-[14px] text-[var(--ws-ink-muted)]">
              {comparison.oldLabel} / {comparison.newLabel}
            </p>
          </div>
        </div>
        {analysis.noChanges ? (
          <p>Tidak ada perubahan</p>
        ) : (
          <dl className="grid grid-cols-2 gap-4 text-[14px] text-[var(--ws-ink-muted)] sm:grid-cols-4">
            <div><dt>Bagian berubah</dt><dd className="font-semibold">{stats.changedUnits}</dd></div>
            <div><dt>Bagian ditambahkan</dt><dd className="font-semibold">{stats.added}</dd></div>
            <div><dt>Bagian dihapus</dt><dd className="font-semibold">{stats.removed}</dd></div>
            <div><dt>Perlu Diwaspadai</dt><dd className="font-semibold">{stats.riskCount}</dd></div>
          </dl>
        )}
      </article>
    </WorkspaceShell>
  );
}
