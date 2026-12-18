# Daftar Fitur & Halaman — Juriscope

| Metadata | Keterangan |
| :--- | :--- |
| **Versi** | v1.7 |
| **Acuan** | [PRD.md](PRD.md) v1.7 · [DESIGN.md](DESIGN.md) |
| **Tanggal** | 12 Desember 2026 |

> [!NOTE]
> Label UI memakai bahasa ramah warga sesuai AGENTS.md §4 (misal "Lihat Perubahan", "Perlu Diwaspadai", "Dampaknya Buat Saya", "Unduh Surat Masukan (PDF)"). Kolom **Login** = apakah fitur butuh sesi `Better Auth`.

---

## 1. Daftar Fitur

### F1 — Katalog Regulasi, Beranda & Jelajah (FR-01)
| ID | Fitur | Label UI | Login | Prioritas |
| :--- | :--- | :--- | :---: | :---: |
| F1.1 | Hero beranda: pencarian langsung regulasi + statistik cepat temuan perubahan | "Cari regulasi" | ❌ | P0 |
| F1.2 | Kartu 3 studi kasus (judul, kategori Nasional/Daerah, status Rancangan/Berlaku, jumlah pasal berubah & berisiko tinggi) | "Buka Regulasi" | ❌ | P0 |
| F1.3 | Tombol pintas ke Sandbox / Bandingkan versi | "Uji Draf Sendiri" | ❌ | P0 |
| F1.4 | Halaman Jelajah & Pencarian Terpadu (`/jelajah` & `/jelajah?q=...`): pencarian peraturan langsung (autocomplete + pintasan `/`, hasil pencarian tampil langsung di halaman Jelajah menggantikan daftar **Perubahan Terbaru**), filter topik & jenis peraturan | "Cari Peraturan" / "Perubahan Terbaru" | ❌ | P1 |
| F1.5 | Pemantauan / notifikasi perubahan peraturan pada halaman Jelajah | Ikon Lonceng (`Bell`) | ✅ | P1 |

### F2 — Parser & Perbandingan Pasal (FR-02, Non-AI)
| ID | Fitur | Label UI | Login | Prioritas |
| :--- | :--- | :--- | :---: | :---: |
| F2.1 | Parser hierarki `BAB → Bagian → Pasal → Ayat → Huruf` | — | ❌ | P0 |
| F2.2 | Split View (Lama kiri, Baru kanan) | "Lihat Berdampingan" | ❌ | P0 |
| F2.3 | Unified View (merah/hijau gabungan; otomatis di < 1024px) | "Lihat Gabungan" | ❌ | P0 |
| F2.4 | Sorot perubahan tingkat kata/frasa + pasal baru/dihapus utuh | "Lihat Perubahan" | ❌ | P0 |
| F2.5 | Pohon navigasi Bab/Pasal + filter `Semua Pasal` / `Hanya Berubah` / `Risiko Tinggi` | "Daftar Pasal" | ❌ | P0 |

### F3 — Pemindai Risiko & Pasal Karet (FR-03, Non-AI)
| ID | Fitur | Label UI | Login | Prioritas |
| :--- | :--- | :--- | :---: | :---: |
| F3.1 | Deteksi pergeseran kata modal (`wajib → dapat`, `dilarang → dikecualikan`, dst.) | "Perlu Diwaspadai" | ❌ | P0 |
| F3.2 | Deteksi frasa multitafsir / delegasi tanpa batas waktu | "Perlu Diwaspadai" | ❌ | P0 |
| F3.3 | Deteksi perubahan angka sanksi, denda, tarif, masa pidana | "Perlu Diwaspadai" | ❌ | P0 |
| F3.4 | Badge `Rendah` / `Sedang` / `Kritis` + alasan aturan yang terpicu | "Kenapa ditandai?" | ❌ | P0 |

### F4 — Graf Rujukan & Kemiripan Topik (FR-04, Non-AI)
| ID | Fitur | Label UI | Login | Prioritas |
| :--- | :--- | :--- | :---: | :---: |
| F4.1 | Ekstraksi rujukan internal & eksternal | — | ❌ | P0 |
| F4.2 | Kemiripan topik antar-pasal (`nlp-matcher` TF-IDF + Cosine) | — | ❌ | P1 |
| F4.3 | Graf interaktif `@xyflow/react` (zoom, pan, klik node; garis solid = rujukan, putus-putus = kemiripan) | "Peta Keterkaitan" | ❌ | P0 |
| F4.4 | *Ripple highlight* node saat pasal dipilih di diff | — | ❌ | P1 |

### F5 — Lapisan AI Grounded (FR-05)
| ID | Fitur | Label UI | Login | Prioritas |
| :--- | :--- | :--- | :---: | :---: |
| F5.1 | Pilih 1 dari 4 persona (Warga Umum, Mahasiswa, Pekerja/Gig Worker, Pelaku UMKM) | "Dampaknya Buat Saya" | ❌ | P0 |
| F5.2 | Penjelasan JSON terstruktur (Inti Perubahan, Dampak, Perlu Diwaspadai, Kutipan Bukti) terkunci pada pasal aktif | — | ❌ | P0 |
| F5.3 | Cache Neon untuk 3 studi kasus + fallback deterministik saat API gagal | — | ❌ | P0 |
| F5.4 | Perapi Aspirasi: bahasa santai → kalimat resmi RDPU, pratinjau dapat disunting | "Rapikan Masukan Saya" | ✅* | P1 |
| F5.5 | Disclaimer "bukan nasihat hukum" di setiap hasil AI | — | ❌ | P0 |

\* Perapi dapat dipakai tanpa login; hanya **mengirim** hasilnya sebagai komentar yang butuh login.

### F6 — Partisipasi Publik & Ekspor (FR-06)
| ID | Fitur | Label UI | Login | Prioritas |
| :--- | :--- | :--- | :---: | :---: |
| F6.1 | Utas komentar per pasal (baca) | "Suara Warga" | ❌ | P0 |
| F6.2 | Tulis komentar: sikap `Dukung` / `Usul Revisi` / `Tolak` + usulan redaksi | "Beri Masukan" | ✅ | P0 |
| F6.3 | Upvote (1 akun = 1 vote) | "Dukung Masukan Ini" | ✅ | P0 |
| F6.4 | Login Google/Email + tombol 1-klik Penguji Demo (`is_demo = true`) | "Masuk sebagai Penguji (Demo)" | — | P0 |
| F6.5 | Moderasi: rate limit, panjang 10–1500 karakter, sanitasi XSS, filter kasar/SARA/spam | — | — | P0 |
| F6.6 | Klasterisasi aspirasi otomatis (`nlp-matcher`) + ringkasan konsensus | "Ringkasan Suara Warga" | ❌ | P1 |
| F6.7 | Ekspor PDF Kertas Posisi RDPU (`@react-pdf/renderer`) | "Unduh Surat Masukan (PDF)" | ❌ | P0 |
| F6.8 | Ekspor PNG Fact-Card per pasal (`next/og`) | "Bagikan Kartu Fakta" | ❌ | P1 |

### F7 — Sandbox "Uji Draf Sendiri" (FR-07)
| ID | Fitur | Label UI | Login | Prioritas |
| :--- | :--- | :--- | :---: | :---: |
| F7.1 | Dua area input Versi Lama & Baru (teks atau PDF, `unpdf`, maks. 4 MB / 50.000 karakter) | "Tempel Teks / Unggah PDF" | ❌ | P0 |
| F7.2 | Tombol 1-klik sampel | "Muat Contoh Cepat" | ❌ | P0 |
| F7.3 | Hasil live: diff, risiko, graf (reuse komponen Workspace) | "Lihat Perubahan" | ❌ | P0 |
| F7.4 | Fallback per paragraf bernomor & peringatan PDF scan/terkunci | — | ❌ | P1 |

### F8 — Lintas Halaman (NFR)
| ID | Fitur | Prioritas |
| :--- | :--- | :---: |
| F8.1 | Layout responsif: 3-Pane (≥ 1024px) / tab `Daftar Pasal · Perubahan · Analisis & Graf` (< 1024px) | P0 |
| F8.2 | Kontras WCAG AA, font lokal `Newsreader` + `Instrument Sans` + `JetBrains Mono` | P0 |
| F8.3 | Progressive disclosure (ringkasan dulu, graf/Sandbox di tab lanjutan) | P0 |
| F8.4 | FCP < 1,5 dtk; parse + diff 100 pasal < 500 ms | P0 |

---

## 2. Daftar Halaman (Next.js App Router — `apps/web/src/app`)

| # | Route | File | Status | Login | Isi / Fitur |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | `/` | `(marketing)/page.tsx` | ✅ Ada | ❌ | Beranda + Pencarian Hero + Katalog: F1.1–F1.3 |
| 2 | `/jelajah` | `(regulasi)/jelajah/page.tsx` | ✅ Ada | ❌ (notifikasi ✅) | Jelajah & Pencarian Terpadu: pencarian peraturan (`?q=...` menampilkan hasil langsung menggantikan **Perubahan Terbaru**; route `/cari` dialihkan ke `/jelajah`), seluruh hasil pencarian katalog lokal & Pasal.id mengarah ke `/pasal/...` (`?mode=baca#pasal-N` saat klik judul/autocomplete, `#pasal-N` saat klik `Lihat Perubahan →`), tombol lonceng notifikasi wajib login (F1.5), & telusuri per jenis peraturan |
| 3 | `/about` | `(marketing)/about/page.tsx` | ✅ Ada | ❌ | Tentang Juriscope: masalah, SDG 16, Putusan MK 91/2020, cara kerja Hybrid (Engine + AI), sumber data resmi, disclaimer |
| 4 | `/pasal/[...slug]` | `(regulasi)/pasal/[...slug]/page.tsx` | ✅ Ada | ❌ (simpan, diskusi & notifikasi ✅) | **Workspace Terpadu 3-Kolom Konteks 1**: menangani slug katalog lokal (`/pasal/umkm-7`, dst.) sekaligus FRBR regulasi resmi Pasal.id (`/pasal/akn/id/...`) dengan mesin ekstraksi PDF naskah asli (`getOfficialDocument` + progressive loading `/api/regulasi/nodes`), mode `?mode=baca` (*Naskah Utuh*) ↔ default **Mode Perubahan Otomatis** (`/api/regulasi/diff` — *auto-pairing* peraturan perubahan & induk secara kronologis + snapshot multi-tahap, panel **Pasal yang Berubah** `M`/`A`/`D`/`W` + `+N -M`, tampilan `Tampilan Gabungan`, `Berdampingan` sejajar per pasal pada desktop ≥ 1024px, & `Naskah Asli`, *Pemilih Versi / Ganti Pembanding* inline + parameter `?pembanding=...`), panel **Perlu Diwaspadai**, **Dampaknya Buat Saya** dua-versi via `/api/ai/explain` (`diffStatus` + cache terisolasi), `Identitas Resmi`, & `Relasi Peraturan`, 6 sub-tab (`Ringkasan`, `Isi Peraturan`, `Riwayat Perubahan`, `Peraturan Terkait` + `CitationGraphPanel`, `Diskusi` + `ArticleDiscussionPanel`, `Dokumen Resmi PDF`), tombol ekspor RDPU PDF & Kartu Fakta PNG dua-versi tanpa login, aksi per pasal (`Salin tautan`, `Salin teks`, `Tanya Juris`), laci/sheet mobile `< 1024px`, Zoom `75%–150%`, serta redirect kompatibilitas dari `/regulasi/[...frbr]` → `/pasal/[...frbr]?mode=baca` |
| 5 | `/sandbox` | `(regulasi)/sandbox/page.tsx` | ⏳ Belum | ❌ | Uji Draf Sendiri: F7.1–F7.4, hasil memakai komponen Workspace |
| 6 | `/masuk` | `(auth)/masuk/page.tsx` | ⏳ Belum | — | Login Google/Email + tombol 1-klik Penguji Demo (F6.4). Bisa juga dibuka sebagai modal dari Workspace |
| 7 | `/not-found` | `not-found.tsx` | ⏳ Belum | ❌ | 404 ramah + tautan ke katalog & Sandbox |
| 8 | `error` | `error.tsx` | ⏳ Belum | ❌ | Error boundary global dengan pesan non-teknis |

> [!TIP]
> Opsional (P2): `/pasal/[slug]/graf` sebagai tampilan graf layar penuh, dan `/pasal/[slug]/cetak` untuk pratinjau Surat Masukan sebelum diunduh.

### Route API Pendukung (dari PRD §7)
| Endpoint | Dipakai oleh halaman |
| :--- | :--- |
| `/api/auth/[...all]` | `/masuk`, Workspace (komentar/upvote) |
| `/api/regulations` | `/` |
| `/api/regulations/[slug]` | `/pasal/[slug]` |
| `/api/regulasi/nodes` | `/pasal/[...slug]` (progressive loading struktur naskah resmi PDF) |
| `/api/regulasi/diff` | `/pasal/[...slug]` (auto-pairing versi & diff otomatis naskah resmi PDF) |
| `/api/ai/explain` | `/pasal/[slug]` (tab Dampaknya Buat Saya) |
| `/api/ai/polish` | `/pasal/[slug]` (form Beri Masukan) |
| `/api/comments` · `/api/comments/[id]/upvote` | `/pasal/[slug]` (tab Suara Warga) |
| `/api/og/fact-card` | `/pasal/[slug]` (Bagikan Kartu Fakta) |
| `/api/sandbox/analyze` | `/sandbox` |

---

## 3. Alur Demo Juri (≤ 3 menit)

```mermaid
flowchart LR
    A["Beranda /"] --> B["Buka studi kasus /pasal/uu-ite"]
    B --> C["Filter Risiko Tinggi + Lihat Perubahan"]
    C --> D["Dampaknya Buat Saya (persona)"]
    D --> E["Peta Keterkaitan"]
    E --> F["Masuk sebagai Penguji (Demo) + Beri Masukan"]
    F --> G["Unduh Surat Masukan (PDF) / Kartu Fakta (PNG)"]
    A --> H["Uji Draf Sendiri /sandbox"]
    H --> I["Muat Contoh Cepat"]
```
