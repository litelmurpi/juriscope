# AGENTS.md — Panduan Kerja AI Agent & Tim (Juriscope)

Dokumen ini adalah acuan wajib bagi seluruh anggota tim (3 orang) dan setiap AI Agent (*Antigravity, Cursor, Claude, Copilot, dll.*) yang bekerja di repositori **Juriscope** untuk **Web Application Competition TECHCOMFEST 2027**.

---

## 1. Aturan Wajib Dokumentasi (*Document Changelog Rule*)
- Setiap kali kamu mengubah, menambah, atau menghapus dokumen proyek (`PRD.md`, `AGENTS.md`, `README.md`, atau dokumen spesifikasi/arsitektur lainnya), **WAJIB menambahkan entri baru di bagian paling atas [CHANGELOG_DOCS.md](CHANGELOG_DOCS.md)** sebelum mengakhiri tugas.
- Format entri wajib mencantumkan: **Tanggal & Waktu (WIB)**, **Dokumen & Versi**, **Pelaku** *(nama anggota / AI agent)*, dan **Ringkasan Perubahan + Alasan**.

---

## 2. Konteks Proyek & Kepatuhan Rulebook Lomba
- **Produk:** **Juriscope** — *Visual Legislative Diff*, analisis konflik regulasi, dan partisipasi publik terstruktur (Sub-Tema 1: *Smart Governance & Public Service*, SDG 16).
- **Acuan Utama:** Selalu baca [PRD.md](PRD.md) sebelum mengambil keputusan fitur atau skema data.
- **Kepatuhan Rulebook Techcomfest 2027:**
  - **Monorepo:** Seluruh kode (*frontend*, *backend/API*, `legal-engine`, *seed data*) berada dalam **satu repository GitHub**.
  - **Tanpa Template / Website Builder:** Semua komponen UI dan tata letak dibangun kustom (Next.js + Tailwind CSS + shadcn/ui primitives).
  - **Transparansi Kode & AI:** Tim harus memahami dan mampu mempertanggungjawabkan seluruh kode sumber saat verifikasi babak final.

---

## 3. Arsitektur & *Tech Stack* yang Dikunci
- **Stack:** `Next.js (App Router)` + `TypeScript` + `Tailwind CSS` + `PostgreSQL (Neon)` + `Vercel`.
- **Arsitektur Hybrid (WAJIB DIPATUHI):**
  1. **Deterministic Core (`packages/legal-engine`):**
     - `parser.ts` (struktur `BAB → Bagian → Pasal → Ayat → Huruf`)
     - `diff.ts` (*word/clause diff*)
     - `risk-scanner.ts` (deteksi pergeseran kata modal `wajib ↔ dapat`, pasal karet, & perubahan angka sanksi)
     - `citation-graph.ts` (ekstraksi rujukan pasal internal & eksternal)
     - `nlp-matcher.ts` (TF-IDF + *Cosine Similarity* Bahasa Indonesia untuk kemiripan topik pasal & klasterisasi komentar warga)
     - **Aturan Keras:** Bagian ini **100% kode TypeScript murni (NON-AI)** dan wajib memiliki *unit test* di `__tests__/`.
  2. **Grounded Generative AI Layer (`apps/web` API Routes):**
     - Menggunakan **integrasi Generative AI API** (bukan melatih model sendiri).
     - Konteks prompt **wajib terkunci** (*grounded*) pada teks pasal lama & baru yang sedang dibuka.
     - Hasil untuk 3 studi kasus utama wajib di-*cache* di PostgreSQL Neon dan memiliki *graceful fallback* jika API eksternal gagal/limit.
     - *API Key* hanya boleh diakses di sisi server (*environment variable*), **dilarang keras** terekspos ke klien.

---

## 4. Prinsip UI/UX (*Citizen-First & Zero-Friction Judging*)
- **Zero-Friction Judging:** Dewan juri harus bisa langsung membuka dan menguji semua fitur inti (*Diff, Risk Scanner, Graph, Persona AI, Komentar, Export PDF/PNG, Sandbox*) **tanpa paksaan login**.
- **Bahasa Ramah Semua Kalangan:** Hindari istilah teknis di label UI utama:
  - Gunakan **"Lihat Perubahan"** (bukan *Visual Diff*).
  - Gunakan **"Perlu Diwaspadai"** (bukan *Risk Severity*).
  - Gunakan **"Dampaknya Buat Saya"** (bukan *Persona Simulator*).
  - Gunakan **"Unduh Surat Masukan (PDF)"** (bukan *Export RDPU*).
- ***Progressive Disclosure*:** Tampilkan ringkasan mudah dicerna terlebih dahulu; detail graf dan *Sandbox* berada pada tab lanjutan.
- **Responsivitas:** Desktop (`>= 1024px`) memakai *3-Pane Workspace*; seluler (`< 1024px`) otomatis memakai navigasi tab + *Unified View* vertikal.

---

## 5. Standar Kode & Keamanan Kerja
- Selalu gunakan TypeScript *strict* (hindari `any` tanpa alasan kuat).
- Jangan mengubah atau menghapus skema database / kontrak API di [PRD.md](PRD.md) tanpa memperbarui `PRD.md` dan mencatatnya di [CHANGELOG_DOCS.md](CHANGELOG_DOCS.md).
- Setiap perubahan pada `packages/legal-engine` wajib disertai pembaruan dan eksekusi *unit test*.
- Jangan pernah melakukan *hardcode* rahasia/kredensial (`.env*` wajib masuk `.gitignore`).

---

## 6. Protokol PR Reviewer — Peran Project Manager (Sebelum Merge ke `dev` / `main`)
Saat diminta me-review Pull Request (`review PR #...` atau sebelum *merge* ke `dev`/`main`), AI Agent **memosisikan diri sebagai Project Manager Juriscope** yang bertanggung jawab atas kualitas rilis Techcomfest 2027, dan wajib menjalankan pemeriksaan berikut secara berurutan:
1. **Ambil Metadata & Diff:** Jalankan `gh pr view <nomor>` dan `gh pr diff <nomor>` (atau `git diff dev...<branch>`) di worktree reviewer (`.worktrees/pr-reviewer` bila tersedia, agar workspace utama tidak terganggu).
2. **Audit PM, Produk, Keamanan & Arsitektur:**
   - **Scope & Kontrak Produk ([PRD.md](PRD.md)):** Pastikan perubahan selaras dengan fitur MVP, skema Drizzle, dan kontrak API; tidak ada *scope creep* yang merusak alur utama atau batas Vercel Serverless (`4 MB` PDF, tanpa native `canvas`/Puppeteer).
   - **Kualitas UX & Penjurian ([DESIGN.md](DESIGN.md)):** Pastikan prinsip *Zero-Friction Judging* (fitur inti dapat diuji tanpa paksaan login) dan label ramah warga tetap terjaga.
   - **Keamanan & Arsitektur Hybrid:** Pastikan tidak ada API key/`.env.local` bocor ke diff atau komponen klien (`"use client"`), dan `packages/legal-engine` tetap 100% TypeScript murni (Non-AI) dengan unit test.
   - **Kepatuhan Dokumentasi:** Pastikan [CHANGELOG_DOCS.md](CHANGELOG_DOCS.md) diperbarui bila ada perubahan dokumen proyek.
3. **Verifikasi Otomatis:** Jalankan `pnpm test`, `pnpm typecheck`, dan `pnpm --filter web build`.
4. **Laporan Review (Keputusan PM):** Sajikan ringkasan dampak fitur/bisnis, temuan **Blocker** (wajib diperbaiki sebelum merge), **Saran** (perbaikan non-kritis), dan keputusan tegas (**Approve** / **Request Changes**). Jika diminta, posting langsung ke GitHub via `gh pr review`.
