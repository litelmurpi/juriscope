import type { Metadata } from "next";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title: "Tentang Juriscope",
  description: "Mengapa Juriscope dibuat dan bagaimana kami membantu warga membaca perubahan pasal.",
};

export default function AboutPage() {
  return (
    <JuriscopePageFrame currentPage="/about">
      <section className={styles.hero} aria-labelledby="about-title">
        <p>Tentang Juriscope</p>
        <h1 id="about-title">Setiap perubahan pasal<br className={styles.desktopBreak} /> perlu bisa dipahami.</h1>
        <p>Juriscope membantu warga membaca rancangan peraturan, melihat apa yang berubah, dan memahami dampaknya.</p>
      </section>

      <figure className={styles.photograph}>
        <img src="/media/perpustakaan-jakarta.webp" alt="Interior Perpustakaan Jakarta di Taman Ismail Marzuki" fetchPriority="high" />
      </figure>

      <section className={styles.story} aria-labelledby="about-reason">
        <h2 id="about-reason">Kenapa Juriscope dibuat</h2>
        <div>
          <p>Satu kata bisa mengubah arti satu pasal. Saat “wajib” diganti menjadi “dapat”, sebuah kewajiban bisa berubah menjadi pilihan. Perubahan seperti ini mudah terlewat ketika dua versi peraturan dibaca di dokumen terpisah.</p>
          <p>Juriscope menyandingkan teks lama dan baru. Pembaca bisa menemukan pasal yang relevan, melihat bagian yang berubah, dan membaca ringkasan dampaknya.</p>
          <a href="/#demo">Lihat perbandingan <span aria-hidden="true">↗</span></a>
        </div>
      </section>

      <section className={styles.credits} id="kredit-foto" aria-labelledby="photo-credits">
        <h2 id="photo-credits">Kredit foto</h2>
        <ul>
          <li><a href="https://kompaspedia.kompas.id/wp-content/uploads/2024/10/20241011-IKN-KUM-2-scaled.jpg">Istana Garuda IKN</a> dari Kompaspedia.</li>
          <li><a href="https://commons.wikimedia.org/wiki/File:Constitutional_Court_of_Indonesia.jpg">Mahkamah Konstitusi</a> oleh Christophe95, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</li>
          <li><a href="https://commons.wikimedia.org/wiki/File:Interior_Perpustakaan_Jakarta_dan_Pusat_Dokumen_Sastra_HB_Jassin.jpg">Interior Perpustakaan Jakarta</a> oleh Hanhanne, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</li>
        </ul>
        <p>Ketiga foto dikompresi, dipotong sesuai bidang tampil, dan ditampilkan hitam-putih.</p>
      </section>
    </JuriscopePageFrame>
  );
}
