"use client";

import { Download } from "lucide-react";
import { useState } from "react";

type VersionContextProps = {
  diffStatus?: "modified" | "added" | "deleted";
  opponentFrbr?: string;
  beforeVersion?: string;
  afterVersion?: string;
};

type PdfProps = { className?: string } & VersionContextProps & (
  | { targets: readonly string[]; before?: string; comparisonId?: never }
  | { comparisonId: string; targets?: never; before?: never }
);
type FactCardProps = {
  articleRef: string;
  before?: string;
  className?: string;
} & VersionContextProps;

export function RdpuPdfButton({
  targets,
  before,
  comparisonId,
  diffStatus,
  opponentFrbr,
  beforeVersion,
  afterVersion,
  className,
}: PdfProps) {
  const query = new URLSearchParams();
  if (comparisonId !== undefined) query.set("comparisonId", comparisonId);
  for (const target of targets ?? []) query.append("target", target);
  if (before !== undefined) query.set("before", before);
  if (diffStatus !== undefined) query.set("diffStatus", diffStatus);
  if (opponentFrbr !== undefined) query.set("opponentFrbr", opponentFrbr);
  if (beforeVersion !== undefined) query.set("beforeVersion", beforeVersion);
  if (afterVersion !== undefined) query.set("afterVersion", afterVersion);

  return (
    <DownloadButton
      className={className}
      url={"/api/export/rdpu/pdf?" + query}
      filename="surat-masukan-juriscope.pdf"
      label="Unduh Surat Masukan (PDF)"
    />
  );
}

export function FactCardPngButton({
  articleRef,
  before,
  diffStatus,
  opponentFrbr,
  beforeVersion,
  afterVersion,
  className,
}: FactCardProps) {
  const query = new URLSearchParams({ ref: articleRef });
  if (before !== undefined) query.set("before", before);
  if (diffStatus !== undefined) query.set("diffStatus", diffStatus);
  if (opponentFrbr !== undefined) query.set("opponentFrbr", opponentFrbr);
  if (beforeVersion !== undefined) query.set("beforeVersion", beforeVersion);
  if (afterVersion !== undefined) query.set("afterVersion", afterVersion);

  return (
    <DownloadButton
      className={className}
      url={"/api/og/fact-card?" + query}
      filename="kartu-fakta-juriscope.png"
      label="Unduh Kartu Fakta (PNG)"
    />
  );
}

function DownloadButton({ url, filename, label, className }: {
  url: string; filename: string; label: string; className?: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(url, { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) {
        setError(response.status === 401 ? "Masuk untuk mengunduh perbandingan ini."
          : response.status === 404 ? "Sumber unduhan tidak ditemukan."
          : response.status === 400 ? "Periksa pasal atau versi yang dipilih."
          : "Unduhan gagal. Coba lagi.");
        return;
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setError("Unduhan gagal. Periksa koneksi lalu coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-[10px] border border-neutral-300 bg-white px-4 py-2 text-left text-sm font-medium text-neutral-900 transition-colors hover:bg-neutral-100 disabled:cursor-wait"
        onClick={download}
        disabled={pending}
        aria-busy={pending}
      >
        <Download aria-hidden="true" size={16} />
        {pending ? "Menyiapkan unduhan…" : label}
      </button>
      {error && <div role="alert" className="mt-2 text-sm text-neutral-700">{error}</div>}
    </div>
  );
}
