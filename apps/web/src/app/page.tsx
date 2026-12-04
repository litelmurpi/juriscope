export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-6 text-center">
      <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-[var(--cnl-soft)] px-3 py-1 text-xs font-medium tracking-wider uppercase">
        <span className="h-2 w-2 rounded-full bg-[var(--cnl-accent)]" />
        Juriscope · Ember Edition
      </span>
      <h1
        className="text-5xl tracking-tight sm:text-6xl"
        style={{ fontFamily: "var(--font-serif)" }}
      >
        Hukum yang terbaca, bukan sekadar diunggah.
      </h1>
      <p className="mt-4 max-w-xl text-[var(--cnl-mute)]">
        Monorepo Juriscope siap dikembangkan.
      </p>
    </main>
  );
}
