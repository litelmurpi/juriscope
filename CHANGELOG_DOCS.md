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

### [2026-12-18 23:38 WIB] — `README.md` (identitas tim dan tautan aplikasi)
- **Pelaku:** Claude Opus 5.5 (Orca coordinator)
- **Perubahan:** Mengisi nama tim (Bangan), institusi (Universitas Amikom Yogyakarta, S1 Sistem Informasi), tautan aplikasi Vercel, dan nama ketua serta dua anggota.
- **Alasan:** Melengkapi placeholder README dari data kartu mahasiswa tim untuk pengumpulan TECHCOMFEST 2027.

### [2026-12-18 23:31 WIB] — `README.md` (panduan kompetisi dan pengembangan)
- **Pelaku:** Sol (Codex, Orca worker)
- **Perubahan:** Menyusun ulang README dengan informasi kompetisi dan tim, panduan demo, fitur dan akses, arsitektur, penggunaan AI, integrasi, API, instalasi, pengujian, serta atribusi.
- **Alasan:** Membantu juri dan pengembang menemukan cara mencoba aplikasi serta memahami perilaku dan batas implementasi saat ini.

### [2026-12-18 20:00 WIB] — `PRD.md` (v1.17 → v1.18)
- **Pelaku:** AI Agent (Codex, Orca worker)
- **Perubahan:** Mencatat batas muatan awal pembaca dan opsi pengambilan daftar pasal lewat endpoint node.
- **Alasan:** Pembaca bisa menunda bagian naskah yang besar sambil mempertahankan daftar pasal lengkap.

### [2026-12-18 14:18 WIB] — `PRD.md` (v1.16 → v1.17)
- **Pelaku:** AI Agent (Codex, Orca worker)
- **Perubahan:** Menjelaskan ekstraksi langsung PDF dengan mayoritas halaman berteks, daftar halaman pindaian yang dilewati, dan dampaknya pada nilai kelengkapan.
- **Alasan:** Pembaca tetap dapat menyajikan halaman yang memiliki teks dengan rujukan ke PDF resmi untuk halaman pindaian.

### [2026-12-18 00:56 WIB] — `README.md` (sapaan dan pencarian topik tanpa nomor pasal)
- **Pelaku:** AI Agent (Codex)
- **Perubahan:** Mendokumentasikan sapaan langsung, kueri cadangan perampasan aset, kompatibilitas identitas pasal MCP (label/pasal_number), dan pembedaan kegagalan perencanaan/pencarian tanpa hasil.
- **Alasan:** Menghindari permintaan nomor pasal berulang serta pesan seolah-olah pencarian telah dilakukan ketika kueri belum terbentuk.

### [2026-12-18 00:45 WIB] — `PRD.md` (v1.15 → v1.16)
- **Pelaku:** Claude Opus 5.5 (Orca worker)
- **Perubahan:** Kontrak `/api/regulasi/diff` di [PRD.md](PRD.md) mendapat field opsional `freeComparison: true` untuk pasangan manual tanpa hubungan perubahan resmi (mis. Perbup Tanah Bumbu 4/2026 vs UU 9/1992). Pasangan seperti itu tetap boleh dibandingkan, diberi label "Perbandingan bebas – bukan perubahan resmi peraturan ini" di tampilan pembanding, dan tidak dibaca/ditulis ke `official_diff_cache`. Pasangan rantai perubahan dan pemasangan otomatis tetap di-cache.
- **Alasan:** Keputusan Ilyas (rencana perbaikan audit butir 11, Opsi A): perbandingan bebas tidak boleh tampil atau tersimpan seolah-olah perubahan resmi.

### [2026-12-18 00:28 WIB] — `README.md` (konteks lanjutan dan beberapa isu)
- **Pelaku:** AI Agent (Codex)
- **Perubahan:** Mendokumentasikan pewarisan rujukan publik pada pertanyaan lanjutan, pembatasan pergantian topik, pembagian sumber dua regulasi, dan cakupan beberapa isu.
- **Alasan:** Mengurangi hilangnya konteks serta dominasi satu isu tanpa meneruskan data pribadi ke kueri eksternal.

### [2026-12-17 23:12 WIB] — `README.md` (pemilihan sumber chat berbasis topik)
- **Pelaku:** AI Agent (Codex)
- **Perubahan:** Mendokumentasikan pemeringkatan cuplikan seluruh dokumen/lampiran, lokasi kutipan bertingkat, dan batas penerapan hukum pada profil pengguna.
- **Alasan:** Memperbaiki jawaban yang hanya membaca pasal pembuka pada pertanyaan dampak bagi pekerja digital.

### [2026-12-17 22:29 WIB] — `README.md` (panduan operasional chat)
- **Pelaku:** AI Agent (Codex)
- **Perubahan:** Mendokumentasikan cache sumber, prewarm/pinning, pembagian waktu model Gemini, fallback berkutipan, dan penanganan gangguan penyimpanan.
- **Alasan:** Menyiapkan pengujian dan demo yang tetap informatif saat layanan AI atau sumber hukum eksternal gagal.

### [2026-12-17 13:24 WIB] — `DESIGN.md` (v2.6 → v2.7)
- **Pelaku:** Claude Opus 5.5 (Orca worker)
- **Perubahan:** Menghapus baris token `--ws-diff-del-dark-bg/-ink` dan `--ws-diff-add-dark-bg/-ink` dari tabel token §7.1 [DESIGN.md](DESIGN.md). Kode mode gelap dihapus dari `apps/web` (hook `useThemeScheme`, deteksi `prefers-color-scheme`, toggle tema di Profil, kunci `localStorage` `juriscope:theme`, selektor `.dark`/`data-scheme`, utilitas `dark:`). Di landing (`juriscope-landing.tsx`), kartu perbandingan pasal dipindah dari hero ke section `#demo` (menggantikan kartu gelap kecil) dan hero kembali menampilkan percakapan bergaya Tanya Juris (avatar `JuriscopeAvatar`, tanpa gaya pesan suara) agar konten Pasal 4 tidak berulang.
- **Alasan:** Permintaan Ilyas, aplikasi light-only; token tersebut hanya dipakai oleh varian gelap sehingga tidak lagi ada di `globals.css`.

### [2026-12-15 09:47 WIB] — `docs/mvp-workflow-scope.md` (v1.1 → v1.2)
- **Pelaku:** AI Agent (Antigravity)
- **Perubahan:** Menambahkan Bagian 5 (*Catatan Pengembangan Selanjutnya*) di [docs/mvp-workflow-scope.md](docs/mvp-workflow-scope.md) mengenai rencana fitur riwayat sementara (*temporary history*) untuk Bandingkan Versi yang otomatis terhapus dalam beberapa hari jika tidak disimpan permanen.
- **Alasan:** Mencatat backlog pengembangan pasca-MVP sesuai permintaan tim agar riwayat perbandingan sementara terdokumentasi di dalam repositori.


### [2026-12-14 16:05 WIB] — `PRD.md` (v1.15)
- **Pelaku:** AI Agent (Claude Code — Claude Opus 5.5)
- **Perubahan:** Menghapus baris `/api/workspace/summary` dari tabel API §7 [PRD.md](PRD.md).
- **Alasan:** Endpoint ringkasan dasbor `/ruang-kerja` tidak lagi dipanggil di mana pun setelah dasbor dipensiunkan; route, `getWorkspaceSummary`, dan `workspaceSummaryResponseSchema` ikut dihapus, smoke test beralih ke `/api/collection`.

### [2026-12-13 01:12 WIB] — `DESIGN.md` (v2.5 → v2.6)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui [DESIGN.md](DESIGN.md) Bagian 4 (`--radius-window`, `--radius-pill`) dan Bagian 6 untuk mendokumentasikan penyatuan kapsul `999px` pada pill navigasi, lencana/chip, tombol fitur, dan kolom cari peraturan (`.cnl-search-form` beserta tombol di dalamnya `.cnl-search-form button`, dengan adaptasi `24px` pada seluler `<= 600px` saat *wrapping*), sementara kartu, jendela *Vista*, potret, dan *dropdown* pencarian (`.cnl-search-dropdown`) tetap menggunakan `14px` (`[role="option"]` `10px`).
- **Alasan:** Menyelaraskan dokumentasi sistem desain dengan penyatuan gaya kapsul `999px` dan kartu `14px` di `globals.css`, `juriscope-landing.tsx`, dan `istilah.module.css`.

### [2026-12-13 21:10 WIB] — `PRD.md` (v1.15)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui deskripsi kontrak `/api/regulasi/diff` pada §7 [PRD.md](PRD.md) dari `batch maks. 2 secara berurutan` menjadi `batch maks. 3 secara berurutan`.
- **Alasan:** Menindaklanjuti temuan QA P2 pada `optimize-pasal-qa-report.md` agar dokumentasi kontrak selaras dengan `MAX_CONCURRENT_STAGE_BATCH = 3` di `diff-route-helpers.ts`.

### [2026-12-13 20:40 WIB] — `PRD.md` (v1.14 → v1.15)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui diagram ERD §6.2 pada [PRD.md](PRD.md) dengan menambahkan tabel `OFFICIAL_METADATA_CACHE` (`official_metadata_cache`) dan `OFFICIAL_DIFF_CACHE` (`official_diff_cache`) sesuai migrasi Drizzle `0005_official_caches.sql`.
- **Alasan:** Mendokumentasikan lapisan cache persisten multi-tier untuk metadata Pasal.id, hasil pairing versi, dan payload diff terkompresi guna mempercepat halaman `/pasal/[...slug]`.

### [2026-12-12 20:15 WIB] — `PRD.md` (v1.13 → v1.14)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Hydrogen)
- **Perubahan:** Memperbarui [PRD.md](PRD.md) metadata ke `v1.14` dan melengkapi §7 mengenai kontrak `/api/regulasi/diff` (batching maks. 2 PDF, `chainStatus`, penolakan parameter berulang & putusan MK, validasi `beforePdf`/`afterPdf` terhadap `sourceCandidates`, serta batas keras payload `< 3,5 MB` dengan `truncated`/`unitTruncated`), dukungan parameter `diffStatus` + `opponentFrbr`/`beforeVersion`/`afterVersion` pada `/api/export/rdpu/pdf`, `/api/og/fact-card`, dan `/api/ai/explain`.
- **Alasan:** Menindaklanjuti temuan P2-8 dari verifikasi ulang QA Fase 2 agar versi dan kontrak API pada `PRD.md` selaras sepenuhnya dengan implementasi final.

### [2026-12-12 18:10 WIB] — `PRD.md` & `FEATURES.md` (v1.7 → v1.8)
- **Pelaku:** AI Agent (Antigravity)
- **Perubahan:** Memperbarui [PRD.md](PRD.md) §7 dan [FEATURES.md](FEATURES.md) untuk mendokumentasikan `/api/regulasi/diff` (snapshot multi-tahap, inversi arah kanonik, rekonsiliasi nomor pasal OCR, penjagaan ukuran payload `< 3,5 MB`), dukungan `diffStatus` dan isolasi cache pada `/api/ai/explain`, `/api/export/rdpu`, `/api/og/fact-card`, serta label UI berbahasa Indonesia (`Pasal yang Berubah`, `Tampilan Gabungan`, `Berdampingan` sejajar per baris pada ≥ 1024px).
- **Alasan:** Menindaklanjuti temuan QA Fase 2 agar spesifikasi kontrak API dan perilaku antarmuka sinkron dengan kode.

### [2026-12-12 17:23 WIB] — `FEATURES.md` (v1.6 → v1.7)
- **Pelaku:** AI Agent (Antigravity)
- **Perubahan:** Memperbarui deskripsi route `/pasal/[...slug]` dan tabel API pendukung pada [FEATURES.md](FEATURES.md) untuk mendokumentasikan **Automated Legislative Git Diff** (`GET /api/regulasi/diff` dengan *auto-pairing* peraturan induk ↔ perubahan secara kronologis, *Working Tree* perubahan + filter risiko, mode `Unified View` / `Split View` / `Naskah Asli`, *Pemilih Versi / Ganti Pembanding* inline + `?pembanding=...`, serta integrasi dua-versi pada `Perlu Diwaspadai`, `Dampaknya Buat Saya`, dan ekspor RDPU PDF / Kartu Fakta PNG).
- **Alasan:** Menyelaraskan dokumentasi fitur dan API dengan implementasi Fase 2 perbandingan otomatis regulasi resmi Pasal.id / PDF.

### [2026-12-12 14:40 WIB] — `FEATURES.md` (v1.5 → v1.6) dan `docs/figcraft-frame-map.md` (v1.7 → v1.8)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Hydrogen)
- **Perubahan:** Mendokumentasikan penyatuan workflow `/jelajah` → `/pasal/[...slug]` pada [FEATURES.md](FEATURES.md) dan [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md), di mana route `/pasal/[...slug]` menangani katalog lokal 1-segmen (`RegulationPreviewView`) sekaligus FRBR regulasi resmi Pasal.id dengan ekstraksi PDF naskah asli (`OfficialPasalView` + progressive loading `/api/regulasi/nodes`) dalam tampilan 3-kolom Konteks 1, sementara route lama `/regulasi/[...frbr]` dialihkan ke `/pasal/[...frbr]?mode=baca`.
- **Alasan:** Menyatukan pengalaman pembacaan naskah asli hasil ekstraksi PDF dan analisis perubahan/risiko ke dalam satu alur Konteks 1 yang konsisten dari pencarian `/jelajah`.

### [2026-12-08 18:22 WIB] — `FEATURES.md` (v1.4 → v1.5) dan `docs/figcraft-frame-map.md` (v1.6 → v1.7)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Carbon)
- **Perubahan:** Mendokumentasikan penggabungan halaman pencarian `/cari` ke dalam halaman `/jelajah` pada [FEATURES.md](FEATURES.md) dan [docs/figcraft-frame-map.md](docs/figcraft-frame-map.md), di mana hasil pencarian (`?q=...`) tampil langsung menggantikan bagian **Perubahan Terbaru** dan route `/cari` dialihkan otomatis ke `/jelajah`.
- **Alasan:** Menyatukan pengalaman pencarian dan penelusuran regulasi pada satu halaman `/jelajah` tanpa perpindahan halaman terpisah.

### [2026-12-08 17:16 WIB] — `FEATURES.md` (v1.3 → v1.4)
- **Pelaku:** AI Agent (Antigravity)
- **Perubahan:** Memperbarui deskripsi F1.4 dan route `/jelajah` pada [FEATURES.md](FEATURES.md) untuk mencatat pengembalian fitur pencarian peraturan (dengan autocomplete dan pintasan `/`) pada bagian atas halaman Jelajah.
- **Alasan:** Menyelaraskan dokumentasi fitur dengan pengembalian fitur cari peraturan di halaman `/jelajah`.

### [2026-12-07 07:52 WIB] — `FEATURES.md` (v1.2 → v1.3)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Carbon)
- **Perubahan:** Memperbarui spesifikasi route `/pasal/[slug]` pada [FEATURES.md](FEATURES.md) untuk mencatat dua mode tampilan naskah (`Unified View` merah/hijau bertumpuk dan `Split View` dokumen asli lama vs baru berdampingan), penggantian *Kenyamanan Baca* menjadi kontrol Zoom In / Zoom Out bergaya pembaca PDF, serta penyederhanaan tombol header menjadi **Simpan** hitam dan ikon lonceng notifikasi.
- **Alasan:** Menyelaraskan dokumentasi fitur dan halaman dengan penyempurnaan antarmuka Pratinjau Perubahan.

### [2026-12-06 20:36 WIB] — `FEATURES.md` (v1.1 → v1.2)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Carbon)
- **Perubahan:** Memperbarui deskripsi route `/pasal/[slug]` pada [FEATURES.md](FEATURES.md) sesuai tata letak **Pratinjau Perubahan Konsolidasi 3-Kolom** (`Working Tree`, lembar dokumen `Unified Diff` / `Dokumen Asli`, serta panel `Kenyamanan Baca`, `Identitas Resmi`, dan `Relasi Peraturan`) dengan breadcrumb yang mengarah dari `/jelajah`.
- **Alasan:** Menyelaraskan dokumentasi halaman dengan pembaruan antarmuka pratinjau perubahan peraturan.

### [2026-12-06 14:58 WIB] — `DESIGN.md` (v2.4 → v2.5) dan `FEATURES.md` (v1.1)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Carbon)
- **Perubahan:** Memperbarui nilai `--radius-pill` pada [DESIGN.md](DESIGN.md) dari `999px` menjadi **`14px`** agar seluruh komponen pill (navigasi, filter chip, lencana status, & CTA) mengikuti ukuran `border-radius` pada kolom cari peraturan (`.cnl-search-form`), serta menyesuaikan keterangan tombol ikon lonceng notifikasi pada [FEATURES.md](FEATURES.md).
- **Alasan:** Menjaga konsistensi geometri `border-radius` antarkomponen di seluruh antarmuka publik dan halaman Jelajah sesuai arahan desain.

### [2026-12-06 13:49 WIB] — `FEATURES.md` (v1.0 → v1.1)
- **Pelaku:** AI Agent (Antigravity — Gemini 4 Carbon)
- **Perubahan:** Memperbarui bagian F1 dan tabel Daftar Halaman pada [FEATURES.md](FEATURES.md) untuk mendokumentasikan halaman `/jelajah` yang langsung diawali daftar **Perubahan Terbaru** (tanpa duplikasi pencarian hero beranda) serta kewajiban sesi login (`✅`) saat pengguna mengaktifkan notifikasi peraturan (`Aktifkan notifikasi`).
- **Alasan:** Menyelaraskan dokumentasi fitur dengan pembaruan tata letak halaman `/jelajah` dan aturan autentikasi fitur notifikasi peraturan.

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

### [2026-12-05 09:25 WIB] — `FEATURES.md` (v1.0 — Dokumen Baru)
- **Pelaku:** AI Agent (Antigravity)
- **Perubahan:** Membuat [FEATURES.md](FEATURES.md) berisi daftar fitur F1–F8 (dipetakan ke FR-01–FR-07 & NFR, lengkap dengan label UI, kebutuhan login, dan prioritas P0–P2), daftar halaman App Router (route yang sudah ada & yang belum dibuat), pemetaan endpoint API ke halaman, serta alur demo juri.
- **Alasan:** Memberi acuan ringkas fitur & halaman yang diturunkan dari `PRD.md` v1.6 agar pembagian kerja frontend/backend lebih jelas.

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
