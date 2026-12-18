# Pembagian Kerja per Branch — Juriscope

Dokumen ini mengatur batas tanggung jawab tiap *feature branch* agar tiga orang bisa bekerja paralel tanpa saling menimpa file.

## Alur Kerja Git

```text
feat/legal-engine-backend ──┐
feat/frontend-ui          ──┼──▶ PR ke `dev` (uji integrasi) ──▶ PR ke `main` (final, protected)
feat/data-qa              ──┘
```

- **Branch pribadi kolaborator** (`litelmurpi`, `aliv-si`, `tacybanana`) boleh dipakai untuk eksperimen lokal sebelum masuk ke *feature branch* masing-masing.
- **Aturan `main`:** Terkunci (*branch protection*). Semua perubahan wajib lewat `dev` terlebih dahulu.
- **Aturan `legal-engine`:** Kode di `packages/legal-engine` 100% TypeScript murni (Non-AI) dan wajib punya unit test di `__tests__/`.

---

## 1. `feat/legal-engine-backend` — Legal Engine & Backend

**Fokus:** Mesin analisis deterministik, skema database, autentikasi, seluruh *Route Handler* API, dan integrasi AI yang terkunci ke teks pasal.

### Ruang Lingkup Direktori
- `packages/legal-engine/src/*` & `packages/legal-engine/__tests__/*`
- `apps/web/src/db/*`
- `apps/web/src/lib/auth.ts` & `apps/web/src/lib/ai.ts`
- `apps/web/src/app/api/*` *(kecuali `/api/og/fact-card` yang dipegang frontend)*

### Daftar Pekerjaan
1. **Mesin Deterministik (`packages/legal-engine`):**
   - `parser.ts`: Memecah naskah regulasi mengikuti hierarki `BAB → Bagian → Pasal → Ayat → Huruf`, plus *fallback* paragraf bernomor untuk input Sandbox yang tidak baku.
   - `diff.ts`: Menghitung perubahan per kata/klausa (*word/clause diff*) antara pasal lama dan pasal baru.
   - `risk-scanner.ts`: Mendeteksi pergeseran kata modal (`wajib ↔ dapat`), frasa multitafsir/pasal karet, dan perubahan angka sanksi.
   - `citation-graph.ts`: Mengekstrak rujukan pasal internal (`Pasal X`) dan eksternal sebagai relasi `explicit`.
   - `nlp-matcher.ts`: Menghitung kemiripan topik antar-pasal memakai TF-IDF + *Cosine Similarity* Bahasa Indonesia sebagai relasi `similarity`.
   - Unit test di `__tests__/` untuk seluruh modul di atas (`pnpm test` wajib hijau).
2. **Database & Drizzle ORM (`apps/web/src/db/`):**
   - Koneksi Neon (`@neondatabase/serverless`) dan skema Drizzle untuk tabel `USERS`, `REGULATIONS`, `ARTICLES`, `ARTICLE_REFERENCES`, `AI_ANALYSES` (`UNIQUE(article_id, persona)`), `COMMENTS`, `COMMENT_VOTES` (`UNIQUE(comment_id, user_id)`), serta tabel sesi `Better Auth` (`sessions`, `accounts`, `verifications`).
3. **Autentikasi (`Better Auth`):**
   - Konfigurasi `/api/auth/[...all]` untuk Google OAuth, Email, dan *1-Click Demo Login* (`is_demo = true`) agar juri bisa menguji fitur komentar/upvote tanpa hambatan.
4. **API Routes & Grounded AI:**
   - `GET /api/regulations` & `GET /api/regulations/[slug]`: Mengembalikan daftar regulasi, struktur pasal, hasil *diff*, *risk flags*, dan graf rujukan.
   - `POST /api/ai/explain` & `POST /api/ai/polish`: Menggunakan `Vercel AI SDK` (`@ai-sdk/google` Gemini 2.5 Flash) + `Zod` (`generateObject`). Prompt wajib terkunci pada teks pasal lama & baru, hasil di-*cache* ke `AI_ANALYSES`, dan punya *graceful fallback* jika API gagal/limit.
   - `GET/POST /api/comments` & `POST /api/comments/[id]/upvote`: Validasi panjang `10–1500` karakter, sanitasi XSS, filter kata terlarang, *rate limit* berbasis timestamp `COMMENTS.created_at`, serta *1-user-1-vote*.
   - `POST /api/sandbox/analyze`: Ekstraksi PDF dengan `unpdf` (batas `<= 4 MB`) atau teks mentah, lalu langsung diproses oleh `legal-engine`.

### Definisi Selesai
- `pnpm test` lulus 100% untuk semua fungsi `legal-engine`.
- Seluruh endpoint mengembalikan JSON sesuai kontrak `PRD.md` Section 7 tanpa membocorkan API key ke klien.

---

## 2. `feat/frontend-ui` — Frontend, UI/UX & Ekspor Media

**Fokus:** Implementasi sistem desain *Ember Window*, seluruh halaman web, graf interaktif, responsivitas mobile, serta generator PNG & PDF.

### Ruang Lingkup Direktori
- `apps/web/src/app/(marketing|regulasi|sandbox)/*`
- `apps/web/src/app/api/og/fact-card/route.tsx`
- `apps/web/src/components/*`
- `apps/web/src/app/globals.css` & `apps/web/src/app/layout.tsx`

### Daftar Pekerjaan
1. **Design System (`DESIGN.md`):**
   - Menurunkan token warna (`--cnl-bg`, `--cnl-night`, `--cnl-accent`, `--cnl-agent`, semantik diff), tipografi (`Newsreader`, `Instrument Sans`, `JetBrains Mono`), dan radius (`14px`, `12px`, `999px`) ke komponen UI kustom berbasis `shadcn/ui primitives`.
   - Animasi *scroll* dengan `GSAP` (`ScrollTrigger`, dibungkus `gsap.context()`, patuh `prefers-reduced-motion`).
   - Memakai label ramah warga (*"Lihat Perubahan"*, *"Perlu Diwaspadai"*, *"Dampaknya Buat Saya"*, *"Unduh Surat Masukan (PDF)"*).
2. **Halaman Utama (`/`):**
   - *Announcement Pill*, Hero terpusat, *The Window* (simulasi 3 skenario regulasi + *frosted chips*), *Split Interactive Canvas* 4 langkah (`01–04`), Statistik kunci, dan *Night Window CTA* (`#100D0B`).
3. **Workspace Regulasi (`/regulasi/[slug]`):**
   - Desktop (`>= 1024px`): *3-Pane Workspace* (rail navigasi pasal kiri | panel baca & *diff* tengah | panel analisis kanan: *Dampaknya Buat Saya*, *Perlu Diwaspadai*, dan komentar *inline*).
   - Seluler (`< 1024px`): Navigasi kapsul bawah (*thumb-zone*) + *Unified View* vertikal.
   - Tab/kanvas **Peta Graf** menggunakan `@xyflow/react` (garis solid untuk `explicit`, garis putus-putus untuk `similarity`).
   - Modal/overlay: *Ringkas Warga*, *Command K*, dan *Hybrid Auth* (login opsional untuk fitur partisipasi).
4. **Mode Sandbox (`/sandbox`):**
   - *Dual-panel dropzone* untuk unggah PDF (`<= 4 MB`) atau tempel teks mentah, lengkap dengan tombol *1-Klik Muat Contoh Cepat* dan pesan error ramah jika PDF terproteksi/scan.
5. **Ekspor Media (*Serverless-Safe*):**
   - `GET /api/og/fact-card`: Merender **PNG Shareable Fact-Card** per pasal memakai `next/og` (`ImageResponse`).
   - **Unduh Surat Masukan (PDF):** Merender dokumen RDPU multi-halaman memakai `@react-pdf/renderer`.

### Definisi Selesai
- Desktop (`1440px`) dan mobile (`393px`) tidak ada *horizontal overflow* atau elemen terpotong.
- Seluruh fitur inti bisa dicoba juri tanpa paksaan login (*Zero-Friction Judging*).

---

## 3. `feat/data-qa` — Product Data, QA & Demo

**Fokus:** Menyiapkan 3 dataset regulasi nyata, mengisi database & *pre-warm cache* AI, menguji seluruh alur pengguna, dan menyiapkan materi final lomba.

### Ruang Lingkup Direktori
- `data/seed-regulations/*`
- `apps/web/src/db/seed.ts` *(koordinasi skema dengan `feat/legal-engine-backend`)*
- `README.md` & dokumen demo

### Daftar Pekerjaan
1. **Kurasi 3 Studi Kasus Utama:**
   - Mengambil naskah resmi versi lama dan versi revisi dari JDIH BPK RI / Peraturan.go.id / JDIH DPR RI untuk:
     1. Revisi UU ITE
     2. Perda Retribusi & Penataan UMKM
     3. Perlindungan Pekerja Digital
   - Menyimpan naskah bersih + tautan sumber resmi di `data/seed-regulations/`.
2. **Seed Database & Pre-Warm Cache AI:**
   - Menjalankan skrip *seed* ke PostgreSQL Neon untuk mengisi `REGULATIONS`, `ARTICLES`, dan `ARTICLE_REFERENCES`.
   - Menjalankan *pre-warm* ke `/api/ai/explain` untuk pasal-pasal utama di 3 studi kasus agar tabel `AI_ANALYSES` terisi dan halaman termuat instan saat penjurian.
3. **QA & Pengujian *Edge Cases*:**
   - Menguji alur lengkap di desktop dan mobile: landing → workspace → diff → graf → persona AI → komentar + upvote → ekspor PNG/PDF → Sandbox.
   - Memverifikasi *edge cases*: unggah PDF `> 4 MB`, PDF hasil scan, teks Sandbox tanpa format `Pasal X`, dan perilaku UI saat API AI dimatikan (*fallback*).
4. **Dokumentasi & Demo Final:**
   - Memperbarui `README.md` (langkah setup lokal, struktur monorepo, dan kredensial/tombol *1-Click Demo*).
   - Merekam dan mengedit video demo aplikasi untuk pengumpulan lomba.

### Definisi Selesai
- 3 studi kasus tampil lengkap di aplikasi beserta hasil AI yang sudah ter-*cache*.
- Tidak ada bug *blocker* di alur utama maupun *edge cases* sebelum *merge* dari `dev` ke `main`.
