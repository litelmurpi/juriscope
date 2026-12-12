# Peta Frame FigCraft -> Route -> Komponen (`docs/figcraft-frame-map.md`)

Dokumen ini memetakan seluruh 55 frame pada **`Juriscope - Alur Fitur.figcraft`** (halaman `05 · Alur Fitur Juriscope`, selaras dengan `Juriscope - Dashboard.figcraft`, `Juriscope - Alur Desktop.figcraft`, dan `Juriscope - Alur Mobile.figcraft`) ke route App Router, komponen, dan status implementasi. Dokumen ini juga menjadi kontrak navigasi bagi worker perbandingan dan worker integrasi.

---

## 1. Kontrak Navigasi Utama

### 1.1 Menu Navigasi Workspace (`WorkspaceShell`)
Urutan menu pada sidebar desktop (`>= 1024px`, mengacu ke Frame `00 · Dashboard • Desktop`) dan menu seluler (`< 1024px`, Frame `22 · Menu ruang kerja • HP`):

| Label UI | Route Tujuan | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| **Ringkasan** | `/ruang-kerja` | Perlu sesi | Halaman utama ruang kerja pengguna (`Ruang kerja saya`) |
| **Koleksi saya** | `/koleksi` | Perlu sesi | Regulasi tersimpan, dokumen unggahan, dan hasil perbandingan/ekspor |
| **Bandingkan versi** | `/bandingkan` | Publik (simpan perlu sesi) | Alur unggah PDF / tempel teks dan perbandingan dua versi |
| **Tanya Juris** | `/asisten` | Perlu sesi | Tanya jawab kontekstual berbasis pasal rujukan |
| **Aktivitas saya** | `/aktivitas` | Perlu sesi | Draf usulan redaksi, komentar terbit, dan dukungan |
| **Jelajahi regulasi** | `/jelajah` | Publik | Halaman terpadu penelusuran & pencarian katalog regulasi publik (`/cari` dialihkan ke `/jelajah`) |
| **Masuk / Sesi** | `/masuk?callbackURL=<route>` | Publik | Pengalihan otomatis memakai `safeCallbackURL` dari `components/auth/callback-url.ts` |

### 1.2 Kontrak Navigasi untuk Worker Perbandingan
- Dari `/ruang-kerja`:
  - CTA **Bandingkan versi** -> `/bandingkan`
  - Kartu **Lanjutkan perbandingan** (bila sudah ada perbandingan terakhir) -> `lastComparison.href` (default `/bandingkan` atau `/bandingkan/[id]`); bila akun baru -> tombol **Bandingkan dua versi** -> `/bandingkan`
  - Input **Cari di koleksi** -> filter langsung pada `/koleksi?q=<kata>` atau pencarian koleksi pribadi
  - Widget **Asisten hukum (Juris)** -> `/asisten` (atau `/asisten?session=<id>`)
- Dari `/koleksi`:
  - Setiap item membuka sumber/versi tepatnya lewat `item.href` dari data (mis. `/regulasi/...`, `/pasal/...`, `/bandingkan/[id]`, atau pratinjau dokumen).
  - CTA **Unggah dokumen** -> `/bandingkan`
  - CTA empty state **Jelajahi regulasi** -> `/jelajah`
- Dari `/aktivitas`:
  - Setiap entri draf/komentar/dukungan membuka tautan pasal/diskusi lewat `item.href` dari data (mis. `/pasal/[slug]` atau `/regulasi/[...frbr]`).

---

## 2. Matriks Frame -> Route -> Komponen -> Status

Keterangan status:
- **Dibangun (T3)**: Diimplementasikan penuh dengan state kosong, loading/error, responsif desktop/HP, dan wiring siap integrasi via `apps/web/src/app/(workspace)/_data.ts`.
- **Shell placeholder (T3)**: Route dan shell layout tersedia di `(workspace)` untuk menjaga navigasi tanpa dead-link; isi fitur menunggu worker perbandingan/asisten.
- **Sudah ada (Publik/Auth)**: Sudah ada sebelum T3 dan dipertahankan perilaku/layout-nya.
- **Menunggu worker perbandingan / integrasi**: Target implementasi worker perbandingan, AI, diskusi, atau ekspor berikutnya.

| No | Frame Desktop (`1440px`) | Frame HP (`393px`) | Route Target | Komponen Utama | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 00 | `00 · Dashboard • Desktop` (`#2033`, `1440x916`; juga `Dashboard • Desktop 1440`) | `00 · Dashboard • HP` (`#2144`, `393x1374`; juga `Dashboard • Mobile 393`) | `/ruang-kerja` | `WorkspaceShell`, `WorkspaceOverview` (`apps/web/src/components/workspace/`) | **Dibangun (T3)** |
| 01 | `01 · Katalog regulasi` (`#2`, `1440x780`) | `01 · Katalog regulasi • HP` (`#1135`, `393x650`) | `/jelajah` *(menggabungkan pencarian `/cari` & katalog perubahan terbaru)* | `JelajahPage`, `JelajahView` (`apps/web/src/app/(regulasi)/jelajah/`) | **Dibangun (`/jelajah`)**; `/cari` dialihkan otomatis ke `/jelajah`; seluruh hasil pencarian (lokal & Pasal.id) menuju `/pasal/...` (`?mode=baca#pasal-N` atau `#pasal-N`) |
| 02 | `02 · Bandingkan versi` (`#63`, `1440x740`) | `02 · Bandingkan versi • HP` (`#1171`, `393x780`) | `/bandingkan` | `WorkspaceShell`, `CompareWorkspace` | **Dibangun (T5)** — unggah PDF `<= 4 MB` & tempel teks, muat contoh cepat |
| 03 | `03 · Tinjau teks sebelum banding` (`#121`, `1440x670`) | `03 · Tinjau teks sebelum banding • HP` (`#1207`, `393x690`) | `/bandingkan` (langkah tinjau teks) | `CompareWorkspace` (step `review`) | **Dibangun (T5)** — teks hasil ekstraksi/tempelan dapat disunting sebelum analisis |
| 04 | `04 · Foto / PDF scan` (`#174`, `1440x740`) | `04 · Foto / PDF scan • HP` (`#1238`, `393x780`) | `/bandingkan` (state error PDF scan) | `CompareWorkspace` (error recovery per sisi) | **Dibangun (T5)** — mengarahkan ke `Tempel teks` tanpa membuang sisi valid |
| 05 | `05 · Hasil perbandingan pribadi` (`#227`, `1440x790`) | `05 · Hasil perbandingan pribadi • HP` (`#1269`, `393x720`) | `/bandingkan` & `/bandingkan/[id]` | `ComparisonDiffView` | **Dibangun (T5)** — desktop berdampingan (`>=1024px`), HP terpadu (`<1024px`), non-warna + `Perlu Diwaspadai` |
| 06 | `06 · Workspace pasal publik` (`#311`, `1440x790`) | `06 · Workspace pasal publik • HP` (`#1301`, `393x720`) | `/pasal/[...slug]` *(katalog lokal & FRBR Pasal.id; `/regulasi/[...frbr]` dialihkan ke `/pasal/[...frbr]?mode=baca`)* | `UnifiedPasalPage`, `RegulationPreviewView`, `OfficialPasalView` (`apps/web/src/app/(regulasi)/pasal/[...slug]/`) | **Disatukan di `/pasal/[...slug]`** — slug katalog lokal & naskah resmi ekstraksi PDF Pasal.id (`/api/regulasi/nodes`) tampil dalam satu workspace 3-kolom Konteks 1 dengan mode `?mode=baca` ↔ perubahan |
| 07 | `07 · Peta graf` (`#395`, `1440x760`) | `07 · Peta graf • HP` (`#1333`, `393x773`) | Tab `Rujukan` (`?tab=rujukan`) di `/regulasi/[...frbr]` | `CitationGraphPanel` (`@xyflow/react` + `@juriscope/legal-engine`) | **Dibangun (T7b)** — rujukan eksplisit (garis utuh) & kemiripan topik TF-IDF (garis putus-putus) |
| 08 | `08 · Dampak, sumber dan fallback` (`#444`, `1440x790`) | `08 · Dampak, sumber dan fallback • HP` (`#1360`, `393x809`) | Tab `Dampaknya Buat Saya` di `/regulasi/[...frbr]` | `ArticleImpactPanel` (`/api/ai/explain`) | **Dibangun (T7b)** — 4 persona, label mode fallback jelas, kutipan sumber, & disclaimer |
| 09 | `09 · Diskusi pasal` (`#497`, `1440x790`) | `09 · Diskusi pasal • HP` (`#1386`, `393x760`) | Tab `Diskusi` (`?tab=diskusi`) di `/regulasi/[...frbr]` | `ArticleDiscussionPanel` | **Dibangun (T7b)** — GET publik, klaster TF-IDF, filter sikap, vote toggle + resume login |
| 10 | `10 · Tulis masukan` (`#551`, `1440x795`) | `10 · Tulis masukan • HP` (`#1418`, `393x720`) | Composer di tab `Diskusi` `/regulasi/[...frbr]` | `ArticleDiscussionPanel` | **Dibangun (T7b)** — tulis -> draf -> edit/hapus -> tinjau -> konfirmasi eksplisit -> Terbitkan |
| 11 | `11 · Pratinjau perapian AI` (`#607`, `1440x795`) | `11 · Pratinjau perapian AI • HP` (`#1448`, `393x720`) | State pratinjau di composer tab `Diskusi` `/regulasi/[...frbr]` | `ArticleDiscussionPanel` (`/api/ai/polish`) | **Dibangun (T7b)** — hasil perapian bisa disunting ulang sebelum disimpan/diterbitkan |
| 12 | `12 · Ekspor surat PDF` (`#660`, `1440x755`) | `12 · Ekspor surat PDF • HP` (`#1475`, `393x636`) | `/api/export/rdpu/pdf` *(terpasang di `/regulasi/[...frbr]` & `/bandingkan/[id]`)* | `RdpuPdfButton` (`apps/web/src/components/export/download-buttons.tsx`), `rdpu-pdf.tsx` (`@react-pdf/renderer`) | **Dibangun (T7c + T7b)** — memakai tombol unduh langsung (bukan modal atau halaman `/surat` seperti usulan awal); ekspor pasal resmi publik, `/bandingkan/[id]` perlu sesi |
| 13 | `13 · Ekspor kartu fakta PNG` (`#708`, `1440x755`) | `13 · Ekspor kartu fakta PNG • HP` (`#1497`, `393x636`) | `/api/og/fact-card` *(terpasang per pasal di `/regulasi/[...frbr]`)* | `FactCardPngButton` (`apps/web/src/components/export/download-buttons.tsx`), `next/og` (`api/og/fact-card/route.tsx`) | **Dibangun (T7c + T7b)** — memakai tombol unduh langsung per pasal (bukan modal/halaman terpisah); publik tanpa login |
| 14 | `14 · Koleksi pribadi` (`#756`, `1440x750`) | `14 · Koleksi pribadi • HP` (`#1519`, `393x676`) | `/koleksi` | `WorkspaceShell`, `CollectionView` | **Dibangun (T3)** |
| 15 | `15 · Detail hasil tersimpan` (`#814`, `1440x718`) | `15 · Detail hasil tersimpan • HP` (`#1555`, `393x620`) | `/bandingkan/[id]`, `/regulasi/[...frbr]`, `/bandingkan?upload=[id]` *(lewat `item.href` di `/koleksi`; `/koleksi/[id]` tidak dibuat)* | `CollectionView`, `SavedComparisonPage` (`ComparisonDiffView`) | **Ditangani langsung lewat target item** — item koleksi membuka `/bandingkan/[id]` atau sumber regulasi/unggahannya; route `/koleksi/[id]` tidak dibuat |
| 16 | `16 · Asisten hukum` (`#857`, `1440x740`) | `16 · Asisten hukum • HP` (`#1576`, `393x665`) | `/asisten` & `/asisten/[id]` | `AssistantWorkspace` (`AssistantSessionListView`, `AssistantChatView`), `JuriscopeAvatar` | **Dibangun (T7b + T10b full-screen · Juris)** — karakter asisten bernama **Juris** (*Asisten hukum Juriscope*); tata letak penuh `100dvh` dengan rail ikon kiri + panel riwayat dapat dilipat (`Hari ini` / `7 hari terakhir`), layar awal Dot/Lexpand, identitas sticky Muse di tengah atas saat chat berjalan, jawaban terstruktur + aksi lokal, chip konteks lepas-pasang, & non-pemilik -> 404 |
| 17 | `17 · Riwayat aktivitas` (`#910`, `1440x680`) | `17 · Riwayat aktivitas • HP` (`#1599`, `393x480`) | `/aktivitas` | `WorkspaceShell`, `ActivityView` | **Dibangun (T3)** |
| 18 | `18 · Masuk saat berpartisipasi` (`#962`, `1440x730`) | `18 · Masuk saat berpartisipasi • HP` (`#1629`, `393x590`) | `/masuk?callbackURL=<route>` | `LoginPage`, `AuthForm` | **Sudah ada (Auth)** |
| 19 | `19 · Tempel teks dari foto` (`#1007`, `1440x700`) | `19 · Tempel teks dari foto • HP` (`#1652`, `393x570`) | `/bandingkan?mode=tempel` | `CompareWorkspace` (`mode: "paste"`) | **Dibangun (T5)** |
| 20 | `20 · Koleksi kosong` (`#1048`, `1440x750`) | `20 · Koleksi kosong • HP` (`#1671`, `393x676`) | `/koleksi` (empty state) | `CollectionView` (state kosong) | **Dibangun (T3)** |
| 21 | `21 · Konfirmasi masukan terbit` (`#1097`, `1440x650`) | `21 · Konfirmasi masukan terbit • HP` (`#1695`, `393x396`) | Konfirmasi setelah `Terbitkan` di diskusi pasal | `ArticleDiscussionPanel` | **Dibangun (T7b)** — notifikasi terbit + tautan ke `/aktivitas` |
| 22 | — *(ditampilkan sebagai sidebar desktop)* | `22 · Menu ruang kerja • HP` (`#1711`, `393x570`) | Overlay/drawer dari header mobile di semua route `(workspace)` | `MobileWorkspaceMenu` di dalam `WorkspaceShell` | **Dibangun (T3)** |
| 23 | `23 · Diff terpadu` (`#1735`, `1440x790`) | `23 · Diff terpadu • HP` (`#1953`, `393x720`) | `/bandingkan` & `/bandingkan/[id]` (mode `Terpadu` / HP `<1024px`) | `ComparisonDiffView` | **Dibangun (T5)** |
| 24 | `24 · Tidak ada perubahan` (`#1813`, `1440x790`) | `24 · Tidak ada perubahan • HP` (`#1985`, `393x720`) | `/bandingkan` & `/bandingkan/[id]` (`noChanges`) | `ComparisonDiffView` | **Dibangun (T5)** |
| 25 | `25 · PDF melebihi 4 MB` (`#1847`, `1440x740`) | `25 · PDF melebihi 4 MB • HP` (`#1997`, `393x780`) | `/bandingkan` (validasi unggah `> 4 MB`) | `CompareWorkspace` | **Dibangun (T5)** |
| 26 | `26 · Membaca dua dokumen` (`#1881`, `1440x740`) | `26 · Membaca dua dokumen • HP` (`#2009`, `393x780`) | `/bandingkan` (loading ekstraksi + batalkan) | `CompareWorkspace` (step `extracting`) | **Dibangun (T5)** |
| 27 | `27 · Ringkasan belum tersedia` (`#1915`, `1440x790`) | `27 · Ringkasan belum tersedia • HP` (`#2021`, `393x809`) | Panel Analisis (`/bandingkan/[id]` & workspace pasal) | `ArticleImpactPanel` / error fallback | **Dibangun (T7b)** — error/fallback tidak memblokir baca teks pasal maupun diff |

---

## 3. Rangkuman Alur Prototipe (Prototype Transitions)

Dari metadata `prototypeInteractions` pada `Juriscope - Alur Fitur.figcraft`:
1. **Navigasi Sidebar & Menu HP (`22`)**: `Ringkasan` -> `00`, `Jelajahi regulasi` -> `01` (`/jelajah`), `Koleksi saya` -> `14` (`/koleksi`), `Bandingkan versi` -> `02` (`/bandingkan`), `Tanya Juris` -> `16` (`/asisten`), `Aktivitas saya` -> `17` (`/aktivitas`).
2. **Dashboard (`00`)**:
   - CTA `Bandingkan versi` -> `02` (`/bandingkan`).
   - Tombol `Lanjutkan perbandingan` -> `05` (`/bandingkan` / hasil terakhir).
   - Bagian `Koleksi saya` / `Lihat semua` -> `14` (`/koleksi`).
   - Kartu `Asisten hukum` -> `16` (`/asisten`).
   - Bagian `Aktivitas saya` / `Lihat semua` -> `17` (`/aktivitas`).
3. **Koleksi saya (`14` & `20`)**:
   - Item regulasi -> `06` (`/regulasi/[...frbr]` atau `href` dari data).
   - Item hasil perbandingan -> `15` (`href` dari data).
   - CTA `Unggah dokumen` -> `02` (`/bandingkan`).
   - Empty state `Jelajahi regulasi` -> `01` (`/jelajah`).
4. **Aktivitas saya (`17`)**:
   - Item draf usulan redaksi -> `10` (`href` ke pasal/diskusi terkait).
   - Item komentar terbit / dukungan -> `09` (`href` ke diskusi pasal terkait).
