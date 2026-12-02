# Changelog Dokumen Proyek — Juriscope

> [!IMPORTANT]
> **ATURAN WAJIB TIM & AI AGENT:**
> Setiap kali anggota tim atau AI Agent (Cursor, Claude, Antigravity, Copilot, dll.) **mengubah, menambah, atau menghapus isi dokumen proyek** (`PRD.md`, `README.md`, dokumen arsitektur, atau spesifikasi API), **WAJIB mencatat entri baru** di bagian paling atas tabel/daftar di bawah ini sebelum mengakhiri sesi.

---

## Format Pencatatan
Setiap entri wajib memuat:
1. **Tanggal & Waktu (WIB)**
2. **Versi / Dokumen yang Diubah**
3. **Pelaku** *(Nama Anggota Tim / Nama AI Agent)*
4. **Ringkasan Perubahan & Alasan**

---

## Riwayat Perubahan (*Terbaru di Atas*)

### [2026-12-03 02:39 WIB] — `PRD.md` (v1.4 → v1.5)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Menerapkan skema **Hybrid Auth** pada `PRD.md` (akses baca, *diff*, persona AI, *Sandbox*, dan ekspor tetap tanpa login; aksi menulis komentar dan *upvote* mewajibkan sesi login dengan opsi Login Nyata serta tombol *1-Klik Masuk sebagai Penguji (Demo)*).
  - Menambahkan tabel `USERS` dan `COMMENT_VOTES` pada Skema Basis Data (6.2), endpoint `/api/auth/*` pada Kontrak API (7), serta proteksi *1-user-1-vote*, *rate limit*, dan filter SARA/spam pada *Edge Cases* (8).
- **Alasan:** Menutup celah penyalahgunaan (*spam* & manipulasi *vote*) pada partisipasi publik sekaligus mempertahankan kemudahan pengujian (*Zero-Friction Judging*) bagi dewan juri.

### [2026-12-03 01:26 WIB] — `DESIGN.md` (Dokumen Baru)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Membuat `DESIGN.md` di root repositori sebagai panduan sistem desain resmi **Juriscope** (mengadaptasi estetika *editorial legal-tech* `harvey.ai`: latar kertas hangat `#FAFAF9`, tinta arang `#0F0E0D`, aksen `#1A5BDB`, pasangan font `Newsreader` + `Plus Jakarta Sans` + `JetBrains Mono`, radius presisi `4px–8px`, dan warna semantik *diff*).
- **Alasan:** Menjadi acuan baku tampilan UI/UX saat membangun `apps/web` agar konsisten, nyaman dibaca semua kalangan, dan kompetitif untuk kategori *Best Visual Aesthetics*.

### [2026-12-03 00:40 WIB] — `PRD.md` (v1.3 → v1.4), `AGENTS.md`, `README.md`, `CHANGELOG_DOCS.md`
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Menetapkan nama resmi produk menjadi **Juriscope** (`juriscope`) menggantikan **BukaPasal** di seluruh dokumen proyek (`PRD.md`, `AGENTS.md`, `README.md`, dan judul `CHANGELOG_DOCS.md`).
- **Alasan:** Nama **Juriscope** (*juris* [hukum/hak] + *-scope* [melihat/mengamati]) secara harfiah berarti "alat untuk melihat/mengamati hukum", mudah dijelaskan kepada publik maupun dewan juri, dan langsung menyiratkan fungsi pemantauan regulasi tanpa terdengar terlalu teknis.

### [2026-12-03 00:01 WIB] — `PRD.md` (v1.2 → v1.3)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Menambahkan Sub-bagian **6.1 Sumber Data Resmi & Strategi Pembaruan** pada `PRD.md` (merujuk `peraturan.bpk.go.id`, `peraturan.go.id`/`jdihn.go.id`, `jdih.dpr.go.id`, `partisipasiku.bphn.go.id`, Mode Sandbox *real-time*, serta peran opsional Discovery API `pasal.id` hanya untuk metadata status).
- **Alasan:** Mendokumentasikan secara resmi asal data regulasi yang legal, cepat, bebas ketergantungan *live scraping*, dan mudah dipertanggungjawabkan ke dewan juri.

### [2026-12-02 04:23 WIB] — `PRD.md`, `AGENTS.md`, `README.md`, `CHANGELOG_DOCS.md` (Penyesuaian Nama Produk)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Mengubah nama produk dari **BedahPasal** menjadi **BukaPasal** (`bukapasal`) di seluruh dokumen utama proyek (`PRD.md`, `AGENTS.md`, `README.md`, dan judul `CHANGELOG_DOCS.md`).
- **Alasan:** Nama **BukaPasal** lebih ramah, ringan, dan selaras dengan prinsip antarmuka yang mudah dicerna oleh semua kalangan.

### [2026-12-02 04:00 WIB] — `README.md` (Dokumen Baru)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Membuat `README.md` di root repositori berisi ringkasan proyek **BedahPasal**, latar belakang masalah, fitur utama, arsitektur hybrid, struktur monorepo, dan panduan pengembangan.
  - Membuat `.gitignore` standar untuk Next.js, TypeScript, monorepo, dan keamanan `.env*`.
- **Alasan:** Persiapan inisialisasi repositori GitHub monorepo sesuai ketentuan rulebook Techcomfest 2027.

### [2026-12-02 03:58 WIB] — `AGENTS.md` (Dokumen Baru)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Membuat file `AGENTS.md` di root workspace sebagai panduan kerja resmi bagi anggota tim dan seluruh AI Agent (mencakup aturan wajib update `CHANGELOG_DOCS.md`, kepatuhan rulebook, aturan Arsitektur Hybrid, prinsip *Citizen-First UI/UX*, serta standar kode & keamanan).
- **Alasan:** Menyeragamkan konteks dan aturan main agar kolaborasi 3 anggota tim dengan berbagai AI Agent tetap konsisten dengan `PRD.md`.

### [2026-12-02 03:56 WIB] — `PRD.md` (v1.1 → v1.2)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Menambahkan modul NLP klasik ringan **`nlp-matcher` (TF-IDF + *Cosine Similarity* Bahasa Indonesia)** pada `packages/legal-engine` (FR-04.2, FR-06.3, dan pembagian tugas Anggota 1) untuk mendeteksi kemiripan topik antar-pasal di graf serta mengelompokkan komentar warga otomatis.
  - Menambahkan poin **Prinsip UI/UX Ramah Semua Kalangan (*Citizen-First UX*)** pada Bagian 5 (*Bahasa Non-Teknis*, *Progressive Disclosure*, dan *Unified View* otomatis di seluler).
- **Alasan:** Memperkuat unsur algoritma NLP buatan tim sendiri tanpa risiko/biaya *training* model berat, serta memastikan antarmuka mudah dicerna oleh masyarakat awam maupun dewan juri.

### [2026-12-02 03:41 WIB] — `PRD.md` (v1.0 → v1.1)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Mengunci pilihan *Tech Stack* final: **Next.js (App Router) + TypeScript + Tailwind CSS + PostgreSQL (Neon) + Vercel**.
  - Menegaskan di *Non-Goals* bahwa lapisan AI menggunakan **integrasi Generative AI API** (*grounded* + *cached*), bukan *training* model sendiri.
  - Mengesahkan 3 studi kasus regulasi Indonesia (*Revisi UU ITE*, *Perda Retribusi & UMKM*, *Perlindungan Pekerja Digital*) dan menambahkan **Pembagian Peran Tim (3 Orang)**.
  - Menyimpan dokumen PRD resmi ke dalam root workspace (`PRD.md`).
- **Alasan:** Finalisasi keputusan terbuka tim sebelum memulai implementasi Fase 1.

### [2026-12-02 03:27 WIB] — `PRD.md` (v1.0 — Draft Awal)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Penyusunan awal *Product Requirements Document* lengkap untuk **BedahPasal** (Sub-Tema 1: *Smart Governance & Public Service*, SDG 16) mencakup MVP, *Non-Goals*, FR-01 s.d. FR-07, NFR, skema database, kontrak API, *edge cases*, dan roadmap menuju tenggat 18 Desember 2026.
- **Alasan:** Menjadi acuan tunggal pengembangan produk bagi seluruh anggota tim dan AI Agent.
