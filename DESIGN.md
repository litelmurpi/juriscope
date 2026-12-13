# DESIGN.md — Sistem Desain & Art Direction (Juriscope · Ember Edition)

Dokumen ini adalah spesifikasi sistem desain resmi untuk **Juriscope**, mengadopsi *art direction* dan bahasa visual dari referensi **[cairn-agents-landing (Ember Palette)](/home/azfa/Downloads/ABDM/Compressed/ai-voice-agent-landing-page-v1/cairn-agents-landing)** yang dipadukan dengan prinsip keterbacaan hukum dan partisipasi publik (*Citizen-First UX*).

---

## 1. Art Direction: *"The Window"* & Ketenangan Editorial

1. **Komposisi "The Window":** Bagian pengenalan produk (*Hero Stage*, *Interactive Canvas*, dan *Night CTA*) dibingkai dalam jendela berpanorama senja hangat (`radius: 14px`) di mana kartu informasi putih bersih (`#FFFFFF`) dan gelap (`#100D0B`) melayang tenang di atas lanskap gradien *Ember Horizon*.
2. **Dua Aksen Bermakna (Ember & Emerald):**
   - **Ember (`#D9480F`):** Menandai urgensi, titik *kicker* bercahaya (*halo dot*), langkah aktif (`01–04`), dan peringatan risiko hukum (*wajib → dapat* / pasal karet).
   - **Emerald Teal (`#0F7C6E`):** Menandai kejelasan solusi, jawaban AI (*Dampaknya Buat Saya*), penambahan teks (*diff add*), dan fokus interaktif.
3. **Permukaan Hangat & Bernapas:** Menghindari kotak border tebal yang menumpuk. Memanfaatkan kanvas *Warm Linen* (`#F8F5F0`), kartu mengambang `14px` dengan bayangan lembut, dan garis pemisah tipis (`rgba(17, 18, 17, 0.10)`).
4. **Ramah Semua Kalangan (*Citizen-First UX*):** Menggunakan label non-teknis (*"Lihat Perubahan"*, *"Perlu Diwaspadai"*, *"Dampaknya Buat Saya"*, *"Unduh Surat Masukan (PDF)"*) serta dukungan `prefers-reduced-motion`.

---

## 2. Token Warna Resmi (*Palet `ember` dari `cairn-agents-landing.tsx`*)

### 2.1 Permukaan, Tinta & Garis
| Token CSS | Nilai Hex / RGBA | Peran di Juriscope |
| :--- | :--- | :--- |
| `--bg-linen` (`--cnl-bg`) | `#F8F5F0` | Latar kanvas utama (*Warm Linen*) |
| `--bg-night` (`--cnl-night`) | `#100D0B` | Kanvas gelap (*Night Window CTA*, kartu alert gelap) |
| `--bg-card` (`--cnl-card`) | `#FFFFFF` | Kartu mengambang, panel baca pasal, & *modal overlay* |
| `--bg-soft` (`--cnl-soft`) | `#EBEBE8` | *Announcement pill*, latar *segmented control*, & *chip* pasif |
| `--ink-primary` (`--cnl-ink`) | `#111211` | Teks judul utama, teks pasal, & kapsul tombol primer |
| `--ink-mute` (`--cnl-mute`) | `#5C5F5B` | Subjudul, deskripsi pendukung, & tautan sekunder |
| `--ink-faint` (`--cnl-faint`) | `#878A86` | Nomor langkah non-aktif, metadata pasif |
| `--line-hairline` (`--cnl-line`) | `rgba(17, 18, 17, 0.10)` | Garis pemisah tipis antar-panel dan langkah `01–04` |

### 2.2 Aksen Ember, Emerald & Semantik Hukum
| Token CSS | Nilai Hex | Peran di Juriscope |
| :--- | :--- | :--- |
| `--accent-ember` | `#D9480F` | Titik *kicker* berhalo (`7px`), nomor langkah aktif, & sinyal risiko kritis |
| `--accent-agent` | `#0F7C6E` | Titik kartu jawaban AI, tautan aktif, *focus ring* (`2px`), & *diff add* |
| `--diff-add-bg` | `#E6F4EA` | Latar sorotan penambahan teks pada *Diff Viewer* |
| `--diff-warn-bg` | `#FFF3D6` | Latar sorotan peringatan pasal karet / pergeseran kata modal |
| `--diff-del-bg` | `#FDEAEA` | Latar sorotan penghapusan teks (*Diff Delete*) & teks `#B42318` |

### 2.3 Gradien Lanskap *Ember Horizon* ("The Window" Fallback & Backdrop)
Susunan 6 lapisan warna senja hangat dari langit ke punggungan terdekat:
`#F2C8A0` → `#F6E2C8` → `#D59B86` → `#B9767A` → `#8A5868` → `#4F3646`

---

## 3. Tipografi & Skala Ukuran

Menggunakan pasangan *font* lokal resmi di `/juriscope-update/fonts` (`newsreader.woff2`, `newsreader-italic.woff2`, dan `instrument-sans.woff2`, atau melalui `next/font/google` / `@font-face`):

| Peran | Font Family | Skala & Karakteristik |
| :--- | :--- | :--- |
| **Display & Tajuk Editorial** | **`Newsreader`** *(Regular & Italic)* | `weight: 400`, *tracking* `-0.03em` hingga `-0.055em`, `line-height: 1.0–1.12`. Hero: `clamp(46px, 7.4vw, 78px)`; Section H2: `clamp(38px, 5.2vw, 56px)`. |
| **Antarmuka & Prosa Pasal** | **`Instrument Sans`** | `weight: 400–600`, `15px` (`line-height: 1.5–1.8` untuk keterbacaan teks pasal & subjudul `max-width: 40ch–68ch`). |
| **Kicker, Nomor Langkah & Pasal** | **`JetBrains Mono`** | Kicker: `10.5px` uppercase, `letter-spacing: 0.1em`, diawali titik `#D9480F` `7px`; `tabular-nums` untuk statistik & nomor pasal. |

---

## 4. Geometri Komponen & Gerak (*Motion Grammar*)

- **Radius:**
  - `--radius-window` (`--cnl-r`): `14px` (Jendela *Vista*, kartu mengambang utama, potret editorial, & *dropdown* pencarian `.cnl-search-dropdown`; item `[role="option"]` di dalamnya memakai `10px`)
  - `--radius-bubble`: `12px` (Kartu percakapan/simulasi di dalam *The Window*)
  - `--radius-seg`: `9px` luar / `7px` tab aktif (*Sliding Segmented Control*)
  - `--radius-pill`: `999px` (Bentuk kapsul seragam untuk tombol pill navigasi `.cnl-pill`/`.cnl-link`/`.cnl-links::before`/`.cnl-burger`, lencana & chip `.cnl-badge`/`.cnl-scenes`/`.cnl-scene`/`.cnl-regulation-link`/tombol fitur `.cnl-regulation-features`, filter chip & tombol halaman `/istilah`, serta kolom cari peraturan `.cnl-search-form` beserta tombol di dalamnya `.cnl-search-form button`. Pada seluler `<= 600px` saat kolom cari membungkus dua baris, `.cnl-search-form` beradaptasi ke `24px` agar tidak terdistorsi.)
- **Bayangan & Efek Kaca:**
  - *Sticky Nav & Scenario Chips:* `backdrop-filter: blur(14px) saturate(1.3)`
  - *Floating Card Shadow:* `0 24px 50px -24px rgba(0, 0, 0, 0.55)`
- **Kurva Animasi (`--cnl-ease`):** `cubic-bezier(0.22, 1, 0.36, 1)` dengan GSAP `ScrollTrigger` (wajib dibungkus `gsap.context()` dan patuh pada `prefers-reduced-motion`).

---

## 5. Tata Letak Halaman Utama & Workspace

1. **Beranda (`/`):** *Announcement Pill* → Hero Terpusat → *The Window* (simulasi skenario 3 studi kasus interaktif + *frosted chips*) → *Split Interactive Canvas* 4 langkah (`01–04` dengan *dropzone* & *preview*) → Statistik Kunci → *Night Window CTA* (`#100D0B`).
2. **Workspace (`/regulasi/[slug]`):**
   - Desktop (`>= 1024px`): *3-Pane Workspace* (`#F8F5F0` rail kiri | `#FFFFFF` kertas baca tengah | `#F8F5F0` panel kanan *Dampaknya Buat Saya* `#0F7C6E` + *Perlu Diwaspadai* `#D9480F` + *Peta Graf*).
   - Seluler (`< 1024px`): Navigasi kapsul bawah (*thumb-zone*) + *Unified View* vertikal.
3. **Mode Sandbox (`/sandbox`):** *Dual-panel dropzone* bergaya *Canvas Card* (`14px`) dengan tombol *1-Klik Muat Contoh Cepat*.

## 6. Antarmuka monokrom pada branch frontend

Versi 2.2 mendokumentasikan implementasi beranda, Tentang, dan detail pasal di branch `feat/frontend-ui`. Bagian sebelumnya tetap menjadi acuan rancangan workspace dan Sandbox.

- Beranda mendahulukan kolom pencarian. Saran tampil dalam urutan jenis peraturan, judul, lalu tahun. Memilih saran membuka `/pasal/[slug]`.
- Beranda memakai palet hitam putih. Foto ditampilkan dalam skala abu-abu, sementara teks yang dihapus atau ditambahkan ditandai merah atau hijau.
- Tombol pill pada header (**Masuk**, akun sesi, pengubah tema, menu burger, tautan navigasi `.cnl-link`), komponen pill/lencana/chip di halaman beranda & `/istilah` (`.cnl-badge`, `.cnl-scenes`, `.cnl-scene`, `.cnl-regulation-link`, tombol aksi `.cnl-regulation-features`, filter chip & lencana istilah), serta kolom cari peraturan (`.cnl-search-form` dan tombol di dalamnya `.cnl-search-form button`) menggunakan gaya kapsul seragam `border-radius: 999px` (dengan adaptasi `24px` untuk `.cnl-search-form` pada seluler `<= 600px` saat membungkus), sementara kartu, jendela *Vista*, potret, dan *dropdown* pencarian (`.cnl-search-dropdown`) tetap `14px` (`[role="option"]` `10px`).
- Tinggi foto IKN mengikuti `clamp(480px, 74svh, 740px)` pada pengaturan awal. Panel ajakan mencari dengan foto Mahkamah Konstitusi memakai `clamp(540px, 86svh, 780px)`.
- Pencarian dan perbandingan memakai data mockup di `apps/web/src/lib/regulation-examples.ts`. Kredit aset foto dapat dilihat di `/about#kredit-foto`.
- Warna, tata letak responsif, dan gaya pencarian berada di [`globals.css`](apps/web/src/app/globals.css). Font lokal didaftarkan di [`layout.tsx`](apps/web/src/app/layout.tsx).

### 6.1 Kartu fitur

Bagian `#fitur` di beranda.

Dua kartu menampilkan **Cari regulasi** dan **Bandingkan pasal**. Komposisinya mengikuti bagian dua kartu pada [beranda Harvey](https://www.harvey.ai/). Juriscope memakai judul, isi pratinjau, logo, dan tipografinya sendiri. Kedua tekstur ditampilkan dalam skala abu-abu.

#### Tata letak

| Elemen | Desktop | Layar ≤800 px |
| --- | --- | --- |
| Wadah | Maksimum 1.506 px, total ruang tepi minimum 48 px | Total ruang tepi 32 px |
| Kartu | Dua kolom sama lebar, tinggi `clamp(420px, 39.6vw, 754px)` | Satu kolom, tinggi `clamp(400px, 92vw, 540px)` |
| Jarak antarkartu | `clamp(14px, 1.2vw, 23px)` | Sama |
| Sudut kartu | 10 px | Sama |
| Area judul dan aksi | Padding `clamp(22px, 2.35vw, 45px)`, deskripsi maksimum 33 karakter tipografis (`33ch`) | Sama |
| Pratinjau | Mulai dari `max(40%, 216px)` dari atas dan 14,7% dari kiri, rata kanan dan bawah | Jarak kiri 10% |
| Rel ikon pratinjau | `clamp(29px, 2.4vw, 46px)` | Sama |

Pada viewport 1.901 px, tiap kartu berukuran sekitar 742 × 753 px. Pada 390 px, tiap kartu berukuran 358 × 400 px dan tersusun vertikal.

#### Tipografi dan warna

| Elemen | Nilai |
| --- | --- |
| Judul kartu | Newsreader 400, `clamp(30px, 2.45vw, 47px)`, tinggi baris 1,05 |
| Deskripsi | Instrument Sans 500, `clamp(15px, 1.05vw, 20px)`, tinggi baris 1,3 |
| Judul pratinjau | Newsreader 400, `clamp(19px, 1.55vw, 30px)`, tinggi baris 1,14 |
| Teks kartu dan deskripsi | `#fff` dan `#f5f5f5` |
| Latar cadangan kartu | `#222` |
| Pratinjau | Latar `#fafafa`, teks `#171717`, rel ikon `#111` |
| Teks dihapus | `#851e31` pada `#fbe4e8`, dengan coretan |
| Teks ditambahkan | `#1e5836` pada `#dff4e6` |

Tekstur kartu memakai `feature-search.webp` dan `feature-compare.webp` dari `apps/web/public/media/`.

#### Interaksi

- Seluruh kartu menjadi satu tautan. **Jelajahi katalog** menuju `#talk`, dan **Buka perbandingan** menuju `#demo`.
- Desktop dengan pointer yang mendukung hover memperlebar kartu aktif dengan `flex-grow: 1.4` dan meredupkan kartu di sebelahnya ke opasitas 50%. Durasi 400 ms dengan `ease-in-out`. Fokus keyboard mendapat perlakuan yang sama.
- Preferensi *reduced motion* meniadakan perubahan lebar. Di ponsel, kartu tetap bertumpuk dan dapat diketuk.
- Pratinjau bersifat ilustratif. Nama aksesibel mengikuti label aksi pada setiap kartu.

#### Implementasi

- `apps/web/src/app/globals.css` memuat token `--feature-*` di dalam `.cnl-regulation-features` dan semua aturan kartu.
- `apps/web/src/components/juriscope-landing.tsx` memuat komponen `RegulationFeatures`, isi pratinjau, dan tujuan tautan.

---

## 7. Ruang kerja monokrom (`(workspace)`)

Versi 2.3 menambahkan token monokrom dan spesifikasi shell ruang kerja berdasarkan frame `00 · Dashboard`, `14 · Koleksi pribadi`, `17 · Riwayat aktivitas`, `20 · Koleksi kosong`, dan `22 · Menu ruang kerja • HP` pada `Juriscope - Alur Fitur.figcraft` dan `Juriscope - Dashboard.figcraft`.

### 7.1 Token CSS Ruang Kerja (`apps/web/src/app/globals.css`)
| Token CSS | Nilai Hex | Peran |
| :--- | :--- | :--- |
| `--ws-bg` | `#f7f7f7` | Latar kanvas utama ruang kerja |
| `--ws-sidebar` | `#efefef` | Latar sidebar navigasi desktop |
| `--ws-surface` | `#ffffff` | Kartu, kolom pencarian, baris daftar, & tab aktif sidebar |
| `--ws-surface-muted` | `#efefef` | Lencana status, tombol menu HP, & chip konteks |
| `--ws-border` | `#e3e3e3` | Garis pemisah header, sidebar, & tepi kartu (`1px`) |
| `--ws-border-subtle` | `#dcdcdc` | Pemisah grup menu di dalam sidebar |
| `--ws-ink` | `#141414` | Teks primer, tombol utama kapsul, & judul |
| `--ws-ink-muted` | `#555555` | Teks sekunder & tautan navigasi non-aktif (kontras `>= 6.4:1` pada `#efefef`/`#ffffff`) |
| `--ws-ink-subtle` | `#666666` | Subjudul metadata pada daftar koleksi & aktivitas (`5.74:1` pada `#ffffff`) |
| `--ws-hero-bg` | `#171717` | Kartu utama *Perbandingan terakhir* |
| `--ws-hero-line` | `#323232` | Garis pemisah di dalam kartu gelap |
| `--ws-hero-mute` | `#c2c2c2` | Keterangan sekunder di dalam kartu gelap |
| `--ws-diff-del-dark-bg` / `--ws-diff-del-dark-ink` | `#4f2930` / `#ffe0e4` | Sorotan kata dihapus pada cuplikan kartu gelap |
| `--ws-diff-add-dark-bg` / `--ws-diff-add-dark-ink` | `#234537` / `#d5f7e4` | Sorotan kata ditambahkan pada cuplikan kartu gelap |

### 7.2 Tata Letak & Tipografi
- **Desktop (`>= 1024px`):** Sidebar kiri tetap (`225px`) berisi logo `JuriscopeMark` + wordmark `Newsreader`, 5 menu utama (`Ringkasan`, `Koleksi saya`, `Bandingkan versi`, `Tanya Juris`, `Aktivitas saya`), pemisah, `Jelajahi regulasi` (`/cari`), dan blok sesi akun di bawah. Header atas `65px`. Khusus halaman `/asisten` & `/asisten/[id]` (karakter asisten **Juris**), tata letak memakai layar penuh `100dvh` dengan rail ikon sempit + panel riwayat dapat dilipat.
- **Seluler (`< 1024px`):** Header atas `64px` putih dengan tombol `Buka menu` (`44×44px`) yang membuka panel `Menu ruang kerja` (Frame 22), serta tata letak vertikal 1 kolom dan tab filter responsif.
- **Tipografi:** Judul halaman & judul bagian memakai `Newsreader` (`--font-serif`); seluruh kontrol, daftar, dan input memakai `Instrument Sans` (`--font-sans`) dengan ukuran input minimal `16px` pada seluler agar tidak memicu auto-zoom iOS.

### 7.3 Pembaca naskah resmi (`/regulasi/[...frbr]`)
- **Tata letak 3-pane (Desktop `>= 1024px`):** Bilah kiri *Daftar Isi* (`240px`) dan panel kanan *Analisis & Diskusi* (`300px`) bersifat lengket sejajar pada `top: 84px` dengan sudut `12px`, mengapit satu kolom kertas baca naskah tunggal di tengah (`--cnl-card`, `max-width: 68ch` prosa, `line-height: 1.6`, tanpa kotak kartu per pasal). Header pasal memakai grid 3 kolom (`>= 1200px`) agar judul terpusat tidak bertabrakan dengan tombol ikon `Tautan`/`Salin` (`28px`) dan kapsul `Tanya Juris`.
- **Palet monokrom & aksen fungsional:** Penanda pasal aktif (`--cnl-ink` + latar `--cnl-soft`), titik status `Sedang dibaca`, serta tombol primer mengikuti palet monokrom; `#D9480F` dan `--diff-warn-bg` (`#FFF3D6`) hanya dipakai untuk lencana/peringatan *Perlu Diwaspadai*; catatan hasil OCR/ekstraksi memakai gaya netral dengan perincian teknis terlipat.
- **Furniture & penanda halaman:** Baris tepi (`running-header`, `page-number`, `catchword`, `copy-mark`) disembunyikan secara bawaan agar aliran ayat utuh, dapat ditampilkan kembali melalui tombol *Tampilkan penanda halaman asli*, dan pemisah antarhalaman naskah ditandai garis tipis berlabel `hlm. N`. Naskah berukuran besar (seperti UU Cipta Kerja) mengirim *outline* penuh dan menunda akar lanjutan sebagai *stub* hingga digulir, di-*jump*, atau dimuat penuh via `/api/regulasi/nodes`.
- **Seluler (`< 1024px`):** Navigasi kapsul melayang di bagian bawah (`44px` minimum target sentuh) membuka drawer *Daftar Isi* atau bottom sheet *Dampak & Diskusi* dengan fokus awal pada tombol tutup, jebakan fokus `Tab`/`Shift+Tab`, kunci gulir latar, dan `inert` pada konten belakang. Satu instans panel kanan dimuat aktif pada satu waktu dengan cache penjelasan terpadu per ref pasal.
