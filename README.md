# Juriscope — Visual Legislative Diff & Partisipasi Publik Terstruktur

> **Platform berbasis web untuk membedah perubahan rancangan peraturan perundang-undangan (RUU/Perda) secara visual, mendeteksi pasal berisiko dan konflik aturan secara deterministik, menerjemahkan dampak bagi warga dengan *Grounded AI*, serta menghasilkan surat masukan resmi RDPU.**

Dibangun sebagai karya **Web Application Competition TECHCOMFEST 2027** (UKM Polytechnic Computer Club, Politeknik Negeri Semarang) — **Sub-Tema 1: *Smart Governance & Public Service* (SDG 16)**.

---

## Latar Belakang Masalah

1. **Dokumen Hukum Sulit Dibandingkan:** Draf revisi RUU atau Perda lazimnya diterbitkan dalam berkas PDF ratusan halaman tanpa teks pembanding, sehingga masyarakat awam kesulitan melihat bagian mana yang berubah.
2. **Perubahan Kecil Berdampak Besar:** Pergeseran satu kata modal (misalnya `wajib` menjadi `dapat`) atau penyisipan frasa multitafsir (*pasal karet*) sering luput dari pengawasan publik hingga aturan disahkan.
3. **Partisipasi Publik Belum Terstruktur:** Aspirasi warga di media sosial sulit ditindaklanjuti dalam Rapat Dengar Pendapat Umum (RDPU) sesuai amanat *Meaningful Participation* (Putusan MK No. 91/PUU-XVIII/2020 & UU No. 13/2022).

---

## Fitur Utama

- **Lihat Perubahan (*Visual Legislative Diff*):** Perbandingan teks regulasi lama vs baru (*Split View* & *Unified View*) hingga tingkat kata/frasa, lengkap dengan navigasi `BAB → Bagian → Pasal → Ayat`.
- **Deteksi Risiko & Pasal Karet (Non-AI):** Pemindai otomatis berbasis aturan untuk mendeteksi pergeseran kata modal hukum (`wajib ↔ dapat`), frasa multitafsir, serta perubahan nominal sanksi/tarif.
- **Peta Keterkaitan & Kemiripan Pasal:** Graf interaktif yang menampilkan **rujukan eksplisit** (garis solid) dan **kemiripan substansi topik** berbasis TF-IDF + *Cosine Similarity* Bahasa Indonesia (garis putus-putus).
- **Dampaknya Buat Saya (*Grounded Generative AI*):** Terjemahan bahasa awam berbasis 4 profil warga (`Warga Umum`, `Mahasiswa`, `Pekerja / Gig Worker`, `Pelaku UMKM`) dengan konteks terkunci pada teks pasal asli dan di-*cache* di basis data.
- **Masukan Publik & Klasterisasi Aspirasi:** Komentar *inline* per pasal, perapi bahasa aspirasi (*AI Aspirasi Polisher*), pengelompokan isu otomatis (`nlp-matcher`), serta ekspor **Surat Masukan RDPU (PDF)** dan **Kartu Fakta (PNG)**.
- **Uji Draf Sendiri (*Sandbox*):** Ruang uji *live* bagi pengguna dan dewan juri untuk menempelkan teks atau mengunggah PDF dua versi regulasi.

---

## Arsitektur Hybrid & *Tech Stack*

Proyek ini menggunakan pendekatan **Arsitektur Hybrid** untuk menjamin **0% halusinasi pada teks hukum** sekaligus menjaga pengalaman pengguna yang ramah semua kalangan:

| Lapisan | Teknologi | Tanggung Jawab |
| :--- | :--- | :--- |
| **Frontend & API** | Next.js (App Router), TypeScript, Tailwind CSS | *3-Pane Workspace*, navigasi seluler adaptif, API Routes, ekspor PDF/PNG |
| **Deterministic Core (`packages/legal-engine`)** | TypeScript murni + Unit Tests | Parser struktur hukum, *word/clause diff*, *risk scanner*, *citation graph*, & `nlp-matcher` (TF-IDF + *Cosine Similarity*) |
| **Grounded AI Layer** | Generative AI API (Server-side) | Penerjemah 4 persona warga & perapi kalimat aspirasi RDPU |
| **Database & Hosting** | PostgreSQL (Neon) + Vercel | Penyimpanan regulasi, *cache* analisis AI, komentar publik, & *hosting* produksi |

---

## Struktur Monorepo

```text
juriscope/
├── apps/
│   └── web/                      # Aplikasi Next.js (UI Workspace, API Routes, Export PDF/PNG)
├── packages/
│   └── legal-engine/             # Inti Deterministik Non-AI (Parser, Diff, Risk Scanner, Graph, TF-IDF)
├── data/
│   └── seed-regulations/         # Dataset terkurasi 3 studi kasus regulasi Indonesia
├── PRD.md                        # Product Requirements Document (acuan utama)
├── AGENTS.md                     # Panduan kerja tim & AI Agent
└── CHANGELOG_DOCS.md             # Log riwayat perubahan dokumen proyek
```

*(Catatan: Saat ini repositori berada pada tahap inisialisasi awal; direktori `apps/`, `packages/`, dan `data/` akan dibuat pada Fase 1 implementasi.)*

---

## Panduan Pengembangan Lokal *(Akan Diaktifkan Setelah Fase 1)*

```bash
# 1. Clone repositori
git clone <url-repo-github>
cd juriscope

# 2. Pasang dependensi
npm install

# 3. Salin environment variable (jangan commit .env.local!)
cp .env.example .env.local

# 4. Jalankan unit test legal-engine
npm test

# 5. Jalankan server pengembangan
npm run dev
```

---

## Dokumentasi Proyek
- [PRD.md](PRD.md) — Spesifikasi lengkap produk, skema database, kontrak API, dan roadmap.
- [AGENTS.md](AGENTS.md) — Aturan kerja tim (3 orang) dan AI Agent.
- [CHANGELOG_DOCS.md](CHANGELOG_DOCS.md) — Catatan seluruh perubahan dokumen proyek.
