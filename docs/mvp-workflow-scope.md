# Dokumentasi Workflow & Batasan Scope MVP — Juriscope

| Metadata | Keterangan |
| :--- | :--- |
| **Versi** | v1.1 |
| **Tanggal** | 8 Desember 2026 |
| **Status** | Acuan Batasan Scope MVP (*Scope Lock*) |
| **Metode Verifikasi** | Penelusuran langsung aplikasi berjalan (`http://localhost:3006`) menggunakan Playwright MCP dan inspeksi struktur `apps/web/src/app` |

> [!IMPORTANT]
> Dokumen ini mengunci **alur pengguna (*workflow*) yang sudah tersedia saat ini** sebagai batas ruang lingkup (*scope boundary*) MVP. Fitur atau perluasan alur di luar daftar **In-Scope** pada dokumen ini diklasifikasikan sebagai **Pasca-MVP** agar pengembangan tetap fokus menuju stabilitas demo dan penilaian.

---

## 1. Peta Alur Utama (*End-to-End Workflow*)

Aplikasi Juriscope terbagi menjadi **dua jalur akses** yang saling terhubung: **Jalur Publik** (tanpa login untuk penelusuran dan pembacaan perubahan) dan **Jalur Ruang Kerja Terautentikasi** (untuk penyimpanan koleksi, perbandingan draf mandiri, riwayat aktivitas, dan asisten hukum).

```mermaid
flowchart TD
    Home["/ (Beranda Publik)"] --> Jelajah["/jelajah (Jelajah & Cari)"]
    Home --> Pasal["/pasal/[slug] (Pratinjau Perubahan)"]
    Home --> About["/about (Tentang Juriscope)"]
    Cari["/cari?q=..."] -->|Redirect otomatis| Jelajah

    Jelajah -->|Klik judul regulasi| PasalBaca["/pasal/[slug]?mode=baca (Isi Regulasi Bersih)"]
    Jelajah -->|Klik Lihat Perubahan| Pasal["/pasal/[slug] (Diff Visual + Panel Persona)"]
    PasalBaca -->|Tombol Lihat Perubahan| Pasal
    Pasal -->|Tombol Baca Isi Regulasi| PasalBaca
    Jelajah -->|Hasil pencarian ?q=...| Regulasi["/regulasi/[...frbr] (Detail Naskah Resmi)"]
    Jelajah -->|Klik Masuk / Notifikasi| Masuk["/masuk (Login & Sesi Juri)"]

    Masuk -->|1-klik Masuk cepat sebagai Juri / Email / Google| Workspace["/ruang-kerja (Ringkasan Ruang Kerja)"]
    Daftar["/daftar"] --> Masuk

    Workspace --> Koleksi["/koleksi (Koleksi Saya)"]
    Workspace --> Bandingkan["/bandingkan (Input Bandingkan Versi)"]
    Workspace --> Asisten["/asisten (Tanya Juris)"]
    Workspace --> Aktivitas["/aktivitas (Aktivitas Saya)"]

    Bandingkan -->|Tinjau teks / Muat contoh cepat| BandingkanDetail["/bandingkan/[id] (Hasil Diff & Risiko)"]
    BandingkanDetail -->|Unduh| ExportPDF["API /api/export/rdpu/pdf"]
    BandingkanDetail -->|Tanya Juris| Asisten
    Asisten -->|Pilih sesi| AsistenDetail["/asisten/[id] (Sesi Percakapan)"]
```

---

## 2. Rincian Workflow yang Terverifikasi (In-Scope MVP)

### W1 — Beranda Publik (`/`)
- **Peran:** Pintu masuk utama publik tanpa login.
- **Alur Pengguna:**
  1. Mencari regulasi melalui bilah pencarian hero (*"Judul, topik, atau nomor pasal"*) atau memilih tombol **Topik populer** (`Upah & Ketenagakerjaan`, `Properti & Pertanahan`, `Pajak Digital`).
  2. Mengganti pratinjau regulasi interaktif (`Perizinan UMKM`, `Hak pengguna digital`, `Ketenagakerjaan`).
  3. Mengikuti alur panduan 4 langkah (*Temukan regulasi → Bandingkan versi → Pahami dampaknya → Baca perubahan*) dan pratinjau perbandingan kata (*word-level diff*).
  4. Membuka studi kasus langsung ke `/pasal/[slug]` (contoh: `/pasal/umkm-4`, `/pasal/umkm-7`) atau informasi produk di `/about`.

### W2 — Jelajah & Pencarian Terpadu (`/jelajah` & `/cari`)
- **Peran:** Pusat penelusuran perubahan terbaru dan pencarian peraturan.
- **Alur Pengguna:**
  1. Akses `/cari?q=...` otomatis diarahkan (*redirect*) ke `/jelajah?q=...`.
  2. Tanpa query pencarian, `/jelajah` menampilkan daftar **Perubahan Terbaru** (6 studi kasus kurasi) dengan filter topik (`Semua Terbaru`, `Upah & Ketenagakerjaan`, `Properti & Pertanahan`, `Pajak Digital`, `Pendidikan`, `Kesehatan`).
  3. Saat mencari kata kunci (`?q=UMKM`), daftar **Perubahan Terbaru** digantikan oleh **Hasil Pencarian** yang menampilkan jumlah kecocokan serta tautan ke naskah resmi `/regulasi/[...frbr]` (dilengkapi tombol **Kembali ke Perubahan Terbaru**).
  4. Bagian **Telusuri Berdasarkan Jenis Peraturan** menyediakan akses kategori (UU, PP, Perpres, Perppu, Peraturan Menteri/Lembaga, Perda).
  5. Tombol ikon lonceng (*Aktifkan notifikasi*) tersedia pada setiap kartu regulasi (membutuhkan sesi login).
  6. **Pemisahan Aksi Kartu:** Mengklik **judul regulasi** mengarah ke tampilan isi regulasi bersih tanpa diff visual (`/pasal/[slug]?mode=baca` atau `/regulasi/[...frbr]`), sedangkan mengklik **Lihat Perubahan** mengarah ke halaman diff visual + panel dampak persona (`/pasal/[slug]`).

### W3 — Pembaca Isi Regulasi & Pratinjau Perubahan Pasal (`/pasal/[slug]` & `?mode=baca`)
- **Peran:** Ruang baca regulasi 3-kolom untuk studi kasus kurasi (contoh terverifikasi: `/pasal/umkm-7`), dengan dua mode terpisah:
  - **Mode Baca (`/pasal/[slug]?mode=baca`, dari klik judul regulasi):** Menampilkan naskah bersih (`Naskah Utuh`) tanpa diff visual merah/hijau dan tanpa *Working Tree* `M/A/D`, serta menyediakan tombol **Lihat Perubahan** di header untuk berpindah ke halaman diff.
  - **Mode Perubahan (`/pasal/[slug]`, dari klik `Lihat Perubahan`):** Menampilkan diff visual (`Working Tree` `M/A/D` + `Unified View` / `Split View` + Zoom PDF-style) sekaligus **panel dampak ke persona ("Dampaknya Buat Saya")** secara langsung di kolom kanan (`Warga Umum`, `Pelaku UMKM`, `Pekerja Digital`, `Mahasiswa & Peneliti`) lengkap dengan disclaimer non-nasihat hukum, serta tombol **Baca Isi Regulasi** di header.
- **Alur Pengguna:**
  1. Navigasi via *breadcrumb* (`Jelajah → Jenis Peraturan → Nomor & Tahun`).
  2. Header menampilkan status/lencana risiko (`Perlu Diwaspadai`), metadata ringkas, tombol pindah mode (**Lihat Perubahan** / **Baca Isi Regulasi**), tombol **Simpan**, dan ikon lonceng notifikasi.
  3. Navigasi antar-tab dokumen: `Ringkasan`, `Isi Peraturan (N Pasal)`, `Riwayat Perubahan`, `Peraturan Terkait`, dan `Dokumen Resmi PDF`.
  4. Kolom kanan menampilkan **Dampaknya Buat Saya** (saat mode perubahan), `Identitas Resmi` (termasuk tautan JDIHN), dan `Relasi Peraturan`.

### W4 — Detail Regulasi Hasil Pencarian (`/regulasi/[...frbr]`)
- **Peran:** Halaman baca naskah resmi hasil pencarian FRBR (contoh terverifikasi: `/regulasi/akn/id/act/perpres/2021/10#pasal-6`).
- **Alur Pengguna:**
  1. Melihat metadata resmi (`Jenis`, `Nomor`, `Tahun`, `Penerbit`, `Status`).
  2. Menggunakan tombol **Simpan ke koleksi** atau membuka tautan eksternal **Naskah resmi** (`peraturan.go.id`).
  3. Menavigasi daftar pasal melalui panel **Daftar pasal** (dengan kotak **Cari pasal**) dan membaca isi naskah per pasal.

### W5 — Autentikasi & Sesi Penguji (`/masuk` & `/daftar`)
- **Peran:** Gerbang akses untuk fitur personal dan ruang kerja.
- **Alur Pengguna:**
  1. Login menggunakan **Email & Kata sandi**, **Lanjut dengan Google**, atau tombol 1-klik **Masuk cepat sebagai Juri** (langsung membuat sesi penguji `admin@juriscope.com` dan mengarahkan ke `/ruang-kerja`).
  2. Pendaftaran akun baru melalui `/daftar`.
  3. Halaman ruang kerja (`/ruang-kerja`, `/koleksi`, `/bandingkan`, `/asisten`, `/aktivitas`) mensyaratkan sesi aktif; saat sesi belum siap/belum login, halaman tidak menampilkan data ruang kerja.

### W6 — Ringkasan Ruang Kerja, Koleksi & Aktivitas (`/ruang-kerja`, `/koleksi`, `/aktivitas`)
- **Peran:** Dashboard personal pengguna/juri yang sudah masuk.
- **Alur Pengguna:**
  1. **`/ruang-kerja`:** Menampilkan akses cepat ke **Perbandingan terakhir**, sesi terakhir **Asisten hukum**, ringkasan **Koleksi saya** (tab filter: `Semua`, `Regulasi`, `Dokumen`, `Perbandingan`, `Hasil tersimpan`), dan ringkasan **Aktivitas saya**.
  2. **`/koleksi`:** Daftar item tersimpan dengan pencarian koleksi (`Cari di koleksi`), filter jenis koleksi via query parameter (`?jenis=regulation|document|comparison|saved_result`), dan pintasan **Unggah dokumen** (`/bandingkan`).
  3. **`/aktivitas`:** Riwayat partisipasi pengguna dengan filter `Semua`, `Draf`, `Terbit`, dan `Dukungan` (serta *empty state* terarah ke `/jelajah`).

### W7 — Bandingkan Versi / Sandbox (`/bandingkan` & `/bandingkan/[id]`)
- **Peran:** Alat perbandingan mandiri dua versi dokumen/teks peraturan.
- **Alur Pengguna:**
  1. Pada `/bandingkan`, pengguna mengisi **Versi lama** dan **Versi baru** melalui mode **Unggah PDF** (teks dapat disalin, maks. 4 MB) atau **Tempel teks**, atau menekan **Muat contoh cepat** lalu **Tinjau teks**.
  2. Pada hasil tersimpan `/bandingkan/[id]` (contoh terverifikasi: `/bandingkan/6d167f11-ab9c-8f1f-81ff-c08bad5eb769`), pengguna dapat:
     - Melihat ringkasan jumlah bagian berubah dan temuan **Perlu Diwaspadai** (`Rincian ringkasan`).
     - Berpindah mode tampilan **Berdampingan** (*Split*) dan **Terpadu** (*Unified*).
     - Memilih pasal pada **Daftar pasal** (dengan filter **Hanya berubah**).
     - Membaca sorotan kata **Dihapus** (`-`) dan **Ditambah** (`+`) serta daftar risiko di panel **Perlu Diwaspadai** (lencana tingkat risiko seperti `Kritis` + penjelasan pergeseran kata modal).
     - Mengekspor dokumen melalui tombol **Unduh Surat Masukan (PDF)** atau melanjutkan diskusi lewat tombol **Tanya Juris**.

### W8 — Asisten Hukum "Tanya Juris" (`/asisten` & `/asisten/[id]`)
- **Peran:** Antarmuka tanya jawab hukum berbasis konteks regulasi.
- **Alur Pengguna:**
  1. Pada `/asisten`, pengguna melihat panel kiri riwayat percakapan (`Hari ini`), tombol **Percakapan baru**, kolom input *"Tanya tentang pasal ini"*, dan 3 tombol contoh pertanyaan hukum siap klik.
  2. Setiap jawaban disertai catatan pengingat: *"Jawaban dapat keliru, periksa sumbernya."*
  3. **Batasan Teknis Teramati Saat Ini:** Saat pengujian langsung, akses langsung ke `/asisten/[id]` menghasilkan respons HTTP `500 Internal Server Error` (perlu ditangani dalam lingkup stabilisasi MVP).

### W9 — Halaman Informasi (`/about`)
- **Peran:** Informasi latar belakang Juriscope dan kredit foto.

---

## 3. Matriks Batasan Scope MVP (*In-Scope* vs *Out-of-Scope*)

| Area | Termasuk Scope MVP Saat Ini (*In-Scope*) | Di Luar Scope MVP (*Out-of-Scope / Pasca-MVP*) |
| :--- | :--- | :--- |
| **Katalog & Pencarian** | Beranda `/`, `/jelajah` (Perubahan Terbaru + Pencarian `?q=...` + Filter topik & jenis), redirect `/cari` → `/jelajah`, detail `/pasal/[slug]` & `/regulasi/[...frbr]`. | Crawling/sinkronisasi otomatis *real-time* seluruh portal JDIH daerah/kementerian; langganan email/push notifikasi otomatis penuh. |
| **Perbandingan & Analisis Risiko** | `Unified View` & `Split View`, *Working Tree* (`M/A/D`), zoom PDF-style, *word-level diff*, deteksi risiko (*Perlu Diwaspadai*), serta `/bandingkan` (input PDF ≤ 4 MB / teks + contoh cepat) & `/bandingkan/[id]`. | OCR untuk PDF hasil pindaian (*scanned image PDF*); perbandingan lebih dari 2 versi sekaligus (*multi-way diff*). |
| **Asisten AI (Tanya Juris)** | Halaman `/asisten` dengan daftar riwayat percakapan, input pertanyaan, contoh pertanyaan, dan integrasi dari `/bandingkan/[id]`. *(Catatan: perbaikan bug 500 pada `/asisten/[id]` masuk target stabilisasi MVP).* | Pelatihan model hukum sendiri (*fine-tuning*), konsultasi hukum mengikat, atau agen otonom lintas dokumen tanpa batas konteks. |
| **Partisipasi & Ekspor** | Riwayat aktivitas `/aktivitas` (Draf, Terbit, Dukungan), ekspor **Unduh Surat Masukan (PDF)** dari `/bandingkan/[id]`, API komentar/upvote/RDPU/fact-card yang sudah tersedia di `apps/web/src/app/api`. | Moderasi komunitas tingkat lanjut oleh admin/instansi pemerintah, verifikasi KTP/NIK, dan integrasi langsung ke sistem e-Legislasi DPR/DPRD. |
| **Autentikasi & Ruang Kerja** | Login Email/Google + 1-klik **Masuk cepat sebagai Juri**, `/ruang-kerja`, `/koleksi` (filter jenis & pencarian). | Manajemen organisasi/tim multi-pengguna (*RBAC enterprise*), pengaturan profil/billing kompleks. |

---

## 4. Ringkasan Endpoint API Pendukung MVP

Berdasarkan struktur `apps/web/src/app/api`, endpoint berikut menjadi batas layanan backend untuk MVP saat ini:
- **Autentikasi:** `/api/auth/[...all]`
- **Penemuan & Katalog:** `/api/discovery/search`
- **Ruang Kerja & Koleksi:** `/api/workspace/summary`, `/api/collection`, `/api/collection/[id]`, `/api/activity`
- **Perbandingan & Sandbox:** `/api/comparisons`, `/api/comparisons/[id]`, `/api/sandbox/analyze`, `/api/uploads`, `/api/uploads/[id]`
- **AI & Asisten:** `/api/ai/explain`, `/api/ai/polish`, `/api/chat/sessions`, `/api/chat/sessions/[id]`, `/api/chat/sessions/[id]/messages`
- **Partisipasi & Ekspor:** `/api/comments`, `/api/comments/[id]`, `/api/comments/[id]/publish`, `/api/comments/[id]/upvote`, `/api/export/rdpu`, `/api/export/rdpu/pdf`, `/api/og/fact-card`

---

## 5. Catatan Pengembangan Selanjutnya (*Next Iteration Notes*)

- **Riwayat Sementara Bandingkan Versi (TTL / Auto-Expire):**
  - Tambahkan riwayat (*history*) hasil perbandingan versi pada fitur `/asisten?alat=bandingkan` agar pengguna dapat membuka kembali perbandingan yang baru dijalankan tanpa harus langsung menyimpannya secara permanen ke Koleksi.
  - Entri riwayat yang **tidak disimpan** oleh pengguna akan otomatis kedaluwarsa dan dihapus setelah beberapa hari (misalnya TTL 3–7 hari), dilengkapi penanda sisa masa simpan dan tombol cepat **Simpan permanen** ke Koleksi.
