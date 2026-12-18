# Juriscope

**Baca naskah resmi, lihat perubahan pasal, dan susun masukan publik.**

Juriscope adalah aplikasi web untuk membaca peraturan Indonesia, membandingkan versi pasal, dan menyiapkan masukan untuk Rapat Dengar Pendapat Umum (RDPU). Mesin analisis berbasis aturan menandai perubahan yang perlu diperiksa. Gemini membantu menjelaskan dampak pasal dan menjawab pertanyaan dengan menyertakan sumber.

| Informasi | Keterangan |
| --- | --- |
| Kompetisi | TECHCOMFEST 2027 |
| Tim | Bangan |
| Institusi | Universitas Amikom Yogyakarta, S1 Sistem Informasi |
| Kategori | Web Application Competition |
| Subtema | Sub-Tema 1 — Smart Governance & Public Service (SDG 16) |
| Aplikasi | [juriscope-three.vercel.app](https://juriscope-three.vercel.app/) |
| Repository | [litelmurpi/juriscope](https://github.com/litelmurpi/juriscope) |

## Tim

**Nama tim:** Bangan

| Nama anggota | Posisi |
| --- | --- |
| Ilyas Nur Rohman | Ketua |
| Yudistira Azfa Dani Wibowo | Anggota |
| Alief Fathin Adi Kusuma | Anggota |

## Masalah, solusi, dan pengguna

PDF peraturan yang panjang menyulitkan warga menemukan bagian yang berubah. Pergeseran satu kata seperti `wajib` menjadi `dapat` dapat mengubah arti ketentuan. Masukan yang tersebar juga sulit dihimpun menurut pasal saat menyiapkan bahan RDPU.

Juriscope menampilkan bagian naskah dan perubahan teks berdampingan atau dalam satu kolom. Pembaca dapat memeriksa rujukan, melihat catatan otomatis, lalu menyiapkan tanggapan pada pasal terkait. [PRD.md](PRD.md) menjabarkan sasaran produk dan kelompok pengguna.

- Warga, mahasiswa, pekerja, dan pelaku UMKM dapat mencari pasal dan membaca penjelasan yang sesuai dengan profilnya.
- Jurnalis, aktivis, organisasi mahasiswa, dan asosiasi dapat menelusuri rujukan serta menyusun bahan masukan.
- Juri TECHCOMFEST dapat membuka fitur baca dan analisis publik sebelum masuk untuk mencoba fitur akun.

## Fitur yang diimplementasikan

| Fitur | Yang dapat dicoba | Akses |
| --- | --- | --- |
| Jelajah dan pencarian | Cari peraturan, buka hasil, lalu pilih naskah atau pasal. | Publik |
| Pembaca naskah resmi | Buka **Daftar Pasal** dan **Penanda Halaman**, periksa catatan kelengkapan ekstraksi, serta buka PDF sumber. | Publik |
| Lihat Perubahan | Telusuri rantai perubahan yang tersedia dan bandingkan teks dalam tampilan berdampingan atau terpadu. Pasangan manual di luar rantai resmi berlabel **Perbandingan bebas – bukan perubahan resmi peraturan ini**. | Publik |
| Perlu Diwaspadai | Periksa penanda berbasis aturan untuk perubahan kata modal, frasa multitafsir, serta perubahan angka yang terdeteksi. | Publik |
| Relasi Peraturan | Telusuri relasi versi dan rujukan. Graf membedakan rujukan eksplisit dan kemiripan topik pada konteks yang menyediakannya. | Publik |
| Dampaknya Buat Saya | Baca penjelasan pasal atau perubahan bagi **Warga Umum**, **Pelaku UMKM**, **Pekerja Digital**, atau **Mahasiswa & Peneliti**. Ringkasan berbasis sumber tersedia sebagai cadangan ketika Gemini gagal dan teks tersedia. | Publik |
| Tanya Juris | Ajukan pertanyaan hukum umum atau mulai dari konteks pasal dan perbandingan. Jawaban dapat memuat kutipan dan tautan yang bisa dibuka. | Halaman pembuka publik. Mengirim pertanyaan dan membuka riwayat memerlukan sesi. |
| Diskusi | Baca komentar terbit per pasal. Akun dapat membuat draf, memakai perapi AI, menerbitkan masukan, dan memberi atau membatalkan suara. Klaster topik memakai TF-IDF. | Baca publik. Tindakan tulis memerlukan sesi. |
| Simpan dan Koleksi | Simpan referensi dan buka koleksi atau perbandingan milik akun. | Sesi diperlukan |
| Surat Masukan dan Kartu Fakta | Unduh Surat Masukan (PDF) dari pasal resmi atau perbandingan tersimpan, serta Kartu Fakta (PNG) dari pasal resmi. | Sumber resmi publik. PDF dari perbandingan tersimpan memerlukan sesi pemilik. |
| Uji Draf Sendiri / Bandingkan Draf PDF | Tempel dua versi teks atau pilih PDF dengan lapisan teks. Tinjau perubahan dan catatan risiko sebelum menyimpan. | Antarmuka membuka permintaan masuk. |
| Istilah | Buka glosarium istilah hukum dan istilah yang digunakan Juriscope. | Publik |
| Masuk dan Daftar | Gunakan email dan kata sandi, Google jika dikonfigurasi, atau **Masuk cepat sebagai Juri** jika akun demo tersedia. | Halaman masuk publik |

Kualitas ekstraksi PDF bergantung pada kualitas naskah dan keterbacaan pindaian. Jika hanya sebagian halaman dapat dibaca, periksa catatan kelengkapan dan PDF resmi. Sumber yang sedang gagal diakses dapat membatasi isi pembaca, rantai perubahan, atau kutipan Juris. Jika Gemini gagal, keluaran cadangan bergantung pada teks yang berhasil diperoleh.

## Mencoba aplikasi

1. Buka alamat pada baris **Aplikasi** di atas, lalu pilih **Jelajah**. Cari, misalnya, UU Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik.
2. Buka naskah, pilih pasal dari **Daftar Pasal**, lalu buka **Lihat Perubahan** bila tersedia. Periksa **Perlu Diwaspadai**, rujukan, dan **Dampaknya Buat Saya**.
3. Buka **Diskusi** untuk membaca tanggapan yang sudah terbit. Dari pasal, coba unduh **Surat Masukan (PDF)** atau **Kartu Fakta (PNG)**.
4. Masuk sebagai juri untuk mencoba **Tanya Juris**, menyimpan referensi ke **Koleksi**, membuat draf masukan, atau membuka **Bandingkan Draf PDF**. Pakai dokumen contoh atau teks publik pada akun demo.

### Akun demonstrasi juri

Di halaman **Masuk**, pilih **Masuk cepat sebagai Juri**. Tombol ini membuat sesi akun demo yang ditunjuk oleh `DEMO_LOGIN_EMAIL` di server. Juri tidak perlu mengetik email atau kata sandi. Akun harus ditandai sebagai akun demo dengan peran warga. [Implementasi Masuk cepat](apps/web/src/lib/auth.ts)

## Teknologi

Versi berikut mengikuti deklarasi di [package.json](package.json), [apps/web/package.json](apps/web/package.json), dan [packages/legal-engine/package.json](packages/legal-engine/package.json). Awalan `^` adalah rentang dependensi yang dideklarasikan. [pnpm-lock.yaml](pnpm-lock.yaml) mencatat versi hasil resolusi.

| Bagian | Teknologi dan versi |
| --- | --- |
| Monorepo | pnpm `11.5.0` |
| Web | Next.js `^15.3.1` (App Router), React dan React DOM `^19.1.0`, TypeScript `^5.8.2` |
| Tampilan dan graf | Tailwind CSS `^4.1.4`, GSAP `^3.13.0`, React Flow `^12.6.0`, Lucide React `^0.503.0` |
| Ekstraksi dan ekspor | unpdf `^0.12.1`, React PDF `^4.3.0`, `next/og` dari Next.js |
| OCR ingestion | Tesseract.js `^7.0.0`, data Bahasa Indonesia `^1.0.0`, `@napi-rs/canvas` `^1.2.1` sebagai dependensi pengembangan |
| Basis data | PostgreSQL di Neon, driver Neon `^1.0.0`, Drizzle ORM `^0.43.1`, Drizzle Kit `^0.31.1` |
| Autentikasi dan validasi | Better Auth `^1.2.7`, Zod `^3.24.3` |
| AI generatif | Vercel AI SDK `^4.3.6`, adaptor Google `^1.2.10` |
| Pengujian | Vitest `3.1.1` di web dan `^3.1.1` di legal-engine |
| Deployment | Vercel |

## Arsitektur dan alur data

```mermaid
flowchart LR
    B["Browser"] --> W["Next.js App Router · halaman dan API"]
    W --> C["L1 · cache dalam proses"]
    C --> N["L2 · cache persisten Neon"]
    N -->|Cache miss| D["Pasal.id Discovery · metadata dan URL"]
    D --> P["PDF resmi · peraturan.go.id, BPK, JDIH"]
    P --> E["Ekstraksi PDF · unpdf"]
    O["Ingestion offline · Tesseract OCR"] --> E
    E --> L["legal-engine · parser, diff, risiko, rujukan, TF-IDF"]
    W --> L
    L -->|Naskah dan hasil analisis| C
    L -->|Cuplikan terpilih| G["Gemini · jawaban berbasis sumber"]
    W -->|Riset Tanya Juris| M["Pasal.id MCP"]
    M -->|Kandidat dan cuplikan| W
    W -->|Data akun dan cache penjelasan| N
    G --> W
```

1. **Ekstraksi.** Discovery mengembalikan metadata dan kandidat sumber. Sistem membaca lapisan teks PDF resmi per halaman. Ingestion offline menjalankan OCR Bahasa Indonesia pada halaman pindaian. PDF dengan mayoritas halaman berteks dapat dibuka secara parsial saat beberapa halaman pindaian dilewati. Dokumen yang mayoritas berupa pindaian membutuhkan ingestion.
2. **Struktur dan analisis.** Parser menyusun bab, pasal, ayat, huruf, dan bagian lain seperti lampiran. Elemen tepi berulang seperti kepala halaman, nomor halaman, sambungan teks, dan tanda salinan dipertahankan di pembaca dengan penanda `furniture` dan dikecualikan dari isi analisis. Normalisasi label dan masalah ekstraksi dicatat. Diff, pemeriksaan risiko, ekstraksi rujukan, serta TF-IDF dan *cosine similarity* berjalan di TypeScript.
3. **Cache.** L1 berada di memori proses. L2 di Neon menyimpan naskah gzip per FRBR, yaitu pengenal peraturan dalam katalog, beserta versi parser dan metadata ekstraksi (versi saat ini `official-layout-7`). Cache diff memasukkan pasangan versi, versi parser, dan versi format diff ke kunci. Perbandingan bebas melewati cache diff resmi. Prewarm dapat menandai naskah prioritas sebagai `pinned` agar bertahan ketika cache membersihkan entri lama.
4. **Pembaca.** Muatan awal dibatasi 1.000.000 byte JSON. Naskah hingga 300.000 byte dapat dimuat utuh jika masih muat bersama metadata dan daftar pasal. Teks lanjutan diambil lewat `/api/regulasi/nodes` berdasarkan ID. Jika daftar pasal dan metadata sendiri melampaui anggaran, pembaca mengambil daftar lengkap lewat `view=outline`.
5. **Jawaban berbasis sumber.** Server memilih cuplikan dari pasal, pasangan versi, atau hasil riset Tanya Juris. Gemini menerima konteks itu untuk menyusun jawaban. Server dapat menyajikan ringkasan deterministik ketika sumber tersedia dan model gagal.

Rujukan implementasi: [paket legal-engine](packages/legal-engine), [ekstraksi dan cache dokumen](apps/web/src/lib/official-document), [muatan pembaca awal](apps/web/src/lib/official-document/initial-document.ts), dan [migrasi cache resmi](apps/web/drizzle/0005_official_caches.sql).

```text
juriscope/
├── apps/web/
│   ├── drizzle/                   # Migrasi PostgreSQL
│   ├── public/                    # Font dan aset
│   ├── scripts/                   # Seed juri, ingestion OCR, prewarm, dan audit
│   └── src/
│       ├── app/                    # Halaman Next.js dan app/api/
│       ├── components/             # Pembaca, diskusi, asisten, dan UI lain
│       ├── db/                     # Koneksi dan skema Drizzle
│       └── lib/                    # Cache, integrasi, dan layanan aplikasi
├── packages/legal-engine/
│   ├── src/                       # Analisis hukum deterministik
│   └── __tests__/                 # Unit test
├── data/seed-regulations/         # Data contoh ITE, UMKM, dan ketenagakerjaan
├── .env.example
├── pnpm-workspace.yaml
├── PRD.md
├── DESIGN.md
├── AGENTS.md
└── CHANGELOG_DOCS.md
```

## Penggunaan AI

| Fitur | Masukan dan keluaran | Konfigurasi |
| --- | --- | --- |
| Dampaknya Buat Saya | Teks unit yang dipilih, versi lawan bila ada, dan persona. Menghasilkan penjelasan dengan sumber. Cache penjelasan memakai identitas konteks dan persona. | `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` |
| Tanya Juris | Pertanyaan dan cuplikan terpilih dari konteks pasal, perbandingan, cache naskah resmi, atau riset Pasal.id. Menghasilkan jawaban dan kutipan beranchor. | Variabel Gemini, serta `PASAL_MCP_TOKEN` dengan cadangan `PASAL_ID_TOKEN` |
| Perapi Aspirasi (Aspirasi Polisher) | Draf masukan dan konteks pasal terkait. Hasil AI atau draf berformat sederhana dikembalikan untuk ditinjau sebelum diterbitkan. | Variabel Gemini |
| Legal-engine | Parser, diff, penanda risiko, graf rujukan, pencocokan topik, dan klaster komentar. Seluruhnya berjalan dengan algoritme TypeScript. | Tanpa model generatif |

**AI dalam pengembangan.** Tim menggunakan OpenAI Codex, Claude, dan Antigravity/Gemini untuk membantu implementasi, review, pengujian, dan dokumentasi. Tim mengambil keputusan dan meninjau hasilnya. Jejak pekerjaan agen tersedia dalam [riwayat repositori](https://github.com/litelmurpi/juriscope/commits) dan [catatan dokumen](CHANGELOG_DOCS.md).

**Batas data.** Penjelasan berfokus pada pasal yang dipilih. Tanya Juris menjawab berdasarkan cuplikan yang berhasil dikumpulkan. Cakupan dan keberlakuan peraturan perlu diperiksa pada naskah resmi. Keluaran Gemini dan penanda otomatis adalah bahan baca awal. Perapi menerima teks yang pengguna kirim. Gunakan teks publik saat mencoba fitur AI dengan akun demo.

<details>
<summary>Ketahanan Tanya Juris</summary>

- Pertanyaan dengan nomor dan tahun lengkap dapat memakai cache naskah resmi tanpa MCP atau perencanaan kueri Gemini. Pemilihan sumber memakai TF-IDF, juga pada lampiran, serta mempertahankan identitas pasal dan konteks induknya. Penjelasan pasal dipisahkan dari teks normatif.
- Untuk pertanyaan lanjutan yang merujuk pembahasan sebelumnya, pencarian dapat mewarisi rujukan publik dari maksimal empat pertanyaan terakhir. Identitas atau kronologi pribadi tidak diwariskan ke kueri pencarian. Jika dua aturan disebut dan tersedia di cache, sumber dibagi di antara keduanya.
- Sapaan singkat dijawab langsung. Untuk pertanyaan topik, jalur cadangan menyusun kueri dari daftar topik hukum dan rujukan publik yang dikenali. Pembaca MCP menerima identitas pasal melalui `label` maupun `pasal_number`. Kegagalan menyiapkan pencarian dibedakan dari pencarian yang tidak menemukan sumber.
- Jalur riset umum memakai model yang dapat dikonfigurasi, mencoba ulang kegagalan sementara paling banyak sekali per model, dan beralih langsung ketika menerima 429. Jika Gemini gagal dan teks tersedia, aplikasi menampilkan ringkasan sumber dengan kutipan. Jika sumber gagal, jawaban menyatakan keterbatasan cakupan.
- Gangguan sementara saat membaca sesi dicoba ulang sekali. Penulisan pesan tidak diputar ulang otomatis. Gangguan penyimpanan mengembalikan `503 storage_unavailable`. Respons cadangan AI tetap dapat mengembalikan `200`, sehingga pengujian perlu memeriksa isi dan kutipan selain status HTTP.

[Logika riset dan pemilihan sumber](apps/web/src/lib/workspace/chat-research.ts) · [Handler pesan](apps/web/src/app/api/chat/sessions/%5Bid%5D/messages/route.ts)

</details>

## Integrasi API dan layanan

<details>
<summary>Pasal.id Discovery API dan MCP</summary>

- Discovery memakai `GET https://pasal.id/api/v1/search` dan `GET https://pasal.id/api/v1/laws/<FRBR>` untuk pencarian, metadata, dan informasi sumber. Server menambahkan bearer token ketika `PASAL_ID_TOKEN` tersedia. [Klien Discovery](apps/web/src/lib/pasal-id.ts)
- Tanya Juris mengirim JSON-RPC ke `POST https://mcp.pasal.id/mcp`. Implementasi memakai `initialize`, `notifications/initialized`, dan `tools/call` untuk `search_legal`, `get_law_context`, dan `read_law`. Kredensial berasal dari `PASAL_MCP_TOKEN`, dengan `PASAL_ID_TOKEN` sebagai cadangan. [Klien MCP](apps/web/src/lib/workspace/chat-research.ts)

</details>

<details>
<summary>PDF resmi</summary>

Server mengambil PDF melalui URL sumber yang diperoleh dari metadata dan kandidat sumber yang diketahui, termasuk peraturan.go.id, peraturan.bpk.go.id, dan JDIH. Pembaca menawarkan tautan sumber dan mencatat kegagalan seperti PDF tidak dapat dijangkau, sumber bukan berkas PDF, kebutuhan OCR, atau batas ekstraksi publik. Pasangan diff memeriksa bahwa URL PDF yang disertakan cocok dengan kandidat sumber FRBR terkait. [Ekstraksi](apps/web/src/lib/official-document/extract.ts) · [Handler diff](apps/web/src/app/api/regulasi/diff/route.ts)

</details>

<details>
<summary>Gemini melalui Vercel AI SDK</summary>

Panggilan model dibuat di server dengan adaptor `@ai-sdk/google`. Model utama dan cadangan dapat dikonfigurasi. Server membentuk prompt dengan cuplikan sumber untuk penjelasan dan chat, memvalidasi keluaran terstruktur, serta menyiapkan keluaran cadangan sesuai fitur. [Integrasi AI](apps/web/src/lib/ai.ts)

</details>

<details>
<summary>Better Auth</summary>

Better Auth menangani daftar dan masuk lewat email, Google OAuth saat dikonfigurasi, serta sesi cookie melalui `/api/auth/[...all]`. Jalur demo yang ditambahkan aplikasi adalah `POST /api/auth/sign-in/demo`. [Konfigurasi autentikasi](apps/web/src/lib/auth.ts) · [Handler autentikasi](apps/web/src/app/api/auth/%5B...all%5D/route.ts)

</details>

<details>
<summary>Neon, Drizzle, dan Vercel</summary>

Neon menyimpan akun, sesi, partisipasi, koleksi, hasil perbandingan, sesi chat, dan cache. Drizzle mendefinisikan skema dan migrasi PostgreSQL. Vercel merupakan target deployment App Router. Handler naskah, diff, dan pesan chat mengatur `maxDuration = 120` untuk konfigurasi dengan Fluid Compute sebagaimana dijelaskan dalam PRD. OCR dijalankan melalui skrip ingestion. [Koneksi basis data](apps/web/src/db/index.ts) · [Migrasi](apps/web/drizzle) · [PRD](PRD.md)

</details>

## API aplikasi

<details>
<summary>Daftar endpoint, akses, dan status</summary>

Daftar ini mengikuti [route handlers](apps/web/src/app/api) dan [kontrak Zod](apps/web/src/lib/workspace/contract.ts). Path dalam tabel memakai awalan `/api`.

| Metode dan path | Akses | Fungsi |
| --- | --- | --- |
| `GET /discovery/search` | Publik | Pencarian katalog berdasarkan `q` dan `limit`. |
| `GET /regulasi/nodes` | Publik | Ambil bagian naskah melalui `frbr` dan `ids`, atau daftar pasal lengkap melalui `view=outline`. |
| `GET /regulasi/diff` | Publik | Temukan rantai dengan `discover` atau bandingkan `before` dan `after`. |
| `POST /ai/explain` | Publik | Penjelasan unit atau perubahan pasal untuk persona. |
| `POST /ai/polish` | Sesi | Rapikan draf sebelum pengguna menerbitkannya. |
| `GET /comments` | Publik | Ambil komentar terbit dan klaster untuk `target`. |
| `POST /comments` | Sesi | Buat draf masukan. |
| `PATCH, DELETE /comments/[id]` | Pemilik | Sunting atau hapus draf. |
| `POST /comments/[id]/publish` | Pemilik | Terbitkan draf dengan `confirm: true`. |
| `POST /comments/[id]/upvote` | Sesi | Tambah atau batalkan suara pada komentar terbit. |
| `GET /activity` | Sesi | Baca aktivitas akun. |
| `GET, POST /collection` | Sesi | Ambil atau tambah item koleksi akun. |
| `DELETE /collection/[id]` | Pemilik | Hapus item koleksi. |
| `POST /uploads` | Sesi | Simpan dokumen hasil ekstraksi ke akun. |
| `GET /uploads/[id]` | Pemilik | Buka dokumen yang disimpan. |
| `POST /sandbox/analyze` | Publik | Analisis teks atau PDF tanpa menyimpan hasil. Batas PDF 4 MiB per berkas dan teks 50.000 karakter per sisi. |
| `GET, POST /comparisons` | Sesi | Daftar dan simpan perbandingan akun. |
| `GET, PATCH, DELETE /comparisons/[id]` | Pemilik | Buka, sunting metadata, atau hapus perbandingan. |
| `POST /chat/sessions` | Sesi | Buat sesi riset umum atau berdasarkan konteks. |
| `GET, PATCH, DELETE /chat/sessions/[id]` | Pemilik | Buka sesi, ubah judul, atau hapus sesi. |
| `POST /chat/sessions/[id]/messages` | Pemilik | Simpan pertanyaan dan jawaban beserta sitasi. |
| `GET /export/rdpu`, `GET /export/rdpu/pdf` | Publik untuk target pasal. Sesi pemilik untuk `comparisonId`. | Ambil data surat atau unduh PDF. |
| `GET /og/fact-card` | Publik | Unduh kartu fakta PNG dari pasal resmi. |
| `GET, POST /auth/[...all]` | Menurut aksi Better Auth | Handler autentikasi dan sesi. |

Pada API ruang kerja, `400 invalid_request` menandai permintaan tidak valid, `401 auth_required` berarti sesi diperlukan, `404 not_found` berarti ID tidak tersedia untuk akun, dan `503 storage_unavailable` berarti penyimpanan tak dapat dipakai. Mutasi tertentu dapat mengembalikan `429 rate_limited`. Analisis dua versi identik dapat mengembalikan `200` dengan `noChanges: true`. Endpoint dokumen resmi memiliki kode alasan sumber seperti `needs-ingestion` dan `scanned-needs-ocr`. [Kontrak API dan status](PRD.md)

</details>

## Instalasi lokal

Gunakan Node.js 22 versi 22.15 atau lebih baru untuk skrip ingestion dan prewarm, sesuai jalur Node.js 22 di [workflow CI](.github/workflows/pr-check.yml) dan pnpm 11.5.0.

```bash
git clone https://github.com/litelmurpi/juriscope.git
cd juriscope
pnpm install
cp .env.example apps/web/.env.local
```

<details>
<summary>Variabel lingkungan</summary>

Isi variabel server di `apps/web/.env.local` sesuai fitur yang akan dicoba. Gunakan [.env.example](.env.example) sebagai acuan.

| Variabel | Kegunaan |
| --- | --- |
| `DATABASE_URL` | Koneksi Neon untuk data akun, cache, dan migrasi. Pakai URL direct Neon saat menjalankan migrasi. |
| `OFFICIAL_CACHE_MAX_MB` | Anggaran cache naskah resmi di PostgreSQL. Nilai bawaan 200 MiB. |
| `BETTER_AUTH_SECRET` | Rahasia autentikasi server. |
| `BETTER_AUTH_URL` | Alamat asal aplikasi, misalnya `http://localhost:3000` untuk pengembangan. Samakan dengan port server yang berjalan. |
| `DEMO_LOGIN_EMAIL` | Email akun demo yang ditandai di basis data. |
| `DEV_SEED_ALLOW_REMOTE` | Setel ke `1` saat sengaja menyiapkan akun demo di basis data nonlokal melalui skrip seed. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Konfigurasi opsional untuk masuk melalui Google. |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Kunci server untuk Gemini. |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | Model utama dan cadangan. Contoh repo memberi `gemini-3.5-flash-lite` dan `gemini-3.1-flash-lite`. |
| `PASAL_ID_TOKEN` | Token opsional server untuk Discovery API. Juga menjadi cadangan token MCP. |
| `PASAL_MCP_TOKEN` | Token khusus MCP untuk riset Tanya Juris. |

Skrip seed juga membaca `DEV_SEED_EMAIL` dan `DEV_SEED_PASSWORD`. Isi untuk sesi terminal atau konfigurasi lokal privat saat menjalankan skrip. [Skrip seed](apps/web/scripts/seed-dev-user.mjs)

</details>

Setelah mengisi variabel lingkungan, jalankan migrasi dan server pengembangan.

```bash
pnpm --filter web db:migrate
pnpm dev
```

Dari terminal lain, saat server berjalan:

- Untuk menyiapkan tombol demo, tetapkan nilai privat `DEV_SEED_EMAIL` dan `DEV_SEED_PASSWORD`, samakan `DEMO_LOGIN_EMAIL` dengan email seed, lalu jalankan `pnpm --filter web db:seed-dev`. Seed ke basis data jarak jauh juga memerlukan `DEV_SEED_ALLOW_REMOTE=1`.
- Jalankan `pnpm --filter web db:prewarm` untuk meminta penjelasan pasal dan persona yang ditentukan skrip. [Prewarm AI](apps/web/scripts/prewarm-ai.mjs)
- Siapkan naskah prioritas untuk pembaca dan Tanya Juris dengan perintah berikut. Untuk sekaligus menyiapkan diff, jalankan prewarm tanpa `--no-diff`. Skrip memberi status keluar gagal jika pengambilan atau ekstraksi target gagal. [Prewarm regulasi](apps/web/scripts/prewarm-regulations.mjs)

```bash
pnpm --filter web db:prewarm-regulations --no-diff akn/id/act/uu/2019/15 akn/id/act/uu/2008/11 akn/id/act/uu/2003/13 akn/id/act/pp/2021/7
```

Untuk ingestion PDF tertentu, jalankan `pnpm --filter web ingest:regulations <frbr>`. Skrip mendukung `--pin` untuk menahan dokumen di cache, `--local` untuk cache pengembangan, dan `--dry-run` untuk memeriksa ekstraksi tanpa menulis cache. [Ingestion regulasi](apps/web/scripts/ingest-regulations.mjs)

## Build dan deployment

Jalankan `pnpm build` dari root untuk menjalankan build paket web. Untuk menjalankan hasil build secara lokal, gunakan `pnpm --filter web start`.

Untuk Vercel, gunakan aplikasi `apps/web` dalam monorepo dan sediakan variabel lingkungan server sesuai fitur yang diaktifkan. Gunakan alamat deployment pada `BETTER_AUTH_URL` dan jalankan migrasi terhadap basis data target. Ingestion dan prewarm dapat dijalankan dari checkout dengan konfigurasi server yang mengarah ke basis data target. [Konfigurasi Next.js](apps/web/next.config.ts) · [Batas deployment dalam PRD](PRD.md)

## Pengujian

| Perintah | Cakupan |
| --- | --- |
| `pnpm test` | Unit test legal-engine dan web. |
| `pnpm --filter @juriscope/legal-engine test` | Parser dan dokumen resmi, diff, risiko, rujukan, dan NLP deterministik. [Tes legal-engine](packages/legal-engine/__tests__) |
| `pnpm typecheck` | TypeScript di paket monorepo. |
| `pnpm --filter web build` | Build aplikasi web untuk produksi. |

Skrip berikut menguji server lokal yang sudah berjalan. Siapkan akun demo untuk skenario autentikasi dan pastikan konteks basis data uji sesuai sebelum menjalankan alur partisipasi.

```bash
node apps/web/src/lib/workspace/api-smoke.mjs http://localhost:3000
node apps/web/src/lib/workspace/participation-smoke.mjs http://localhost:3000
node apps/web/src/lib/export/export-smoke.mjs http://localhost:3000
```

Untuk mengaudit hasil ekstraksi yang tersimpan di Neon, jalankan perintah berikut dari `apps/web`. Laporan mencakup kelengkapan, penanda anomali, dan sampel diff. [Skrip audit ekstraksi](apps/web/scripts/audit-extraction-quality.mjs)

```bash
node --disable-warning=ExperimentalWarning --env-file-if-exists=.env.local scripts/audit-extraction-quality.mjs
```

## Keamanan dan privasi

- Server menangani rahasia autentikasi dan token layanan. Simpan nilainya di variabel lingkungan server dan jauhkan dari Git.
- API ruang kerja memeriksa sesi dan kepemilikan untuk koleksi, unggahan, perbandingan, dan obrolan. `/api/sandbox/analyze` memproses input tanpa menyimpannya. Penyimpanan membutuhkan aksi terpisah.
- Draf komentar hanya tersedia bagi pemilik. Publikasi membutuhkan konfirmasi. Komentar terbit dapat dibaca publik dan suara dicatat per akun.
- Tanya Juris menyimpan pertanyaan dan jawaban pada sesi akun. Pencarian MCP menerima kueri hukum, sedangkan Gemini menerima konteks untuk menyusun jawaban. Log status chat mencatat tahap, model, durasi, dan penggunaan cache tanpa isi pertanyaan, SQL, cookie, atau kunci API.
- Akun juri dapat dipakai bersama. Gunakan masukan dan PDF contoh yang layak dilihat pengguna akun tersebut.

[Middleware ruang kerja](apps/web/src/lib/workspace/http.ts) · [Penyimpanan dan kepemilikan](apps/web/src/lib/workspace/storage.ts) · [Partisipasi](apps/web/src/lib/workspace/participation.ts)

## Atribusi

- **Sumber regulasi.** [Pasal.id](https://pasal.id/) untuk metadata dan penelusuran. PDF diperoleh dari sumber seperti [peraturan.go.id](https://peraturan.go.id/), [Database Peraturan BPK](https://peraturan.bpk.go.id/), dan [JDIHN](https://jdihn.go.id/). Tautan dokumen spesifik tersedia pada pembaca.
- **Desain dan aset.** Art direction proyek menggunakan referensi *Cairn Agents Landing* (palet Ember) sebagaimana dicatat di [DESIGN.md](DESIGN.md). Kredit foto, termasuk Kompaspedia dan Wikimedia Commons, tercantum di [halaman Tentang (`/about`)](apps/web/src/app/%28marketing%29/about/page.tsx).
- **Font.** Newsreader dan Instrument Sans disajikan dari berkas lokal. Lihat [lisensi Newsreader](apps/web/public/fonts/newsreader-OFL.txt) dan [lisensi Instrument Sans](apps/web/public/fonts/instrumentsans-OFL.txt).
- **Pustaka dan layanan.** Next.js, React, Tailwind CSS, GSAP, React Flow, Lucide, unpdf, Tesseract.js, React PDF, Better Auth, Drizzle, Zod, Vitest, Vercel AI SDK, Google Gemini, Neon, dan Vercel. [Manifest web](apps/web/package.json)

## Dokumentasi proyek

- [PRD.md](PRD.md) untuk cakupan produk, skema, dan kontrak API.
- [DESIGN.md](DESIGN.md) untuk desain dan tipografi.
- [AGENTS.md](AGENTS.md) untuk standar kerja tim.
- [CHANGELOG_DOCS.md](CHANGELOG_DOCS.md) untuk riwayat dokumen.
