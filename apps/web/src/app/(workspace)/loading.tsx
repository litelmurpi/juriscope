export default function WorkspaceLoading() {
  return (
    <div
      className="ws-root min-h-dvh"
      aria-busy="true"
      aria-label="Memuat halaman"
    >
      <div className="h-[68px] border-b border-[var(--ws-border)] bg-[var(--ws-surface)]" />
      <div className="mx-auto w-full max-w-[1160px] space-y-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="h-10 w-56 animate-pulse rounded-[8px] bg-black/10" />
        <div className="h-11 w-full max-w-[520px] animate-pulse rounded-[9px] bg-[var(--ws-surface)]" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-[220px] animate-pulse rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)]" />
          <div className="h-[220px] animate-pulse rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)]" />
        </div>
      </div>
    </div>
  );
}
