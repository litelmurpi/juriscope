import Link from "next/link";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import styles from "./pasal.module.css";

export default function PasalLoading() {
  return (
    <JuriscopePageFrame currentPage="/jelajah">
      <div className={styles.shell} aria-busy="true" aria-label="Memuat naskah peraturan">
        <div className={styles.container}>
          <nav aria-label="Jejak navigasi" className={styles.breadcrumb}>
            <ol>
              <li>
                <Link href="/jelajah">Jelajah</Link>
              </li>
              <li>
                <span>Regulasi</span>
              </li>
              <li aria-current="page">Memuat…</li>
            </ol>
          </nav>

          <header className={styles.header}>
            <p className={styles.kicker}>PERATURAN RESMI</p>
            <h1 className={styles.title}>Memuat naskah peraturan resmi…</h1>
          </header>

          <div className={styles.workspaceGrid}>
            <div className={styles.skeletonCard}>
              <div className={styles.skeletonBar} style={{ width: "60%" }} />
              <div className={styles.skeletonBar} style={{ width: "90%" }} />
              <div className={styles.skeletonBar} style={{ width: "75%" }} />
            </div>
            <div className={styles.docFrame}>
              <div className={styles.docToolbar}>
                <span className={styles.docFileName}>Menyiapkan lembar kerja…</span>
                <span className={styles.docPageMeta} role="status">
                  · Memuat naskah &amp; analisis
                </span>
              </div>
              <div className={styles.paperSheet}>
                <div className={styles.officialFailedBox}>
                  <div className={styles.skeletonBar} style={{ width: "45%" }} />
                  <div className={styles.skeletonBar} style={{ width: "92%" }} />
                  <div className={styles.skeletonBar} style={{ width: "86%" }} />
                  <div className={styles.skeletonBar} style={{ width: "78%" }} />
                </div>
              </div>
            </div>
            <div className={styles.skeletonCard}>
              <div className={styles.skeletonBar} style={{ width: "55%" }} />
              <div className={styles.skeletonBar} style={{ width: "88%" }} />
              <div className={styles.skeletonBar} style={{ width: "70%" }} />
            </div>
          </div>
        </div>
      </div>
    </JuriscopePageFrame>
  );
}
