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
  - `--radius-window` (`--cnl-r`): `14px` (Jendela *Vista* & kartu mengambang utama)
  - `--radius-bubble`: `12px` (Kartu percakapan/simulasi di dalam *The Window*)
  - `--radius-seg`: `9px` luar / `7px` tab aktif (*Sliding Segmented Control*)
  - `--radius-pill`: `999px` (Tombol CTA kapsul & *frosted-glass scenario chips*)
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
