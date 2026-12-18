import type { Metadata } from "next";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import {
  GLOSSARY_ENTRIES,
  REGULATION_HIERARCHY,
  getGlossaryCategoriesWithEntries,
} from "@/lib/glossary";
import { GlossaryBrowser } from "./glossary-browser";
import styles from "./istilah.module.css";

export const metadata: Metadata = {
  title: "Istilah & Singkatan",
  description:
    "Panduan ramah warga untuk memahami singkatan peraturan, hierarki hukum, kode nomor, struktur pasal, dan istilah di Juriscope.",
};

export default function IstilahPage() {
  const groups = getGlossaryCategoriesWithEntries();

  return (
    <JuriscopePageFrame currentPage="/istilah">
      <section className={styles.hero} aria-labelledby="istilah-title">
        <p className={styles.eyebrow}>Istilah &amp; Singkatan</p>
        <h1 id="istilah-title">
          Memahami bahasa
          <br className={styles.desktopBreak} /> peraturan Indonesia.
        </h1>
        <p className={styles.lead}>
          Penjelasan singkat singkatan UU, PP, Perpres, cara membaca nomor aturan,
          urutan kekuatan hukum, hingga penanda risiko yang dipakai di Juriscope.
        </p>
      </section>

      <GlossaryBrowser
        groups={groups}
        hierarchy={REGULATION_HIERARCHY}
        totalEntries={GLOSSARY_ENTRIES.length}
      />
    </JuriscopePageFrame>
  );
}
