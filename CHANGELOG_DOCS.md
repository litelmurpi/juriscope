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

### [2026-12-10 23:22 WIB] — `AGENTS.md`, `README.md` (v1.3), `docs/mvp-workflow-scope.md` (v1.1), & `CHANGELOG_DOCS.md` (Merge `origin/dev`)
- **Pelaku:** Antigravity
- **Ringkasan perubahan dan alasan:** Menggabungkan `origin/dev` ke branch `feat/frontend-ui` (yang menyertakan pembaruan `AGENTS.md` Bagian 6 Protokol PR Reviewer, `README.md` v1.3, dan `docs/mvp-workflow-scope.md` v1.1), menyelaraskan seluruh entri `CHANGELOG_DOCS.md` secara kronologis terbaru di atas, serta memverifikasi kelulusan `pnpm test`, `pnpm typecheck`, dan `pnpm build` sebelum pengajuan PR ke `dev`.

### [2026-12-09 01:30 WIB] — `PRD.md` (v1.12 → v1.13)
- **Pelaku:** AI Agent (Gemini 4 Hydrogen, worker Orca).
- **Ringkasan perubahan dan alasan:** Menaikkan versi `PRD.md` ke `v1.13` (9 Desember 2026) sesuai review Sonnet: memperketat perbaikan indeks sitasi (`>= 2` kata kunci berbeda & `>= 40%`), menambahkan penanda transisi saat `summary` terbuang, menjaga kutipan sitasi fallback tetap verbatim tanpa memisah `ttd.`, memberi label `"Saran umum (bukan dari sumber):"`, membatasi `ai-limited` hanya bila semua percobaan `429`, mengganti kueri deterministik menjadi daftar putih bebas kata bebas/PII, memperketat heuristik `off-topic` agar istilah hukum seperti `komponen`/`program`/`kode etik`/`liga` tidak tertolak, menghilangkan `Pasal 1–5` & path `akn/id/act/law/ID`, mengizinkan tautan `pasal.id`, serta memprioritaskan regulasi bertahun WIB terbaru & menyaring hanya sumber `Pengesahan` terbaru untuk pertanyaan pejabat.

### [2026-12-09 01:05 WIB] — `PRD.md` (v1.11 → v1.12)
- **Pelaku:** AI Agent (Gemini 4 Hydrogen, worker Orca).
- **Ringkasan perubahan dan alasan:** Menaikkan versi `PRD.md` ke `v1.12` (9 Desember 2026) sesuai temuan QA live Tanya Juris: menambahkan ketahanan Gemini (retry singkat `5xx`/timeout/`NoObjectGenerated` dan fallback model terverifikasi `gemini-3.1-flash-lite` yang dapat dikonfigurasi lewat `GEMINI_MODEL`/`GEMINI_FALLBACK_MODEL`), fallback deterministik saat `queryPlan` atau `selectionPlan` gagal, validasi sitasi per-poin dengan pencocokan longgar, jawaban deterministik terbaca saat sumber ada, dukungan `canonicalPath` + fallback `read_law` untuk UUD 1945 dan jenis peraturan lain, penyempurnaan UI `assistant-view.tsx` (header sticky solid, badge versi khusus perbandingan, penyembunyian tombol aksi pada pesan tanpa sumber), serta `trustedOrigins` pengembangan lokal untuk `localhost:3000` dan `localhost:3001`.

### [2026-12-09 00:25 WIB] — `PRD.md` (v1.10 → v1.11)
- **Pelaku:** AI Agent (Gemini 4 Hydrogen, worker Orca).
- **Ringkasan perubahan dan alasan:** Menaikkan versi `PRD.md` ke `v1.11` (9 Desember 2026) serta memperbarui spesifikasi `§7.2`: menetapkan detektor bersama pertanyaan pejabat berbasis jabatan/lembaga atau `"yang menjabat"` (dengan/tanpa `"sekarang"`) khusus sesi umum beserta penetralan klaim jabatan terkini dan penjagaan caveat pada ringkasan penolakan; mendokumentasikan jalur fallback `ai-limited` bersumber saat Gemini 429; memulihkan batas waktu 8 detik tanpa retry (`maxRetries: 0`) untuk `/api/ai/explain`, `/api/ai/polish`, dan chat pasal/perbandingan serta menerapkan anggaran waktu bersama 95 detik di bawah `maxDuration = 120` dengan penerusan `request.signal` pada sesi umum; serta mendokumentasikan klasifikasi error MCP terstruktur agar pasal tidak ada menjadi `no-source`.

### [2026-12-09 00:00 WIB] — `PRD.md` (§7.2 Tanya Juris — Jawaban Pejabat dari Data Peraturan)
- **Pelaku:** AI Agent (Gemini 4 Hydrogen, worker Orca).
- **Perubahan dan alasan:** Memperbarui kebijakan sesi umum pada `PRD.md` agar pertanyaan mengenai pejabat negara saat ini (dan pertanyaan campuran dengan kewenangan) dijawab dari data peraturan terbaru (blok penetapan/pengesahan `ttd.` atau teks pasal) dengan rujukan, tanggal penetapan, dan catatan bahwa sumber tidak memastikan status menjabat per tanggal server hari ini; bila data tidak ditemukan mengembalikan `no-source`, sedangkan `out-of-scope` dibatasi untuk permintaan non-peraturan sama sekali.

### [2026-12-08 23:55 WIB] — `PRD.md` (§7.2 Tanya Juris — Koreksi Cakupan & Pengesahan)
- **Pelaku:** AI Agent (Gemini 4 Hydrogen, worker Orca).
- **Perubahan dan alasan:** Menghapus state/reason `current-fact` dari kontrak `ChatAnswerMetadata` dan menyatukan pertanyaan fakta pejabat terkini non-peraturan ke `out-of-scope`, serta mendokumentasikan pengambilan bagian pengesahan/penutup naskah resmi saat pertanyaan menanyakan pengesahan atau penandatangan peraturan agar tetap terjawab dengan rujukan resmi.

### [2026-12-08 23:45 WIB] — `PRD.md` (§7.2 Tanya Juris)
- **Pelaku:** AI Agent (Gemini 4 Hydrogen, worker Orca).
- **Perubahan dan alasan:** Menambahkan field opsional `reason` (`out-of-scope`, `current-fact`, `ai-limited`, `ai-unavailable`, `limited`, `no-source`, `unavailable`) pada respons `POST /api/chat/sessions/[id]/messages` serta mendokumentasikan klasifikasi cakupan pertanyaan sesi umum (`legal`, `off-topic`, `current-fact`) agar Tanya Juris memberi pesan penyebab yang tepat dan ramah tanpa memicu UI peringatan pada jawaban di luar topik atau fakta terkini.

### [2026-12-08 22:25 WIB] — `docs/mvp-workflow-scope.md` (v1.1)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Hydrogen)
- **Perubahan:** Menambahkan [docs/mvp-workflow-scope.md](docs/mvp-workflow-scope.md) ke branch `dev` berisi dokumentasi lengkap *workflow* aplikasi Juriscope dan matriks batasan *scope* MVP (*In-Scope* vs *Out-of-Scope*), termasuk alur `/jelajah` → baca regulasi bersih (`/pasal/[slug]?mode=baca`) dan halaman perubahan (`/pasal/[slug]`) dengan diff visual + panel dampak persona.
- **Alasan:** Menetapkan acuan batasan *scope* MVP di branch `dev` agar seluruh anggota tim memiliki rujukan yang sama.

### [2026-12-08 22:10 WIB] — `DESIGN.md` (§7.3 Pembaca naskah resmi)
- **Pelaku** AI Agent (Antigravity #1, worker Orca).
- **Perubahan dan alasan** Menambahkan subbagian `### 7.3 Pembaca naskah resmi` di `DESIGN.md` yang mendokumentasikan tata letak 3-pane, palet monokrom pembaca, penyembunyian *furniture*/penanda halaman, pemuatan bertahap *stub*, serta aksesibilitas drawer/sheet dan kapsul bawah seluler sesuai implementasi `/regulasi/[...frbr]`.

### [2026-12-08 21:12 WIB] — `PRD.md` (v1.9 → v1.10) dan kontrak naskah resmi Orca
- **Pelaku** AI Agent (Codex Sol, worker Orca).
- **Perubahan dan alasan** Menambahkan ERD cache naskah resmi, anggaran 200 MiB, batas ekstraksi publik, serta penanda label yang dinormalisasi. Naskah besar tetap dapat dipindai lengkap melalui ingestion.

### [2026-12-08 21:10 WIB] — `PRD.md` (Grounded AI)
- **Pelaku** AI Agent (Codex).
- **Perubahan dan alasan** Memperbarui model ke Gemini 3.5 Flash-Lite setelah akun API mengembalikan 404 untuk model lama.

### [2026-12-08 20:41 WIB] — `PRD.md` (v1.8 → v1.9) dan kontrak naskah resmi Orca
- **Pelaku** AI Agent (Codex Sol, worker Orca).
- **Perubahan dan alasan** Menambahkan field opsional `furniture` pada baris naskah agar elemen tepi dipertahankan dan dapat dibedakan dari isi pasal. Menyesuaikan definisi coverage untuk menghitung seluruh karakter sumber yang dipertahankan.

### [2026-12-08 20:18 WIB] — `PRD.md` (Tanya Juris)
- **Pelaku** AI Agent (Codex).
- **Perubahan dan alasan** Mendokumentasikan sesi riset umum melalui MCP Pasal.id, pengecekan naskah resmi, dan jawaban terstruktur dengan rujukan untuk pertanyaan bebas.

### [2026-12-08 20:07 WIB] — `PRD.md` (v1.7 → v1.8)
- **Pelaku** AI Agent (Codex Sol, worker Orca).
- **Perubahan dan alasan** Mendokumentasikan ekstraksi PDF resmi dan OCR ingestion, cache gzip dengan anggaran penyimpanan, batas fungsi Vercel, serta endpoint pembaca naskah publik. Kontrak ini mendukung naskah panjang dan peraturan perubahan di halaman jelajah.

### [2026-12-06 14:04 WIB] — `AGENTS.md` & `.github/` (Setup PR Reviewer & CI)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Menambahkan `.github/workflows/pr-check.yml` (CI otomatis `pnpm test`, `pnpm typecheck`, `pnpm --filter web build` untuk PR ke `dev` dan `main`), `.github/PULL_REQUEST_TEMPLATE.md`, dan `.github/CODEOWNERS`.
  - Menambahkan Bagian 6 (**Protokol PR Reviewer**) di [AGENTS.md](AGENTS.md).
- **Alasan:** Menstandarkan *automated check* dan proses review PR sebelum kode di-*merge* ke `dev` maupun `main`.

### [2026-12-06 04:10 WIB] — `README.md` (v1.2 → v1.3) & `data/seed-regulations/` (Dataset Baru)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Menambahkan direktori `data/seed-regulations/` (`umkm.json`, `ite.json`, `kerja.json`, `README.md`) berisi dataset terkurasi 3 studi kasus utama beserta tautan sumber resmi.
  - Memperbarui [README.md](README.md): menghapus catatan tahap inisialisasi awal, memperbarui pohon direktori `apps/web/`, serta menambahkan `db:prewarm` (`apps/web/scripts/prewarm-ai.mjs`) dan perintah *smoke tests*.
- **Alasan:** Menyelesaikan cakupan `feat/data-qa` agar dokumentasi repo, dataset studi kasus, dan verifikasi QA sinkron dengan implementasi di `dev`.

### [2026-12-06 00:55 WIB] — `docs/figcraft-frame-map.md` dan `DESIGN.md` (v2.4)
- **Pelaku:** AI Agent (T10d Frontend Assistant Worker — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui label menu navigasi dan judul layar awal asisten menjadi **Tanya Juris** pada [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md) dan [DESIGN.md](DESIGN.md) sementara nama karakter asisten tetap **Juris**.
- **Alasan:** Menyelaraskan dokumentasi navigasi dan layar percakapan baru dengan penamaan tombol CTA dan footer bawah halaman.

### [2026-12-06 00:48 WIB] — `docs/figcraft-frame-map.md`, `DESIGN.md` (v2.3 → v2.4), dan `PRD.md` (v1.7)
- **Pelaku:** AI Agent (T10c Frontend Assistant Worker — Gemini 4 Hydrogen)
- **Perubahan:** Menetapkan nama karakter asisten dan label menu navigasi asisten menjadi **Juris** (*Asisten hukum Juriscope*) pada [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md) (tabel navigasi & baris Frame `16`), [DESIGN.md](DESIGN.md) (Bagian 7.2), serta [PRD.md](PRD.md) (Bagian 6.2).
- **Alasan:** Menyeragamkan penamaan asisten **Juris** dan tombol `Tanya Juris` di seluruh antarmuka dan dokumentasi proyek.

### [2026-12-06 00:35 WIB] — `docs/figcraft-frame-map.md` (v1.5 → v1.6)
- **Pelaku:** AI Agent (T10b Frontend Assistant Worker — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui baris Frame `16 · Asisten hukum` pada [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md) untuk tata letak penuh `100dvh` khusus `/asisten` dan `/asisten/[id]` dengan rail ikon kiri, panel riwayat dapat dilipat (`Hari ini` / `7 hari terakhir`), identitas sticky tengah-atas bergaya Muse saat percakapan berjalan, serta laci riwayat HP.
- **Alasan:** Menyelaraskan peta frame dengan koreksi struktur T10b tanpa mengubah `WorkspaceShell` halaman ruang kerja lain.

### [2026-12-05 23:45 WIB] — `docs/figcraft-frame-map.md` (v1.4 → v1.5)
- **Pelaku:** AI Agent (T10 Frontend Assistant Worker — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui baris Frame `16 · Asisten hukum` pada [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md) untuk mencatat komponen `AssistantWorkspace` bersama `JuriscopeAvatar` monokrom, chip konteks lepas-pasang, serta mode **Pratinjau** 4 keadaan (`assistant-mock.ts`) di `/asisten` dan `/asisten/[id]` sembari mempertahankan daftar sesi akun dan pemeriksaan kepemilikan 404.
- **Alasan:** Menyelaraskan peta frame dengan pembaruan antarmuka Asisten Juriscope pada tugas T10.

### [2026-12-05 23:00 WIB] — `README.md` (panduan pengembangan lokal)
- **Pelaku** Codex (T9)
- **Perubahan dan alasan** Menambahkan panduan migrasi dan seed akun juri di Neon bersama dengan opt-in eksplisit serta memperbaiki lokasi konfigurasi lokal aplikasi.

### [2026-12-05 22:47 WIB] — `PRD.md` (v1.6 → v1.7)
- **Pelaku** Codex (T8)
- **Perubahan dan alasan** FR-06.2 menetapkan satu akun penguji bersama yang sudah tersedia untuk akses satu klik, beserta konfigurasi server dan respons ketika akses tidak tersedia. Perubahan ini menyelaraskan PRD dengan alur penjurian yang memakai akun hasil seed lokal.

### [2026-12-05 22:02 WIB] — `docs/figcraft-frame-map.md` (v1.3 → v1.4)
- **Pelaku:** AI Agent (T7b UI Worker — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui status Frame `01`, `12`, `13`, dan `15` pada [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md) agar mencerminkan implementasi aktual: Frame `12` & `13` menggunakan tombol unduh langsung (`RdpuPdfButton` -> `/api/export/rdpu/pdf`, `FactCardPngButton` -> `/api/og/fact-card`) tanpa modal/halaman `/surat`; Frame `15` membuka langsung `/bandingkan/[id]` atau sumber item koleksi tanpa membuat route `/koleksi/[id]`; serta Frame `01` mencatat `/cari` aktif sementara indeks `/regulasi` belum dibangun.
- **Alasan:** Menjaga keselarasan matriks frame dengan hasil integrasi T7b dan T7c.

### [2026-12-05 21:42 WIB] — `docs/figcraft-frame-map.md` (v1.2 → v1.3)
- **Pelaku:** AI Agent (T7b UI Worker — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui status Frame `06`, `07`, `08`, `09`, `10`, `11`, `16`, `21`, dan `27` pada [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md) menjadi **Dibangun (T7b)** (`OfficialArticleWorkspace`, `ArticleImpactPanel`, `CitationGraphPanel` dengan `@xyflow/react`, `ArticleDiscussionPanel`, `AssistantSessionListView`, dan `AssistantChatView` di `/asisten` + `/asisten/[id]`).
- **Alasan:** Menyelaraskan peta frame dengan implementasi workspace pasal resmi, partisipasi publik, asisten kontekstual, dan status UI terbaru.

### [2026-12-05 21:33 WIB] — `PRD.md` (v1.6, Bagian 7)
- **Pelaku:** Codex (T7c Ekspor)
- **Perubahan:** Mendokumentasikan unduhan PDF RDPU dan kartu fakta PNG, parameter versi sebelumnya, serta respons akses dan validasi untuk integrasi workspace.

### [2026-12-05 21:15 WIB] — `CHANGELOG_DOCS.md` dan `PRD.md` (v1.6, integrasi T5–T6)
- **Pelaku:** Codex (T7a Integrasi)
- **Perubahan dan alasan:** Menggabungkan catatan T5 dan T6 menurut waktu agar riwayat alur perbandingan dan kontrak partisipasi tetap tercatat di branch integrasi.

### [2026-12-05 20:48 WIB] — `docs/figcraft-frame-map.md` (v1.1 → v1.2)
- **Pelaku:** AI Agent (T5 UI Worker — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui status Frame `02`, `03`, `04`, `05`, `19`, `23`, `24`, `25`, dan `26` pada [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md) menjadi **Dibangun (T5)** (`CompareWorkspace` di `/bandingkan` dan `ComparisonDiffView` di `/bandingkan` + `/bandingkan/[id]`), serta mencatat bahwa `/regulasi/[...frbr]` tidak menyimpulkan pasangan versi dari hasil pencarian Pasal.id.
- **Alasan:** Menyelaraskan peta frame dengan implementasi alur penuh Bandingkan versi (input, tinjau teks, diff berdampingan/terpadu, pemulihan error per sisi, dan simpan pasca-login).

### [2026-12-05 20:46 WIB] — `PRD.md` (v1.6, Bagian 6–7)
- **Pelaku:** Codex (T6 Backend)
- **Perubahan:** Mencatat identitas pasal resmi, transisi draf dan penerbitan, batas pembuatan draf, klaster TF-IDF, penyimpanan sitasi asisten, cache persona, dan kontrak data Surat Masukan.
- **Alasan:** Menyelaraskan integrasi frontend dengan API dan migrasi PostgreSQL yang digunakan.

### [2026-12-05 19:56 WIB] — `docs/figcraft-frame-map.md` (v1.0 → v1.1)
- **Pelaku:** AI Agent (T3 Frontend Worker — Gemini 4 Hydrogen)
- **Perubahan:** Menyelaraskan route usulan pada matriks [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md) dengan kontrak inventaris T1 (`/regulasi`, `/bandingkan/tinjau`, `/bandingkan/[id]`, `/bandingkan?mode=tempel`, `/regulasi/[...frbr]/pasal/[nomor]`, `?tampilan=graf`, `/diskusi`, `/masukan/baru`, `/surat`, `/koleksi/[id]`) sambil menandai shell placeholder T3 (`/bandingkan`, `/asisten`).
- **Alasan:** Menjamin konsistensi route lintas worker sesuai arahan coordinator.

### [2026-12-05 19:50 WIB] — `DESIGN.md` (v2.2 → v2.3)
- **Pelaku:** AI Agent (T3 Frontend Worker — Gemini 4 Hydrogen)
- **Perubahan:** Menambahkan Section 7 (*Ruang kerja monokrom*) di [DESIGN.md](DESIGN.md) yang mendokumentasikan token `--ws-*` pada [globals.css](apps/web/src/app/globals.css), struktur sidebar `225px` / header HP `64px`, serta pemetaan tipografi `Newsreader` + `Instrument Sans` sesuai FigCraft Frame `00`, `14`, `17`, `20`, dan `22`.
- **Alasan:** Menyelaraskan sistem desain dengan komponen shell ruang kerja, Koleksi saya, dan Aktivitas saya pada T3 tanpa mengganggu palet beranda maupun halaman publik yang sudah berjalan.

### [2026-12-05 19:45 WIB] — `docs/figcraft-frame-map.md` (v1.0 — Dokumen Baru)
- **Pelaku:** AI Agent (T3 Frontend Worker — Gemini 4 Hydrogen)
- **Perubahan:** Membuat [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md) berisi pemetaan lengkap 55 frame dari `Juriscope - Alur Fitur.figcraft` (beserta rujukan `Juriscope - Dashboard.figcraft`, `Alur Desktop`, dan `Alur Mobile`) ke route App Router, komponen, kontrak navigasi, dan status implementasi.
- **Alasan:** Menjadi acuan tunggal pemetaan frame ruang kerja (T3) dan kontrak navigasi resmi bagi worker perbandingan serta worker integrasi.

### [2026-12-05 19:40 WIB] ? `PRD.md` (v1.6, Bagian 6?7)
- **Pelaku** AI Agent (Codex).
- **Perubahan dan alasan** Menetapkan skema ruang kerja dan kontrak Sandbox, perbandingan, koleksi, unggahan, aktivitas, ringkasan, dan sesi chat agar frontend dapat mengakses data akun dengan kepemilikan yang ditegakkan di server.

### [2026-12-04 22:53 WIB] — `DESIGN.md` (v2.1 → v2.2)
- **Pelaku** AI Agent (Codex).
- **Perubahan** Mencatat beranda monokrom, pencarian, perbandingan pasal, dan spesifikasi kartu fitur beserta lokasi CSS di monorepo.
- **Alasan** Menyelaraskan dokumentasi tim dengan UI yang dimigrasikan ke branch frontend.

### [2026-12-04 19:12 WIB] — `BRANCH_JOBDESK.md` (v1.0 — Dokumen Baru)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:** Membuat dokumen [BRANCH_JOBDESK.md](BRANCH_JOBDESK.md) yang merinci ruang lingkup direktori, daftar pekerjaan, dan definisi selesai untuk branch `feat/legal-engine-backend`, `feat/frontend-ui`, dan `feat/data-qa`.
- **Alasan:** Menyamakan acuan kerja paralel tiga anggota tim sebelum masing-masing mulai mengerjakan fitur di branch-nya.

### [2026-12-04 15:14 WIB] — `PRD.md` (v1.5 → v1.6) & `README.md` (v1.1 → v1.2 — Kunci Sub-Stack, `pnpm`, & Skema DB)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - **`PRD.md` (v1.6):**
    - Menurunkan batas unggah PDF Sandbox dari `5 MB` ke **`4 MB`** (`FR-07.1` & `/api/sandbox/analyze`) memakai `unpdf` agar aman di bawah *hard limit* payload `4.5 MB` Vercel Serverless.
    - Mengunci generator **PNG Shareable Fact-Card** memakai **`next/og` (`ImageResponse`)** pada endpoint `GET /api/og/fact-card` serta generator **PDF RDPU** memakai **`@react-pdf/renderer`** (Section 5.5 & Section 7).
    - Mengunci **`Drizzle ORM` + `@neondatabase/serverless`**, **`Better Auth`** (`/api/auth/[...all]` untuk Google/Email + *1-Click Demo Login*), **`Vercel AI SDK` + `Zod`**, serta *rate limit* berbasis timestamp DB di Neon.
    - Melengkapi skema database (Section 6.2): menambah `description`, `old_law_label`, `new_law_label`, `source_url` pada `REGULATIONS`; `relation_type` & `similarity_score` pada `ARTICLE_REFERENCES`; serta penegasan constraint `UNIQUE(article_id, persona)`, `UNIQUE(comment_id, user_id)`, dan tabel sesi `Better Auth`.
    - Mengunci manajemen monorepo dengan **`pnpm workspaces`** dan menyesuaikan jadwal eksekusi ke **4 – 18 Desember 2026** (Section 9) beserta rujukan ke `DESIGN.md` v2.1.
  - **`README.md` (v1.2):** Menyelaraskan tabel *tech stack*, pohon direktori (`pnpm-workspace.yaml` & `DESIGN.md`), serta perintah pengembangan lokal ke `pnpm install`, `pnpm test`, dan `pnpm dev`.
- **Alasan:** Menghilangkan ambiguitas pemilihan *library* antar-anggota tim, mencegah kegagalan *build/runtime* di Vercel Serverless (`413 Payload Too Large` & isu binary/Chromium), dan menyinkronkan skema database dengan desain UI final sebelum tahap implementasi kode dimulai.

### [2026-12-03 16:20 WIB] — `DESIGN.md` (v2.0 → v2.1 — Adopsi Font Lokal `Newsreader` & `Instrument Sans`)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Memperbarui Section 3 (*Tipografi & Skala Ukuran*) di `DESIGN.md` dari `Instrument Serif + Inter` menjadi **`Newsreader`** (Display & Tajuk Editorial) + **`Instrument Sans`** (Antarmuka & Prosa), mengacu pada aset font di `juriscope-update/fonts/`.
- **Alasan:** Menyelaraskan spesifikasi sistem desain dengan perubahan tipografi yang telah diterapkan pada seluruh halaman di FigCraft (`Newsreader` + `Instrument Sans` + `JetBrains Mono`).

### [2026-12-03 15:46 WIB] — `DESIGN.md` (v1.1 → v2.0 — Adopsi Gaya `cairn-agents-landing/ember`)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Memperbarui `DESIGN.md` ke v2.0 mengadopsi *art direction* **"The Window"** dan palet **`ember`** dari `cairn-agents-landing` (`#F8F5F0` Warm Linen, `#100D0B` Night, `#FFFFFF` Floating Card `14px`, `#D9480F` Ember Dot/Alert, `#0F7C6E` Emerald Agent Teal, gradien horizon `#F2C8A0 → #4F3646`, tipografi `Instrument Serif` + `Inter` + `JetBrains Mono`, serta kurva animasi GSAP `cubic-bezier(0.22, 1, 0.36, 1)`).
- **Alasan:** Memberikan karakter visual yang lebih hidup, berkelas, dan konsisten dengan referensi `21st.dev` pilihan tim sebelum memasuki tahap pengodean.

### [2026-12-03 02:49 WIB] — `DESIGN.md` (v1.0 → v1.1 — Ekstraksi Token `harvey-clone`)
- **Pelaku:** Tim + AI Agent (Antigravity)
- **Perubahan:**
  - Memperbarui `DESIGN.md` dengan token warna, skala tipografi, radius (`2px–12px`), dan standar form yang diekstrak langsung dari `harvey-clone/styles.css` (`#0F0E0D` Ink, `#FAFAF9` Ivory, `#E5E5E3` Border, `#F2F1F0` Surface, `#333F40` Dark Casal, `#F6F202` Highlighter, serta pasangan font `Newsreader` + `Plus Jakarta Sans` + `JetBrains Mono`).
- **Alasan:** Menyelaraskan sistem desain Juriscope secara presisi dengan referensi `harvey-clone` milik tim.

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
