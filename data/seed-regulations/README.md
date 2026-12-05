# Dataset Studi Kasus Regulasi Nyata — Juriscope

Direktori ini berisi **3 studi kasus regulasi nyata Indonesia** yang diekstrak langsung dari naskah PDF resmi di `peraturan.go.id` (terindeks melalui `pasal.id`), untuk memverifikasi akurasi perbandingan aturan lama vs baru.

| File | Studi Kasus Nyata | FRBR Lama → Baru | Sumber Resmi |
| :--- | :--- | :--- | :--- |
| [ite.json](ite.json) | Revisi UU ITE (Pasal 27 & 27A) | `akn/id/act/uu/2008/11` → `akn/id/act/uu/2024/1` | [UU 11/2008](https://peraturan.go.id/id/uu-no-11-tahun-2008) & [UU 1/2024](https://peraturan.go.id/id/uu-no-1-tahun-2024) |
| [umkm.json](umkm.json) | Kriteria & Modal UMKM (Pasal 6 → 35) | `akn/id/act/uu/2008/20` → `akn/id/act/pp/2021/7` | [UU 20/2008](https://peraturan.go.id/id/uu-no-20-tahun-2008) & [PP 7/2021](https://peraturan.go.id/id/pp-no-7-tahun-2021) |
| [kerja.json](kerja.json) | Batas Waktu PKWT (Pasal 59 → 8) | `akn/id/act/uu/2003/13` → `akn/id/act/pp/2021/35` | [UU 13/2003](https://peraturan.go.id/id/uu-no-13-tahun-2003) & [PP 35/2021](https://peraturan.go.id/id/pp-no-35-tahun-2021) |

## Pre-Warm Cache AI (`ai_analyses`)

Untuk mengisi cache `ai_analyses` di PostgreSQL Neon (contoh simulasi di `regulation-examples.ts`), nyalakan server lokal (`pnpm dev`) lalu jalankan:

```bash
pnpm --filter web db:prewarm
```
