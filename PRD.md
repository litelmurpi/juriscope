# Product Requirements Document (PRD): Juriscope

| Metadata Dokumen | Keterangan |
| :--- | :--- |
| **Nama Produk** | **Juriscope** |
| **Kompetisi** | Web Application Competition TECHCOMFEST 2027 (UKM PCC Polines) |
| **Sub-Tema** | Sub-Tema 1 — *Smart Governance & Public Service* |
| **Relevansi SDGs** | **SDG 16** (*Peace, Justice, and Strong Institutions* — Target 16.6 & 16.7) |
| **Landasan Kontekstual** | Putusan MK No. 91/PUU-XVIII/2020 (*Meaningful Participation*) & UU No. 13/2022 |
| **Versi PRD** | v1.18 (Muatan Awal Pembaca) |
| **Tanggal Pembaruan** | 18 Desember 2026 |
| **Target Rilis / Pengumpulan** | 18 Desember 2026 pukul 23.59 WIB *(15 hari efektif)* |
| **Tech Stack** | pnpm Monorepo + Next.js (App Router) + TypeScript + Tailwind CSS + Drizzle ORM + PostgreSQL (Neon) + Better Auth + Vercel |
| **Tim** | 3 Orang |

---

## 1. Visi Produk & Tujuan Kompetisi

### 1.1 Pernyataan Masalah
Masyarakat Indonesia menghadapi kesenjangan akses terhadap rancangan peraturan perundang-undangan (RUU/Perda):
1. Draf revisi diterbitkan dalam format PDF ratusan halaman tanpa tampilan perbandingan langsung dengan aturan lama.
2. Perubahan kata kunci krusial (misalnya `wajib` menjadi `dapat`) sering luput dari pengawasan publik hingga aturan disahkan.
3. Masukan warga di media sosial tidak terstruktur sehingga tidak memenuhi syarat formil *Meaningful Participation* (Putusan MK No. 91/PUU-XVIII/2020 & UU No. 13/2022).

### 1.2 Tujuan Produk
Menyediakan ruang kerja web *Visual Legislative Diff* berbasis **Arsitektur Hybrid** (*Deterministic Legal Engine + Grounded Generative AI API*) yang memungkinkan warga, akademisi, dan jurnalis memahami perubahan pasal dalam hitungan menit, mendeteksi risiko pasal karet serta konflik rujukan, dan menghasilkan dokumen aspirasi standar RDPU.

### 1.3 Metrik Keberhasilan (Selaras Bobot Penilaian Rulebook)
- **Fungsionalitas & Kinerja (30%):** Tautan publik Vercel bebas *error* fatal, halaman utama dan studi kasus terbuka `< 1,5 detik`, seluruh alur inti (*Diff, Risk Scanner, Graph, Persona AI, Export PDF/PNG, Sandbox*) berjalan mulus di desktop maupun seluler.
- **Kesesuaian Tema & Solusi (25%):** Selaras langsung dengan SDG 16 (Target 16.6 & 16.7) dan alur partisipasi publik Indonesia.
- **Desain UI/UX (25%):** Navigasi intuitif tanpa paksaan registrasi (*zero-friction judging*), keterbacaan teks hukum tinggi, dan estetika *Civic Editorial*.
- **Demo Video (20%):** Alur *end-to-end* dari masalah PDF hingga ekspor Kertas Posisi RDPU dapat didemonstrasikan secara runtut dalam 3 menit.

---

## 2. Batasan Cakupan (*Scope & Non-Goals* untuk Sprint 16 Hari)

### 2.1 Termasuk dalam Cakupan (MVP)
- Katalog regulasi dengan **3 studi kasus regulasi Indonesia terkurasi** (*pre-loaded* + *AI cache*):
  1. Perbandingan Revisi **UU ITE** (pasal pencemaran nama baik & transaksi elektronik).
  2. Perbandingan Draf **Perda Retribusi & Penataan Ruang/UMKM**.
  3. Perbandingan Aturan **Perlindungan Pekerja Digital / Ketenagakerjaan**.
- Mesin *Deterministic Legal Engine* (`parser`, `word-level diff`, `risk scanner`, `citation graph`, dan `nlp-matcher` berbasis TF-IDF + *Cosine Similarity*) + *unit test*.
- Antarmuka *3-Pane Diff Workspace* (*Split View* & *Unified View*, filter perubahan/risiko, navigasi pohon Bab/Pasal).
- *Grounded Generative AI Layer* (via API): Simulator *"Dampaknya Buat Saya"* (4 persona) & *Civic Aspirasi Polisher*.
- Partisipasi publik *inline* per pasal (`Dukung`, `Usul Revisi`, `Tolak`, *upvote*, dan ringkasan konsensus).
- Generator **PDF Kertas Posisi RDPU** dan **PNG Shareable Fact-Card**.
- Mode **Sandbox "Uji Draf Sendiri"** (input teks langsung atau unggah PDF teks + tombol 1-klik sampel).

### 2.2 Di Luar Cakupan (*Non-Goals* MVP)
- Melatih (*training*) model AI/ML sendiri dari nol — lapisan AI cukup menggunakan **integrasi Generative AI API** yang di-*ground* dengan hasil dari *Deterministic Legal Engine*.
- Integrasi *scraping* otomatis *real-time* ke situs JDIH/DPR (berisiko *timeout* atau struktur HTML berubah saat dinilai juri).
- OCR untuk PDF hasil *scan* gambar (fokus pada PDF berbasis teks/digital dan input teks langsung).
- Sistem verifikasi identitas kependudukan (KTP/NIK) — cukup autentikasi ringan (*Google/Email* + tombol *1-Klik Penguji Demo*) khusus untuk fitur komentar dan *vote*.
- *Multi-user real-time collaborative editing*.

---

## 3. Pengguna Sasaran & Persona

1. **Dewan Juri Techcomfest *(Pengguna Prioritas Evaluasi)*:** Ingin langsung menguji fitur inti dalam <3 menit tanpa terhambat halaman login. Membutuhkan data nyata, respons cepat, dan bukti kecanggihan teknis pada *Sandbox*.
2. **Warga Umum / Mahasiswa / Pekerja / UMKM *(Pengguna Akhir)*:** Ingin cepat memahami apakah sebuah aturan baru merugikan atau menguntungkan dirinya tanpa membaca ratusan halaman.
3. **Jurnalis / Aktivis / BEM / Asosiasi *(Pengguna Lanjutan)*:** Membutuhkan deteksi pasal berisiko, peta rujukan antar-pasal, dan ekspor dokumen Kertas Posisi RDPU yang rapi.

---

## 4. Kebutuhan Fungsional (*Functional Requirements*)

### FR-01: Katalog Regulasi & Halaman Utama (*Zero-Friction Entry*)
- **FR-01.1:** Halaman utama langsung menampilkan ringkasan nilai produk (*hero section* ringkas), statistik cepat temuan perubahan, dan daftar 3 studi kasus regulasi siap buka tanpa *login wall*.
- **FR-01.2:** Setiap kartu regulasi menampilkan judul, kategori (*Nasional/Daerah*), status (*Rancangan/Berlaku*), jumlah pasal berubah, dan jumlah pasal berisiko tinggi.
- **FR-01.3:** Tersedia tombol pintas langsung menuju **Sandbox Uji Draf Sendiri**.

### FR-02: Mesin Parser & *Visual Legislative Diff* (Non-AI)
- **FR-02.1:** Sistem memecah teks regulasi Indonesia mengikuti hierarki standar (`BAB → Bagian → Pasal → Ayat → Huruf`) dengan mempertahankan nomor identitas tiap unit.
- **FR-02.2:** Mendukung dua mode tampilan: **Split View** (Lama di kiri, Baru di kanan) dan **Unified View** (gabungan baris merah/hijau).
- **FR-02.3:** Penyorotan perubahan hingga tingkat kata/frasa: penambahan (hijau), penghapusan (merah coret), dan pasal baru/dihapus utuh.
- **FR-02.4:** Panel navigasi kiri (*Legal Outline Tree*) menyediakan filter: `Semua Pasal`, `Hanya Berubah`, dan `Risiko Tinggi`.

### FR-03: *Rule-Based Risk & Pasal Karet Scanner* (Non-AI)
- **FR-03.1:** Mendeteksi otomatis pergeseran kata modal hukum pada teks yang berubah (misal `wajib → dapat`, `harus → dimungkinkan`, `dilarang → dikecualikan`).
- **FR-03.2:** Mendeteksi frasa multitafsir (*pasal karet*) seperti *"sebagaimana mestinya"*, *"pihak tertentu"*, *"kepentingan umum"*, atau delegasi penuh ke aturan turunan tanpa batas waktu.
- **FR-03.3:** Mendeteksi perubahan angka sanksi, denda, tarif retribusi, atau masa pidana.
- **FR-03.4:** Menampilkan *badge* tingkat keparahan (`Rendah`, `Sedang`, `Kritis`) beserta daftar alasan aturan yang terpicu (*explainable rule triggers*).

### FR-04: *Interactive Citation & Topic Similarity Graph* (Non-AI)
- **FR-04.1:** Mengekstrak rujukan internal (misal *"Pasal 27 ayat (3)"*) dan rujukan eksternal (misal *"UU No. 11 Tahun 2008"*) menggunakan parser pola regulasi.
- **FR-04.2:** Menggunakan modul **`nlp-matcher` (TF-IDF + *Cosine Similarity* Bahasa Indonesia)** untuk mendeteksi keterkaitan topik antar-pasal yang tidak saling menyebut nomor pasal secara eksplisit.
- **FR-04.3:** Merender graf interaktif (zoom, pan, klik node) dengan dua jenis relasi: **Garis Solid** (*Rujukan Eksplisit*) dan **Garis Putus-Putus** (*Kemiripan Substansi / Potensi Tumpang Tindih*).
- **FR-04.4:** Ketika pengguna memilih satu pasal di *Diff Viewer*, node terkait pada graf ikut tersorot (*ripple highlight*) untuk menunjukkan pasal lain yang terdampak oleh perubahan tersebut.

### FR-05: *Grounded Generative AI Layer* (Dampak Persona & Perapi Aspirasi)
- **FR-05.1:** Pada panel kanan, pengguna dapat memilih 1 dari 4 persona (`Warga Umum`, `Mahasiswa`, `Pekerja / Gig Worker`, `Pelaku UMKM`).
- **FR-05.2:** Generative AI API menghasilkan penjelasan berformat JSON terstruktur (*Inti Perubahan*, *Dampak bagi Persona*, *Hal yang Perlu Diwaspadai*, dan *Kutipan Bukti Pasal*) dengan konteks terkunci **hanya** pada teks pasal lama dan baru yang sedang dibuka.
- **FR-05.3:** Hasil penjelasan AI untuk 3 studi kasus utama disimpan di *cache* PostgreSQL (Neon) agar termuat instan dan tetap berfungsi meski kuota API eksternal penuh (*graceful fallback*).
- **FR-05.4:** Fitur **AI Aspirasi Polisher** mengubah draf keluhan berbahasa santai menjadi kalimat masukan resmi RDPU dalam 1 klik, dengan pratinjau yang dapat disunting sebelum dikirim.

### FR-06: Partisipasi Publik *Inline* & Ekspor Dokumen Nyata
- **FR-06.1:** Pengguna dapat membuka utas komentar pada setiap pasal, memilih sikap (`Dukung`, `Usul Revisi`, `Tolak`), mengisi komentar serta usulan redaksi alternatif, dan melakukan *upvote*.
- **FR-06.2:** **Hybrid Auth untuk Partisipasi (`Better Auth`):** Membaca regulasi, melihat *diff*, simulasi persona AI, *Sandbox*, dan ekspor PDF/PNG tetap **100% tanpa login**. Aksi menulis komentar dan *upvote* memerlukan sesi login melalui Google, email, atau tombol **Masuk cepat sebagai Juri**. Tombol tersebut membuka sesi pada satu akun penguji bersama yang sudah tersedia, ditandai `is_demo = true` dan dikonfigurasi lewat `DEMO_LOGIN_EMAIL` di server. Akun penguji memiliki hak akses warga. Jika akun belum tersedia atau konfigurasi kosong, endpoint mengembalikan HTTP 503 dengan kode `demo_unavailable`. Partisipasi memakai proteksi *1 akun = 1 vote* dan filter kata kasar/SARA/spam.
- **FR-06.3:** **Klasterisasi Aspirasi Otomatis (`nlp-matcher`):** Mengelompokkan komentar warga yang memiliki kemiripan isu (berbasis TF-IDF + *Cosine Similarity*) menjadi ringkasan klaster topik pada tiap pasal tanpa membebani kuota Generative AI API.
- **FR-06.4:** **Export Kertas Posisi RDPU (PDF):** Mengunduh dokumen PDF terformat rapi berisi ringkasan regulasi, daftar pasal prioritas, perbandingan teks *Before/After*, klaster masukan publik, dan usulan redaksi menggunakan **`@react-pdf/renderer`** (tanpa *headless browser*).
- **FR-06.5:** **Shareable Fact-Card (PNG):** Mengunduh kartu gambar ringkas untuk 1 pasal tertentu yang menampilkan perbandingan singkat, tipografi resmi (`Newsreader` & `Instrument Sans`), dan tautan sumber resmi menggunakan **`next/og` (`ImageResponse`)**.

### FR-07: *Sandbox* "Uji Draf Sendiri"
- **FR-07.1:** Menyediakan dua area input (Teks/PDF Versi Lama dan Teks/PDF Versi Baru) dengan ekstraksi teks berbasis **`unpdf`** dan batas ukuran aman (**maksimal 4 MB** / 50.000 karakter agar aman di bawah *hard limit* payload `4.5 MB` Vercel Serverless).
- **FR-07.2:** Menyediakan tombol **"Muat Contoh Cepat"** agar penguji dapat mencoba *live parsing, diff, risk scanner,* dan *graph* dalam 1 klik.

---

## 5. Kebutuhan Non-Fungsional (*Non-Functional Requirements*)

1. **Performa & Ketersediaan:**
   - *First Contentful Paint* `< 1,5 detik` pada koneksi standar.
   - Proses *parsing* dan *diff* untuk dokumen hingga 100 pasal selesai `< 500 ms`.
2. **Keamanan & Privasi (Kepatuhan Rulebook AI):**
   - *API Key* AI hanya disimpan di sisi server (*environment variable* Vercel), tidak pernah terekspos ke klien.
   - Input teks pengguna pada *Sandbox* tidak dicatat secara permanen ke publik tanpa persetujuan.
   - Selalu menyertakan *disclaimer* bahwa ringkasan AI bersifat bantu-paham dan bukan nasihat hukum mengikat.
3. **Responsivitas & Aksesibilitas:**
   - Tata letak adaptif: *3-Pane Workspace* pada desktop (`>= 1024px`) dan navigasi tab terpadu (*Outline | Diff | Analisis & Graf*) pada tablet/seluler (`< 1024px`).
   - Kontras warna memenuhi standar WCAG AA agar teks hukum nyaman dibaca.
4. **Prinsip UI/UX Ramah Semua Kalangan (*Citizen-First UX*):**
   - **Bahasa Antarmuka Non-Teknis:** Menghindari jargon teknis di label tombol utama (misalnya *Visual Diff* → **"Lihat Perubahan"**, *Risk Severity* → **"Perlu Diwaspadai"**, *Persona Simulator* → **"Dampaknya Buat Saya"**, *Export RDPU* → **"Unduh Surat Masukan (PDF)"**).
   - ***Progressive Disclosure*:** Menyajikan ringkasan paling mudah dicerna terlebih dahulu (label warna perubahan, skor risiko, dan penjelasan 2 kalimat), sementara detail graf keterkaitan dan *Sandbox* tersedia pada tab lanjutan agar tidak membanjiri pengguna awam.
   - **Keterbacaan Seluler:** Pada layar kecil, *Split View* otomatis beralih ke *Unified View* vertikal yang lega dan mudah digulir.

### 5.5 Matriks *Tech Stack* & *Library* Terkunci (*Serverless-Safe*)
Seluruh anggota tim wajib menggunakan paket yang telah dikunci berikut agar kompatibel penuh dengan batas *bundle* dan *runtime* Vercel:

| Lapisan | Paket / Teknologi Terkunci | Alasan Teknis |
| :--- | :--- | :--- |
| **Monorepo & Package Manager** | **`pnpm workspaces`** (`apps/web`, `packages/legal-engine`) | Resolusi paket internal cepat; `transpilePackages: ["@juriscope/legal-engine"]` di `next.config.ts`. |
| **UI, Desain & Graf** | `Next.js (App Router)`, `Tailwind CSS`, `shadcn/ui primitives`, `GSAP`, `@xyflow/react` | Mengacu pada [DESIGN.md](DESIGN.md) v2.1 (*Ember Window*, font lokal `Newsreader` + `Instrument Sans` + `JetBrains Mono`). |
| **Database & ORM** | `PostgreSQL (Neon)` + **`Drizzle ORM`** + **`@neondatabase/serverless`** | Driver HTTP/WebSocket ringan dengan *cold-start* minimal di Vercel Serverless. |
| **Autentikasi** | **`Better Auth`** (Google OAuth + Email + *1-Click Demo Session*) | Mendukung penuh skema Drizzle serta pembuatan sesi instan penguji (`is_demo = true`) dalam 1 klik. |
| **Grounded AI** | **`Vercel AI SDK`** (`ai` + `@ai-sdk/google` Gemini 3.5 Flash-Lite) + **`Zod`** | Keluaran `generateObject` divalidasi terhadap skema sebelum disimpan. |
| **PNG Fact-Card** | **`next/og`** (`ImageResponse` / Satori) | Merender kartu PNG tajam `< 300 ms` dengan font lokal tanpa ketergantungan Chromium/`Puppeteer`. |
| **PDF Surat Masukan RDPU** | **`@react-pdf/renderer`** | Menghasilkan dokumen PDF multi-halaman murni JS/React tanpa *headless browser*. |
| **Parser PDF Sandbox** | **`unpdf`** (batas berkas **`<= 4 MB`**) | Bebas dependensi native `canvas` dan patuh pada batas *request body* `4.5 MB` Vercel Serverless. |
| **Rate Limit Komentar** | *Sliding-window query* pada `COMMENTS.created_at` di Neon | Mencegah spam tanpa perlu menambah infrastruktur eksternal baru (seperti Redis/Upstash). |

---

## 6. Arsitektur Data & Skema Basis Data (PostgreSQL Neon)

### 6.1 Sumber Data Resmi & Strategi Pembaruan
Sesuai UU No. 28 Tahun 2014 tentang Hak Cipta Pasal 42 huruf b, teks peraturan perundang-undangan resmi di Indonesia berstatus domain publik. Juriscope menggunakan strategi data hibrida agar cepat, stabil, dan tetap dinamis:

1. **Data 3 Studi Kasus Utama (*Curated Seed* di PostgreSQL Neon):**
   - Naskah resmi lama dan revisi diambil langsung dari portal pemerintah Indonesia:
     - **JDIH BPK RI (`peraturan.bpk.go.id`):** Sumber utama teks UU, PP, Perpres, dan riwayat perubahan peraturan (misal perbandingan UU ITE & aturan ketenagakerjaan).
     - **Peraturan.go.id & JDIHN (`jdihn.go.id`):** Sumber resmi Perda daerah (misal Perda Retribusi & Penataan UMKM).
     - **JDIH DPR RI (`jdih.dpr.go.id`) & PartisipasiKu BPHN (`partisipasiku.bphn.go.id`):** Sumber draf RUU dan Naskah Akademik terbaru.
   - Disimpan sebagai *seed data* terkurasi (`data/seed-regulations/`) di PostgreSQL Neon beserta tautan sumber resminya, sehingga halaman termuat `< 1,5 detik` tanpa risiko *down* dari situs eksternal.
2. **Pembaruan *Real-Time* oleh Pengguna (*Mode Sandbox*):**
   - Pengguna atau dewan juri dapat langsung menempelkan teks atau mengunggah PDF draf regulasi terbaru kapan saja melalui menu **Uji Draf Sendiri**.
3. **Opsional — Cek Status Hukum via Discovery API (`pasal.id`):**
   - Endpoint REST `GET /api/v1/search` dari `pasal.id` dapat digunakan secara opsional hanya untuk menampilkan metadata status berlaku/diubah (*graceful fallback* jika token/kuota tidak tersedia), **bukan** sebagai sumber teks utama pasal.

### 6.2 Skema Basis Data (PostgreSQL Neon)

```mermaid
erDiagram
    REGULATIONS ||--o{ ARTICLES : contains
    ARTICLES ||--o{ ARTICLE_REFERENCES : links
    USERS ||--o{ COMPARISONS : owns
    USERS ||--o{ UPLOADS : owns
    USERS ||--o{ COLLECTION_ITEMS : owns
    USERS ||--o{ COMMENTS : writes
    USERS ||--o{ CHAT_SESSIONS : owns
    USERS ||--o{ CHAT_MESSAGES : owns
    COMPARISONS ||--o{ COLLECTION_ITEMS : references
    UPLOADS ||--o{ COLLECTION_ITEMS : references
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : contains
    USERS ||--o{ COMMENT_VOTES : casts
    COMMENTS ||--o{ COMMENT_VOTES : receives

    OFFICIAL_DOCUMENTS {
        text frbr PK
        text parser_version
        text method
        integer page_count
        bytea bytes_compressed
        jsonb outline
        boolean pinned
        timestamp last_read_at
        timestamp extracted_at
    }
    OFFICIAL_METADATA_CACHE {
        text frbr PK
        jsonb work_json
        text source_url
        jsonb source_candidates
        jsonb pairing_json
        timestamp pairing_cached_at
        timestamp fetched_at
        timestamp expires_at
    }
    OFFICIAL_DIFF_CACHE {
        text cache_key PK
        text before_frbr
        text after_frbr
        text parser_version
        text diff_version
        bytea bytes_compressed
        timestamp created_at
        timestamp last_read_at
        timestamp expires_at
    }

    USERS {
        uuid id PK
        string email UK
        string name
        string role
        boolean is_demo
        timestamp created_at
    }
    REGULATIONS {
        uuid id PK
        string slug UK
        string title
        text description
        string category
        string status
        string old_law_label
        string new_law_label
        string source_label
        string source_url
        timestamp created_at
    }
    ARTICLES {
        uuid id PK
        uuid regulation_id FK
        string chapter_label
        string article_number
        int sort_order
        text old_text
        text new_text
        string change_type
        string severity
        jsonb risk_flags
    }
    ARTICLE_REFERENCES {
        uuid id PK
        uuid source_article_id FK
        string target_article_number
        string external_law_ref
        string relation_type
        float similarity_score
    }
    AI_ANALYSES {
        string article_id
        string persona
        string context_hash
        jsonb structured_explanation
        timestamp cached_at
    }
    COMPARISONS {
        uuid id PK
        uuid owner_id FK
        string title
        string source
        string old_label
        string new_label
        text old_text
        text new_text
        string regulation_ref
        jsonb stats
        timestamp created_at
        timestamp updated_at
    }
    UPLOADS {
        uuid id PK
        uuid owner_id FK
        string filename
        int size_bytes
        text extracted_text
        timestamp created_at
    }
    COLLECTION_ITEMS {
        uuid id PK
        uuid owner_id FK
        string kind
        uuid comparison_id FK
        uuid upload_id FK
        string frbr
        string title
        string subtitle
        string href
        timestamp created_at
    }
    CHAT_SESSIONS {
        uuid id PK
        uuid owner_id FK
        string title
        jsonb context
        timestamp created_at
        timestamp updated_at
    }
    CHAT_MESSAGES {
        uuid id PK
        uuid owner_id FK
        uuid session_id FK
        string role
        text content
        jsonb answer
        timestamp created_at
    }
    COMMENTS {
        uuid id PK
        string article_id
        uuid owner_id FK
        string href
        string author_name
        string stance
        text body
        text proposed_text
        int upvotes
        string status
        timestamp published_at
        timestamp deleted_at
        timestamp updated_at
        timestamp created_at
    }
    COMMENT_VOTES {
        uuid id PK
        uuid comment_id FK
        uuid user_id FK
        timestamp created_at
    }
```

**Aturan Integritas Skema & Tabel Pendukung `Better Auth`:**
- **`AI_ANALYSES`:** `UNIQUE (article_id, persona)` digunakan untuk `UPSERT`. `article_id` memuat referensi unit sumber, dan `context_hash` mencegah pemakaian ulang hasil dari versi teks yang berbeda. Cache menyimpan penjelasan AI dengan kutipan terverifikasi dalam sumber, serta ringkasan deterministik dari tiga pratinjau simulasi saat kunci Gemini belum tersedia.
- **`COMMENT_VOTES`:** Wajib memiliki constraint `UNIQUE (comment_id, user_id)` untuk menegakkan aturan *1 akun = 1 vote* langsung di tingkat PostgreSQL.
- **`ARTICLE_REFERENCES.relation_type`:** Bernilai `'explicit'` (rujukan pasal tertulis → garis solid) atau `'similarity'` (kemiripan topik TF-IDF → garis putus-putus beserta `similarity_score`).
- **Tabel Sesi `Better Auth`:** Skema Drizzle turut menyertakan tabel inti `Better Auth` (`sessions`, `accounts`, `verifications`) yang berelasi langsung ke `USERS`.
- **Ruang kerja:** Perbandingan menyimpan teks kedua versi dan ringkasan deterministik. Unggahan menyimpan teks hasil ekstraksi. Koleksi menyimpan tautan internal, dengan FRBR untuk regulasi dan referensi ke unggahan atau perbandingan yang dimiliki akun yang sama.
- **Komentar:** `article_id` menyimpan FRBR regulasi resmi dan penanda unit. Server memeriksa keberadaan unit pada naskah resmi saat draf dibuat. `href` mengarah ke bagian Pasal pada pembaca resmi. Status `published` memerlukan `published_at` dan konfirmasi pemilik. Penghapusan draf mengosongkan isi, usulan, dan nama penulis. Baris penanda diabaikan oleh Aktivitas saya dan tetap dihitung selama jendela pembatasan. Operasi suara menggunakan kunci baris komentar dan penghitung diperbarui oleh trigger.
- **Asisten (Juris):** Karakter asisten hukum bernama **Juris**. Sesi menyimpan referensi pasal atau unit diff yang dipilih dalam `context`. Pesan dan sesi wajib dimiliki akun yang sama. `answer` menyimpan mode jawaban asisten dan `citations`. Penyimpanan pertanyaan, jawaban, dan pembaruan sesi terakhir berlangsung dalam satu pernyataan SQL.
- **Koneksi:** Produksi menggunakan Neon HTTP. Pengembangan dengan `DATABASE_URL` di alamat loopback menggunakan PostgreSQL melalui TCP.

---

### 6.4 Cache Naskah Resmi

- `official_documents` menyimpan satu baris per FRBR dengan payload naskah gzip (`bytea`), versi parser, metode, jumlah halaman, daftar isi, penanda pin, waktu akses terakhir, dan waktu ekstraksi. Subtree dibaca setelah dekompresi. Discovery API Pasal.id dipakai untuk metadata dan `source_url`. Teks diekstrak dari PDF pemerintah.
- `OFFICIAL_CACHE_MAX_MB` mengatur anggaran total gzip dan ukuran outline PostgreSQL, default 200 MiB. Setelah penulisan, dokumen non-pinned yang paling lama tidak diakses dihapus jika cache melewati anggaran. Jalankan ingestion dengan `--pin` untuk menyimpan dokumen prioritas. Dokumen pinned dipertahankan, sehingga total dapat melampaui anggaran bila dokumen pinned saja sudah melebihi batas.
- Ingestion memproses naskah resmi per halaman tanpa kuota ukuran, jumlah halaman, atau karakter. Angka perubahan dapat memiliki Pasal sebagai anak. Ayat, huruf, angka rincian, tanda baca, dan baris tabel dipertahankan pada baris sumber. Jumlah halaman mencakup semua PDF yang dirujuk. Coverage menghitung seluruh karakter nonspasi text layer, termasuk elemen tepi yang dipertahankan. Halaman kosong, estimasi kolom, dan anomali dicatat di `extraction.issues`.
- Jika cache Neon belum tersedia, pembaca mencoba ekstraksi langsung. Untuk PDF dengan mayoritas halaman terbaca, pembaca menampilkan teks yang tersedia, mencatat halaman pindaian yang dilewati, dan mengurangi nilai kelengkapan. PDF yang sebagian besar berupa pindaian tetap menghasilkan `scanned-needs-ocr`. Dokumen besar diproses sebelumnya dengan `pnpm --filter web ingest:regulations <frbr...>`. Gunakan `--local` untuk cache dev yang diabaikan Git atau `--dry-run` untuk audit tanpa menulis cache. Ingestion menggunakan OCR Tesseract Bahasa Indonesia pada halaman pindaian tanpa text layer. Hasil OCR berkekuatan di bawah confidence 80% dicatat per halaman.
- Endpoint memakai runtime Node.js dan `maxDuration = 120` detik dengan asumsi [Fluid Compute aktif](https://vercel.com/docs/functions/limitations#max-duration). JSON dikirim sebagai respons streaming untuk subtree besar. Pre-ingestion mengurangi ketergantungan pada waktu fungsi untuk PDF besar. Batas 4 MB, 120 halaman, dan 180.000 karakter dikelola terpisah pada alur unggah pengguna dan konteks AI dashboard.

## 7. Kontrak API Inti (*Next.js App Router Route Handlers*)

### Naskah resmi publik

**GET `/api/regulasi/nodes?frbr=<path>&ids=<id,id>`** mengembalikan `{ nodes }` tanpa login. Tiap node memuat `id`, `kind`, `label`, `heading`, `lines`, `pageStart`, `pageEnd`, dan `children`. Baris menyimpan teks, halaman, indentasi, dan perataan, serta penekanan atau sel tabel bila terdeteksi. ID yang tidak ditemukan dilewati. Permintaan tidak valid menghasilkan `400`. Kegagalan sumber menghasilkan kode `no-source`, `source-unreachable`, `not-pdf`, `scanned-needs-ocr`, `needs-ingestion`, `timeout`, `rate-limited`, atau `parse-error` pada field `error`.

Pembaca menyertakan semua node naskah hingga 300.000 byte JSON bila muatan awal, termasuk daftar pasal, masih muat dalam 1.000.000 byte. Untuk naskah lebih besar, bagian lanjutan dimuat melalui `ids`. Jika daftar pasal, metadata, dan penanda bagian sendiri melampaui batas, pembaca memanggil **GET `/api/regulasi/nodes?frbr=<path>&view=outline`** tanpa `ids`. Respons berhasil memuat `{ state: "ready", document, outline }` dengan seluruh daftar pasal dan bagian teks awal. Respons kegagalan sumber memuat `{ state: "failed", reason, sourceUrl }`, dengan `detail` opsional.

Field opsional `lines[].furniture` menandai elemen tepi berulang atau terkonfirmasi oleh awal halaman berikutnya. Nilainya mencakup `running-header`, `page-number`, `catchword`, dan `copy-mark`. Baris bertanda tetap tersedia dalam naskah dan tidak dipakai sebagai isi pasal untuk analisis.

Field opsional `labelSource: "normalized"` menandai label yang dinormalisasi. Baris teks asli tetap tersimpan dan penyesuaian dicatat dalam `extraction.issues`. Ekstraksi publik membatasi setiap unduhan hingga 60 MiB, total 2.500 halaman, dan delapan PDF per katalog. Dokumen yang melampaui batas menghasilkan `needs-ingestion` dengan HTTP 422. Ingestion menghasilkan naskah lengkap tanpa batas publik tersebut.

| Endpoint | Metode | Fungsi Utama |
| :--- | :--- | :--- |
| `/api/auth/[...all]` | `GET` / `POST` | Handler `Better Auth` untuk login Google/Email serta *1-Click Demo Login* penguji. |
| `/api/regulations` | `GET` | Mengambil daftar regulasi beserta ringkasan jumlah perubahan & risiko. |
| `/api/regulations/[slug]` | `GET` | Mengambil detail struktur pasal, hasil *diff*, *risk flags*, dan data graf rujukan/kemiripan. |
| `/api/regulasi/nodes` | `GET` | Publik. Mengambil subtree naskah resmi PDF berdasarkan `frbr` dan daftar `ids`. |
| `/api/regulasi/diff` | `GET` | Publik. Memasangkan versi peraturan induk ↔ perubahan secara kronologis (`?discover=...` atau `?before=...&after=...`, menolak parameter berulang & putusan MK/pengadilan), memuat tahap PDF dalam batch maks. 3 secara berurutan, menyusun snapshot multi-tahap (`chainStatus`: `complete` \| `incomplete` \| `single`), memvalidasi kecocokan URL PDF (`beforePdf`/`afterPdf`) terhadap `sourceCandidates` FRBR terkait, melakukan rekonsiliasi nomor pasal OCR multi-target & inversi arah kanonik, serta menjamin ukuran payload `< 3,5 MB` (`truncated` + `unitTruncated` bila hunk tunggal dipangkas). Pasangan manual tanpa hubungan perubahan resmi tetap dilayani dengan `freeComparison: true` (UI menampilkan label "Perbandingan bebas – bukan perubahan resmi peraturan ini") dan tidak dibaca/ditulis ke `official_diff_cache`. |
| `/api/ai/explain` | `POST` | Publik. Menjelaskan `articleRef` bagi `persona` (mendukung `beforeArticleRef`, `diffStatus`: `modified` \| `added` \| `deleted`, serta `opponentFrbr`/`beforeVersion`/`afterVersion` untuk verifikasi lawan & isolasi kunci cache per pasangan versi). |
| `/api/ai/polish` | `POST` | Sesi diperlukan. Menyunting draf yang dikirim pengguna untuk ditinjau ulang. |
| `/api/comments` | `GET` / `POST` | Baca komentar terbit secara publik, atau buat draf dengan sesi akun. |
| `/api/comments/[id]` | `PATCH` / `DELETE` | Sunting atau hapus draf milik akun. |
| `/api/comments/[id]/publish` | `POST` | Terbitkan draf milik akun dengan `{ "confirm": true }`. |
| `/api/comments/[id]/upvote` | `POST` | Tambah atau batalkan satu suara akun pada komentar terbit. |
| `/api/og/fact-card` | `GET` | Unduh kartu fakta PNG untuk satu pasal resmi tanpa login. |
| `/api/sandbox/analyze` | `POST` | Publik. Menganalisis teks atau PDF (`oldFile`, `newFile`) dengan batas 4 MiB per berkas dan 50.000 karakter per sisi. Mengembalikan teks, unit diff, dan risiko. |
| `/api/comparisons` | `GET` / `POST` | Daftar perbandingan akun. Penyimpanan menambahkan item koleksi secara atomik. |
| `/api/comparisons/[id]` | `GET` / `PATCH` / `DELETE` | Buka analisis tersimpan, ubah judul atau label versi, atau hapus perbandingan. |
| `/api/collection` | `GET` / `POST` | Cari koleksi akun dengan `q` dan `kind`, atau simpan referensi. |
| `/api/collection/[id]` | `DELETE` | Hapus item koleksi akun. |
| `/api/uploads` | `POST` | Simpan dokumen hasil ekstraksi ke akun. |
| `/api/uploads/[id]` | `GET` | Buka unggahan milik akun. |
| `/api/activity` | `GET` | Daftar draf dan komentar terbit milik akun beserta tautan pasal. |
| `/api/chat/sessions` | `POST` | Buat sesi asisten milik akun dengan konteks pasal, perbandingan, atau riset umum (`{ "kind": "general" }`). |
| `/api/chat/sessions/[id]` | `GET` | Buka sesi dan pesan milik akun. |
| `/api/chat/sessions/[id]/messages` | `POST` | Simpan pertanyaan dan jawaban berdasarkan sumber sesi milik akun. Sesi umum meriset sumber sebelum menyusun jawaban. |
| `/api/export/rdpu` | `GET` | Ambil data surat masukan untuk dirender ke PDF di aplikasi. |
| `/api/export/rdpu/pdf` | `GET` | Unduh Surat Masukan RDPU dalam format PDF dengan parameter yang sama seperti endpoint data. |

Kontrak Zod ada di [contract.ts](apps/web/src/lib/workspace/contract.ts). Endpoint ruang kerja mengembalikan `401 auth_required` jika sesi tidak ada, `404 not_found` jika ID tidak tersedia untuk akun, dan `503 storage_unavailable` jika penyimpanan belum dikonfigurasi. Ringkasan akun baru memakai `lastComparison: null`, `lastChat: null`, daftar kosong, dan jumlah koleksi nol.

Sandbox memproses masukan tanpa penyimpanan. JSON memakai `oldText` dan `newText`. Multipart memakai teks atau PDF untuk masing-masing versi. Jika salah satu sisi gagal, respons menyertakan sisi yang gagal dan teks valid yang sudah tersedia. Perbandingan identik mengembalikan `200` dengan `noChanges: true`. Pada deployment dengan batas payload Vercel 4,5 MB, ambil teks dari tiap PDF melalui permintaan terpisah dan bandingkan kedua teks.

### 7.1 Partisipasi

- `target` menggabungkan FRBR dan penanda unit, seperti `akn/id/act/uu/2008/11#pasal-27`. Penanda mendukung akhiran `-ayat-1` dan `-huruf-a` bila unit dapat dipisahkan dari naskah. Gunakan parameter query yang di-*encode* untuk menyertakan `#`. Perbandingan tersimpan bersifat privat.
- `GET /api/comments?target=…` mengembalikan maksimal 200 komentar terbit terbaru sebagai `items`, klaster TF-IDF sebagai `clusters`, dan `hasMore`. Setiap klaster memuat kata kunci, ID komentar, dan kutipan perwakilan. Daftar draf pemilik tersedia melalui `GET /api/activity`.
- `POST /api/comments` menerima `target`, `stance` (`Dukung`, `Usul Revisi`, `Tolak` atau `support`, `suggestion`, `oppose`), `body` 10–1500 karakter, dan opsional `proposed_text` maksimal 1500 karakter. Respons `201` memakai kode sikap internal dan `proposedText` dalam bentuk teks biasa. `PATCH` menerima bagian dari tiga bidang masukan tersebut dan menerima `proposed_text: null` untuk menghapus usulan.
- Pembuatan draf dibatasi lima kali per akun dalam jendela bergeser sepuluh menit berdasarkan `created_at`. Konten terlarang mengembalikan `400 prohibited_content` dan kuota akun yang penuh mengembalikan `429 rate_limited`. Penyuntingan, penghapusan, dan penerbitan memeriksa pemilik. Penerbitan ulang dengan konfirmasi mengembalikan hasil yang sama.
- `POST /api/comments/[id]/upvote` mengembalikan `{ voted, upvotes }`. Setiap panggilan membalik status suara akun. Kirim satu permintaan per tindakan pengguna.

### 7.2 Asisten dan penjelasan

- Sesi baru menerima `{ title?, context: { kind, ref, selectedText, unitId? } }`. Untuk konteks `article`, `ref` sama dengan format `target` dan kutipan harus ada di unit resmi. Untuk `comparison`, `ref` adalah ID perbandingan milik akun. Server mencocokkan kutipan ke satu unit yang dipilih dan menggunakan kedua versi unit itu. `unitId` dapat memperjelas pilihan saat potongan yang sama muncul di beberapa unit. Bentuk konteks lama tetap diterima.
- `POST /api/chat/sessions/[id]/messages` menerima `{ content }` sampai 2.000 karakter dan mengembalikan `{ mode, message, citations, reason? }`. Setiap sitasi memuat pengenal unit, label, tautan (`localHref`, `*.go.id`, atau `pasal.id`), sisi versi, dan kutipan verbatim dari sumber. Mode `fallback` mengembalikan `200` dengan perubahan kata, peringatan deterministik, atau konteks ketersediaan/cakupan (`reason` opsional: `out-of-scope`, `ai-limited`, `ai-unavailable`, `limited`, `no-source`, `unavailable`). Ketika sumber sudah tersedia namun Gemini tetap gagal setelah retry dan model cadangan (`GEMINI_FALLBACK_MODEL`), sesi umum menyusun jawaban deterministik terbaca (`"Berikut aturan yang relevan dengan pertanyaanmu:"`, kutipan verbatim per pasal dengan elipsis hanya pada tampilan, tautan sitasi, dan saran lanjutan berlabel `"Saran umum (bukan dari sumber): ..."`) tanpa pesan error teknis; `reason: "ai-limited"` hanya dikembalikan bila seluruh percobaan gagal dengan `429`. Label UI `"Ringkasan sumber"` dan tombol tindakan (`Puas`/`Tidak Puas`/`Salin`/`Unduh`) hanya tampil pada jawaban bermakna, sedangkan badge `"Versi lama"`/`"Versi baru"` hanya tampil pada sesi perbandingan. Riwayat pesan dan ringkasan sesi memakai data akun aktif.
- Pada sesi umum, Gemini (`GEMINI_MODEL` default `gemini-3.5-flash-lite` dengan retry singkat untuk `5xx`/timeout/`NoObjectGenerated` dan cadangan `GEMINI_FALLBACK_MODEL` default `gemini-3.1-flash-lite`) mengklasifikasikan cakupan pertanyaan (`legal` atau `off-topic`) dan menyusun kueri hukum untuk MCP Pasal.id. Jika perencanaan kueri atau pemilihan pasal Gemini gagal, backend menolak hanya pola non-hukum yang kuat (permintaan kode/bahasa pemrograman, resep, aritmetika murni, skor/juara olahraga tanpa kata aturan/hukum) dan menyusun kueri deterministik **hanya dari kamus daftar putih topik hukum, nomor peraturan, dan jabatan** (tanpa menyalin kata bebas/PII dari masukan pengguna). Pemilihan pasal deterministik memakai pasal dari `search_legal`/`outline_top` tanpa memaksakan `Pasal 1–5`. Validasi sitasi pada sesi umum bersifat per-poin dan perbaikan indeks mensyaratkan kecocokan minimal 2 kata kunci konten berbeda dan sekitar 40% kata kunci poin (tanpa menaikkan langkah pertama menjadi ringkasan tanpa penanda bila `summary` dibuang). `canonicalPath` mengenali UUD 1945 (termasuk perubahan I–IV) serta jenis peraturan lain dari Pasal.id tanpa path buatan `akn/id/act/law/ID`, dan memakai teks `read_law` berlabel `(Teks Pasal.id)` bersama tautan sumber `.go.id`/`pasal.id` bila PDF resmi belum tersedia. Untuk pertanyaan pejabat (`isOfficeholderQuestion`), backend menambah kueri bertahun WIB (tahun berjalan & sebelumnya), mengambil hingga ~10 kandidat terurut menurun berdasarkan status `berlaku` dan tahun/tanggal berlaku, mengambil langsung 1–2 dokumen terbaru dengan blok penutup tanpa delegasi pemilihan ke Gemini, mem-parse tanggal penetapan dari blok penutup, serta mempertahankan hanya sumber `Pengesahan` bertanggal terbaru sebelum prompt dan fallback. Pertanyaan pejabat tetap menetralkan klaim jabatan terkini dan menambahkan catatan tanggal WIB bila ringkasan tidak menolak. Klasifikasi error MCP memetakan `not-found` eksplisit (`404`/`400`/`422` pada `tools/call` tanpa sesi kedaluwarsa, `-32602`, `"tidak ditemukan"`/`"not found"` sambil mengabaikan angka setelah `"Pasal"`) ke `no-source`, error handshake/sesi kedaluwarsa ke `unavailable`, dan rate-limit ke `limited`. Sesi umum memakai anggaran waktu bersama 95 detik di bawah `maxDuration = 120` detik (riset maks. 65 detik dengan `raceWithAbort` pada `getOfficialDocument`, jawaban akhir maks. 40 detik, dan meneruskan `request.signal`). Sesi pasal dan perbandingan mempertahankan perilaku lama (konteks `200` `"Konteks yang dipilih sedang tidak tersedia."`, tanpa query history tambahan, tanpa catatan pejabat, batas 8 detik `maxRetries: 0`). `PASAL_MCP_TOKEN`, `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL`, dan `GEMINI_FALLBACK_MODEL` dibaca di server; `BETTER_AUTH_URL` pada pengembangan lokal mengizinkan `localhost:3000` dan `localhost:3001`.
- `POST /api/ai/explain` menerima `{ articleRef, beforeArticleRef?, diffStatus?, opponentFrbr?, beforeVersion?, afterVersion?, persona }` dengan persona `warga`, `mahasiswa`, `pekerja`, atau `umkm` (batas waktu AI 8 detik tanpa percobaan ulang/`maxRetries: 0`). Permintaan dengan satu sumber menjelaskan teks yang tersedia. Pasangan versi dipasok secara eksplisit, `diffStatus` (`modified` | `added` | `deleted`) bersama `opponentFrbr` memverifikasi keberadaan/ketiadaan pasal pada dokumen lawan serta mengisolasi cache dan ringkasan `changes` fallback agar tidak kosong pada pasal baru maupun terhapus. Pengenal pratinjau yang sudah ada seperti `ite-3`, `umkm-4`, dan `kerja-5` juga didukung dengan `sourceKind: "example"` dan label simulasi pada respons. Respons memuat ringkasan, dampak, peringatan, kutipan, perubahan kata, risiko, dan mode `ai`, `cache`, atau `fallback`.
- `POST /api/ai/polish` menerima `{ articleRef, draft }` (batas waktu AI 8 detik tanpa percobaan ulang/`maxRetries: 0`) dan mengembalikan `{ mode, polishedText, notice }`. Hasilnya hanya pratinjau. Publikasi memakai endpoint komentar setelah pengguna mengonfirmasi. Jika pembacaan naskah resmi gagal, endpoint yang membutuhkan naskah mengembalikan `503 source_unavailable`; sesi yang sudah ada dan perapi draf tetap dapat memberi jawaban fallback.

### 7.3 Data PDF Surat Masukan

- `GET /api/export/rdpu?target=…` bersifat publik. Ulangi `target` untuk maksimal sepuluh unit pada satu regulasi. Untuk satu unit, `before` dapat menunjuk versi lama secara eksplisit, sedangkan `diffStatus` (`modified` | `added` | `deleted`) bersama `opponentFrbr`, `beforeVersion`, dan `afterVersion` memverifikasi konteks lawan serta menandai semantik penghapusan/penambahan agar naskah lama tidak tampil sebagai naskah baru. Tanpa sumber versi lama, `before` bernilai `null`.
- `GET /api/export/rdpu?comparisonId=…` memerlukan pemilik perbandingan. Respons memuat judul, label versi, ringkasan jumlah unit dan risiko, teks sebelum/sesudah, serta unit prioritas berdasarkan risiko. Untuk sumber resmi, klaster dan usulan redaksi diambil dari komentar terbit. Respons dapat dirender menggunakan `@react-pdf/renderer` tanpa proses pengiriman dokumen.
- `GET /api/export/rdpu/pdf` menerima seluruh parameter kueri data RDPU (`target`, `before`, `comparisonId`, `diffStatus`, `opponentFrbr`, `beforeVersion`, `afterVersion`) dan mengembalikan lampiran `application/pdf`. Untuk `comparisonId`, pengguna tanpa sesi menerima `401` dan akun lain menerima `404`. Dokumen pribadi tidak disimpan dalam cache. Aksi ini hanya mengunduh file.
- `GET /api/og/fact-card?ref=…` menerima satu referensi pasal resmi, dengan `before=…`, `diffStatus=…`, `opponentFrbr=…`, `beforeVersion=…`, dan `afterVersion=…` opsional untuk versi serta status perubahan yang dipilih secara eksplisit. Kartu monokrom 1200 × 630 piksel berisi cuplikan dan alamat naskah resmi. Jika versi sebelumnya belum dipilih, kartu hanya memuat cuplikan versi yang ditinjau (atau panel kosong berlabel versi pembanding untuk pasal baru/dihapus). Respons berupa lampiran `image/png` dan hanya memakai sumber resmi.
- Kedua rute unduhan mengembalikan `400` untuk parameter yang tidak valid, `404` untuk sumber yang tidak ditemukan, dan `503` jika sumber data yang dibutuhkan tidak tersedia.

---

## 8. Penanganan *Edge Cases*

1. **Format Teks Regulasi Tidak Seragam pada *Sandbox*:** Jika pengguna menempelkan teks yang tidak memakai format `Pasal X` secara baku, parser menyediakan *fallback* pemecahan per paragraf bernomor agar *diff* tetap berjalan tanpa *crash*.
2. **Kegagalan / Limit API AI:** Jika kuota AI habis atau *timeout*, sistem menampilkan analisis deterministik (*Risk Flags* + ringkasan perubahan kata) dengan pesan informatif tanpa memblokir fitur lain.
3. **File PDF Terkunci atau Berbasis Gambar (*Scan*):** Menampilkan peringatan ramah yang menyarankan pengguna menempelkan teks langsung atau memakai tombol contoh cepat.
4. **Komentar Spam, Bot Vote & Konten Terlarang:** Diterapkan kewajiban sesi login (*1-user-1-vote* via tabel `COMMENT_VOTES`), pembatasan frekuensi (*rate limit*), validasi panjang karakter (`10–1500` karakter), sanitasi XSS, serta filter kata kasar/SARA/tautan promosi.

---

## 9. Pembagian Peran Tim (3 Orang) & Roadmap 15 Hari

### Rekomendasi Pembagian Tugas (3 Orang)
- **Anggota 1 — *Legal Engine & Backend Lead*:**
  - Inisialisasi monorepo `pnpm workspaces` dan membangun `packages/legal-engine` (*parser*, *diff*, *risk scanner*, *citation graph*, dan `nlp-matcher` TF-IDF) + *unit test*.
  - Setup PostgreSQL Neon + `Drizzle ORM` (`@neondatabase/serverless`), `Better Auth` (*Google + 1-Click Demo*), API Routes, dan integrasi `Vercel AI SDK` + `Zod` (*strict grounding* + *caching*).
- **Anggota 2 — *Frontend & UI/UX Engineer*:**
  - Membangun *Design System* sesuai [DESIGN.md](DESIGN.md) v2.1 (Tailwind CSS + palet *Ember Window* + font lokal `Newsreader` & `Instrument Sans` + `GSAP`).
  - Mengimplementasikan halaman katalog/landing, *3-Pane Diff Workspace*, *Interactive Citation Graph* (`@xyflow/react`), *Sandbox UI* (`unpdf`, maks. `4 MB`), serta fitur **PNG Fact-Card** (`next/og`) & **Export PDF RDPU** (`@react-pdf/renderer`).
- **Anggota 3 — *Product Data, QA & Demo Lead*:**
  - Mengurasi 3 dataset studi kasus regulasi Indonesia (*Revisi UU ITE*, *Perda Retribusi & UMKM*, *Perlindungan Pekerja Digital*) beserta *pre-warm cache* AI.
  - Melakukan *end-to-end testing* (desktop & mobile), menyusun dokumentasi `README.md`, serta memproduksi & mengedit video demo (Google Drive).

### Ringkasan Jadwal Eksekusi (4 – 18 Desember 2026)
- **4 – 6 Des:** Inisialisasi monorepo `pnpm`, setup Neon + Drizzle + `Better Auth`, pembangunan `packages/legal-engine` + *unit test*.
- **7 – 10 Des:** Halaman utama (*Ember Window*), *3-Pane Diff Workspace*, *Citation Graph* (`@xyflow/react`), dan *seed* 3 regulasi.
- **11 – 13 Des:** Integrasi Generative AI API (`Vercel AI SDK` + `Zod` + *caching*), *Inline Comment & Upvote*, serta *Sandbox* (`unpdf`, `<= 4 MB`).
- **14 – 15 Des:** *PNG Shareable Fact-Card* (`next/og`) & *Export PDF RDPU* (`@react-pdf/renderer`), *UI/UX polish* (*Best Visual Aesthetics*), responsivitas mobile.
- **16 – 17 Des:** *Deploy* monorepo ke Vercel, *smoke test* produksi, perekaman & editing video demo.
- **18 Des (maks. 23.59 WIB):** Verifikasi tautan (Vercel, GitHub monorepo publik, Google Drive *viewer*) & pengumpulan di `techcomfest.ukmpcc.org`.
