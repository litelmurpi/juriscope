import Link from "next/link";
import { FileDiff, Globe, MessageSquare } from "lucide-react";

export function ComparePlaceholderShell() {
  return (
    <div className="space-y-6">
      <h1 className="ws-serif text-[34px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] lg:text-[45px] lg:leading-[1.15]">
        Bandingkan versi
      </h1>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5">
          <div className="flex items-center gap-2.5 text-[16px] font-bold text-[var(--ws-ink)]">
            <FileDiff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h2>Versi lama &amp; versi baru</h2>
          </div>
          <p className="mt-2 text-[14px] leading-[1.5] text-[var(--ws-ink-muted)]">
            Alur unggah PDF (maksimal 4 MB) dan Tempel teks disambungkan pada modul perbandingan.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/pasal/umkm-4"
              className="ws-interactive inline-flex min-h-[42px] items-center rounded-full bg-[var(--ws-ink)] px-4 text-[13px] font-semibold text-white hover:bg-[#2a2a2a]"
            >
              Lihat Perubahan contoh Pasal 4
            </Link>
            <Link
              href="/cari"
              className="ws-interactive inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Jelajahi regulasi</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

export function AssistantPlaceholderShell() {
  return (
    <div className="space-y-6">
      <h1 className="ws-serif text-[34px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)] lg:text-[45px] lg:leading-[1.15]">
        Asisten hukum
      </h1>

      <section className="max-w-[782px] rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5">
        <div className="flex items-center gap-2.5 text-[16px] font-bold text-[var(--ws-ink)]">
          <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
          <h2>Sesi tanya jawab pasal</h2>
        </div>
        <p className="mt-2 text-[14px] leading-[1.5] text-[var(--ws-ink-muted)]">
          Belum ada percakapan aktif. Pilih regulasi atau mulai perbandingan untuk membuka sesi tanya jawab berbasis teks pasal.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/cari"
            className="ws-interactive inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-4 text-[13px] font-semibold text-white hover:bg-[#2a2a2a]"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Jelajahi regulasi</span>
          </Link>
          <Link
            href="/ruang-kerja"
            className="ws-interactive inline-flex min-h-[42px] items-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
          >
            Kembali ke Ruang kerja saya
          </Link>
        </div>
      </section>
    </div>
  );
}
