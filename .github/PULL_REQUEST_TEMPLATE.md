## Ringkasan Perubahan
- 

## Checklist Wajib Sebelum Merge
- [ ] `pnpm test` (`@juriscope/legal-engine`) lulus tanpa skip.
- [ ] `pnpm typecheck` dan `pnpm --filter web build` lulus.
- [ ] `packages/legal-engine` tetap 100% TypeScript murni (Non-AI).
- [ ] Tidak ada API key, token, atau `.env.local` yang ikut ter-*commit*.
- [ ] Jika mengubah dokumen (`PRD.md`, `DESIGN.md`, `AGENTS.md`, `README.md`, dll.), sudah menambah entri di [CHANGELOG_DOCS.md](CHANGELOG_DOCS.md).
- [ ] Jika mengubah UI, sudah dicek di desktop (`>= 1024px`) dan mobile (`393px`) tanpa *horizontal overflow*.
