# DESIGN.md — Sistem Desain & Panduan Visual (Juriscope)

Dokumen ini mendefinisikan bahasa visual, token warna, tipografi, tata letak, dan standar komponen untuk **Juriscope**, terinspirasi dari estetika jurnal hukum modern dan *editorial legal-tech* ala **[Harvey AI](https://www.harvey.ai/)** yang dipadukan dengan kejelasan antarmuka ramah warga (*Citizen-First UX*).

---

## 1. Filosofi Visual (*Editorial Authority meets Citizen Clarity*)

1. **Jauh dari Klise Hukum Konvensional:** Menghindari ikonografi klise (palu hakim, timbangan emas) atau dekorasi neon berlebihan. Juriscope tampil tenang, berwibawa, dan tepercaya seperti publikasi hukum modern.
2. **Kertas & Tinta Hangat (*Warm Paper & Ink*):** Mengadopsi pendekatan *harvey.ai* yang memakai latar putih gading hangat (`#FAFAF9` / `#F7F6F4`) dan tinta arang gelap (`#0F0E0D`) alih-alih putih/hitam digital yang menyilaukan mata saat membaca teks pasal panjang.
3. **Presisi Geometris & Ruang Napas:** Menggunakan *corner radius* yang terkendali (`4px–8px` untuk tombol, input, dan kartu fungsional), garis batas tipis `1px`, dan *whitespace* yang lega agar informasi hukum yang padat tetap mudah dicerna semua kalangan.
4. **Ramah Semua Kalangan (*Progressive Disclosure*):** Kontras tinggi, hierarki jelas, dan label berbahasa sehari-hari (*"Lihat Perubahan"*, *"Perlu Diwaspadai"*, *"Dampaknya Buat Saya"*).

---

## 2. Palet Warna (*Color Tokens*)

### 2.1 Permukaan & Teks (*Warm Monochrome Base*)
| Token | Nilai Hex | Penggunaan |
| :--- | :--- | :--- |
| `--bg-canvas` | `#FAFAF9` | Latar utama halaman (putih kertas hangat) |
| `--bg-surface` | `#FFFFFF` | Permukaan kartu utama, panel *diff*, dan modal |
| `--bg-subtle` | `#F7F6F4` | Latar panel sekunder, sidebar kiri, dan area kutipan |
| `--bg-muted` | `#F2F1F0` | Latar *hover*, *chip* netral, dan *input* pasif |
| `--text-primary` | `#0F0E0D` | Teks utama, judul, dan isi pasal (*warm charcoal ink*) |
| `--text-secondary` | `#57534E` | Subjudul, metadata pasal, dan deskripsi pendukung |
| `--border-subtle` | `#E7E5E4` | Garis pemisah tipis `1px` antar-panel dan kartu |

### 2.2 Aksen Primer & Semantik (*Precision Legal Accents*)
| Token | Nilai Hex | Penggunaan |
| :--- | :--- | :--- |
| `--accent-primary` | `#1A5BDB` | Tombol aksi utama, tab aktif, garis rujukan graf solid |
| `--accent-primary-hover` | `#1548B3` | Kondisi *hover* tombol primer |
| `--accent-soft` | `#EFF4FF` | Latar *badge* aktif dan sorotan pilihan persona |
| `--diff-add-bg` | `#ECFDF5` | Latar teks penambahan pada *Diff Viewer* |
| `--diff-add-text` | `#14764D` | Teks penambahan & status aman (*Forest Green*) |
| `--diff-del-bg` | `#FEF2F2` | Latar teks penghapusan pada *Diff Viewer* |
| `--diff-del-text` | `#B91C1C` | Teks penghapusan & label perubahan kritis |
| `--risk-warn-bg` | `#FFFBEB` | Latar peringatan indikasi pasal karet / multitafsir |
| `--risk-warn-text` | `#B45309` | Teks peringatan & *badge* risiko sedang |

---

## 3. Tipografi (*Editorial Pairing*)

Mengadaptasi pasangan *High-Contrast Serif + Neutral Sans-Serif* milik Harvey (`TWK Ghost` + `ABC Diatype`) menggunakan font web terbuka yang optimal di Next.js (`next/font/google`):

| Peran | Font Family | Skala & Karakteristik |
| :--- | :--- | :--- |
| **Display & Judul Regulasi** | **`Newsreader`** *(atau `Source Serif 4`)* | *Tracking* rapat (`-0.015em`), *weight* `500–600`. Dipakai untuk judul utama halaman (`40–56px` di desktop) dan tajuk nama RUU/Perda agar berwibawa. |
| **Antarmuka & Teks Pasal** | **`Plus Jakarta Sans`** *(atau `Inter`)* | Netral dan sangat terbaca. Isi pasal & penjelasan awam memakai `15–16px` dengan `line-height: 1.65` dan lebar kolom baca maksimal `65–72ch`. |
| **Nomor Pasal & Kode Diff** | **`JetBrains Mono`** | Dipakai untuk penomoran (`Pasal 27`, `Ayat (3)`), label status, serta angka nominal denda dengan `font-variant-numeric: tabular-nums`. |

---

## 4. Tata Letak, Grid & Geometri Komponen

1. **Grid & Spasi:**
   - Mengikuti kelipatan dasar **`4px`** (`4, 8, 12, 16, 24, 32, 48, 64, 96`).
   - Lebar maksimum kontainer halaman utama: `1376px` dengan *padding* horizontal responsif (`16px` mobile, `32px` desktop).
2. **Radius & Kedalaman (*Elevation*):**
   - **Tombol, Input & Badge:** `rounded-[4px]` hingga `rounded-[6px]` untuk kesan presisi tinggi.
   - **Kartu & Panel Workspace:** `rounded-[8px]` dengan `border: 1px solid #E7E5E4` dan bayangan sangat halus (`0 1px 2px rgba(15, 14, 13, 0.04)`).
3. **Tata Letak *Workspace* Adaptif:**
   - **Desktop (`>= 1024px`):** *3-Pane Workspace* (`20%` Daftar Pasal | `50%` Lihat Perubahan + Komentar *Inline* | `30%` Dampaknya Buat Saya + Risiko + Graf).
   - **Tablet & Seluler (`< 1024px`):** Navigasi tab atas (`Daftar Pasal` | `Lihat Perubahan` | `Analisis & Graf`) + *Split View* otomatis menjadi *Unified View* vertikal.

---

## 5. Komponen Kunci & Mikro-Interaksi

- **Transisi Halus & Cepat:** Durasi `150ms–200ms` (`cubic-bezier(0.16, 1, 0.3, 1)`) untuk perpindahan tab, *hover* kartu, dan sorotan node graf.
- **Kartu Studi Kasus (Beranda):** Menampilkan judul serif, kategori (*Nasional/Daerah*), ringkasan angka perubahan (`tabular-nums`), dan tombol langsung masuk tanpa login (*Zero-Friction*).
- **Blok *Diff* Pasal:** Penambahan diberi latar `#ECFDF5` tanpa garis bawah berlebihan; penghapusan diberi latar `#FEF2F2` dan *strikethrough* tipis agar tidak melelahkan mata.
- **Kutipan Bukti Terhubung:** Mengeklik kutipan pasal di panel kanan (*Dampaknya Buat Saya*) otomatis menggulir dan menyorot baris pasal terkait di panel tengah.

---

## 6. Implementasi Teknis di Proyek
- Dibangun di `apps/web` menggunakan **Tailwind CSS** + **Radix UI / shadcn/ui** primitives (*selaras dengan stack modern seperti Harvey*).
- Seluruh token warna dan font di atas didefinisikan di `tailwind.config.ts` / `globals.css` agar konsisten di semua halaman (*Beranda*, *Workspace*, *Sandbox*, dan *Template Export PDF/PNG*).
