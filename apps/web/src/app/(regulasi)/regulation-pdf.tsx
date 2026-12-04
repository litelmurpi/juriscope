"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText } from "lucide-react";
import type { getResolvedPDFJS } from "unpdf";
import styles from "./discovery.module.css";

type PdfModule = Awaited<ReturnType<typeof getResolvedPDFJS>>;
type PdfLoadingTask = ReturnType<PdfModule["getDocument"]>;

export function RegulationPdf({ url }: { url: string }) {
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [renderedPage, setRenderedPage] = useState(0);
  const [failed, setFailed] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const taskRef = useRef<PdfLoadingTask | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { getResolvedPDFJS } = await import("unpdf");
      const { getDocument } = await getResolvedPDFJS();
      if (cancelled) return;
      const task = getDocument({ url, isEvalSupported: false, disableAutoFetch: true });
      taskRef.current = task;
      const pdf = await task.promise;
      if (!cancelled) setTotal(pdf.numPages);
    }
    load().catch(() => { if (!cancelled) setFailed(true); });

    return () => {
      cancelled = true;
      const task = taskRef.current;
      taskRef.current = null;
      void task?.destroy().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const task = taskRef.current;
    if (!total || !task || !canvas) return;
    let cancelled = false;
    let render: { cancel: () => void; promise: Promise<void> } | undefined;
    viewportRef.current?.scrollTo({ top: 0, left: 0 });
    async function draw(loadingTask: PdfLoadingTask, target: HTMLCanvasElement) {
      const pdf = await loadingTask.promise;
      const documentPage = await pdf.getPage(page);
      if (cancelled) return;
      const original = documentPage.getViewport({ scale: 1 });
      const viewport = documentPage.getViewport({ scale: Math.min(2, 1400 / Math.max(original.width, original.height)) });
      const context = target.getContext("2d");
      if (!context) throw Error("Canvas unavailable");
      target.width = Math.ceil(viewport.width);
      target.height = Math.ceil(viewport.height);
      render = documentPage.render({ canvasContext: context, viewport });
      await render.promise;
      documentPage.cleanup();
      if (!cancelled) setRenderedPage(page);
    }
    draw(task, canvas).catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      render?.cancel();
    };
  }, [page, total]);

  return (
    <div className={styles.documentPreview}>
      <div className={styles.pdfToolbar}>
        <span className={styles.pdfLabel}><FileText size={17} aria-hidden="true" /> Pratinjau PDF</span>
        <a className={styles.pdfDownload} href={url} target="_blank" rel="noreferrer">
          <Download size={17} aria-hidden="true" /> Unduh PDF
        </a>
      </div>
      <div className={total && !failed ? styles.pdfLayoutWithPages : undefined}>
        {!!total && !failed && (
          <nav className={styles.pdfPages} aria-label="Daftar halaman PDF">
            <p>Halaman</p>
            <ol>
              {Array.from({ length: total }, (_, index) => {
                const number = index + 1;
                return (
                  <li key={number}>
                    <button type="button" aria-label={"Halaman " + number}
                      aria-current={number === page ? "page" : undefined}
                      onClick={() => setPage(number)}>{number}</button>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}
        <div ref={viewportRef} className={styles.pdfViewport} aria-busy={!failed && renderedPage !== page}>
          {!failed && renderedPage !== page && <p role="status">Memuat halaman PDF…</p>}
          {failed && <p role="status">Pratinjau gagal dimuat. Gunakan Unduh PDF untuk membaca naskah.</p>}
          <canvas ref={canvasRef} hidden={failed || renderedPage !== page} role="img"
            aria-label={`Halaman ${page} dari ${total} naskah resmi`} />
        </div>
      </div>
    </div>
  );
}
