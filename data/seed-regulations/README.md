# Dataset Studi Kasus Regulasi — Juriscope

Direktori ini menyimpan arsip terkurasi untuk 3 studi kasus utama Juriscope agar naskah pembanding, sumber rujukan resmi, dan *articleRef* untuk *pre-warm cache* AI terdokumentasi di repositori.

| File | Studi Kasus | `articleRef` Terdaftar | Sumber Rujukan |
| :--- | :--- | :--- | :--- |
| [umkm.json](umkm.json) | Penataan UMKM (`perda`, 2025) | `umkm-4`, `umkm-7` | JDIHN / Peraturan.go.id |
| [ite.json](ite.json) | Revisi UU ITE (`uu`, 2024) | `ite-3`, `ite-6` | JDIH BPK RI / JDIH DPR RI |
| [kerja.json](kerja.json) | Perlindungan pekerja digital (`permen`, 2026) | `kerja-5`, `kerja-9` | PartisipasiKu BPHN |

## Sinkronisasi dengan Aplikasi

- Teks pasal contoh di atas diselaraskan dengan `apps/web/src/lib/regulation-examples.ts`.
- Untuk mengisi cache tabel `ai_analyses` di PostgreSQL Neon untuk seluruh 6 pasal × 4 persona (`24` entri), nyalakan server lokal (`pnpm dev`) lalu jalankan:
  ```bash
  pnpm --filter web db:prewarm
  ```
