export default function WorkspaceLoading() {
  return (
    <div
      className="ws-root min-h-dvh lg:grid lg:grid-cols-[225px_minmax(0,1fr)]"
      aria-busy="true"
      aria-label="Memuat ruang kerja"
    >
      <div className="hidden border-r border-[var(--ws-border)] bg-[var(--ws-sidebar)] p-6 lg:block">
        <div className="h-7 w-32 animate-pulse rounded-[6px] bg-black/10" />
        <div className="mt-8 space-y-2">
          <div className="h-10 w-full animate-pulse rounded-[8px] bg-white/80" />
          <div className="h-10 w-full animate-pulse rounded-[8px] bg-black/5" />
          <div className="h-10 w-full animate-pulse rounded-[8px] bg-black/5" />
        </div>
      </div>

      <div className="flex min-w-0 flex-col">
        <div className="h-[64px] border-b border-[var(--ws-border)] bg-[var(--ws-surface)] lg:h-[65px] lg:bg-transparent" />
        <div className="mx-auto w-full max-w-[1215px] space-y-6 px-4 py-6 lg:px-11 lg:py-10">
          <div className="h-11 w-64 animate-pulse rounded-[8px] bg-black/10" />
          <div className="h-11 w-full max-w-[502px] animate-pulse rounded-[9px] bg-[var(--ws-surface)]" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.94fr)_minmax(0,1fr)]">
            <div className="h-[250px] animate-pulse rounded-[12px] bg-[#2a2a2a]" />
            <div className="h-[220px] animate-pulse rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] lg:h-[250px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
