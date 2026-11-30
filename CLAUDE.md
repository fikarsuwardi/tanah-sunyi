# Aturan proyek TANAH SUNYI

- Game browser survival naratif turn-based. Bahasa game, dokumen, dan komentar: Bahasa Indonesia.
- Jangan pernah memakai em dash atau en dash di kode, komentar, dokumen, teks game, maupun pesan
  commit. `tests/data.test.ts` memeriksanya.
- Stack: Phaser 3, TypeScript strict, Vite 6 (mesin ini Node 22.11, Vite 7 butuh 22.12), Vitest.
- Semua isi game (item, resep, lokasi, event, dialog, quest, ending) ada di `src/data/*.json`.
  Jangan menulis teks event atau dialog di komponen UI.
- Logika di `src/game/systems/` tidak boleh menyentuh DOM. UI hanya mengubah state lewat
  `store.dispatch`.
- Sebelum menyatakan selesai: `npm run typecheck`, `npm test`, `npm run build`, lalu buka di browser
  ukuran desktop dan HP tanpa error console.
- Di HP, ketukan yang menutup satu lapisan bisa ikut menekan tombol baru di bawah jari: modal sudah
  mengabaikan klik 350 ms setelah tombol baru muncul (`GUARD_MS` di `src/ui/App.ts`).
- Deploy menerbitkan ke publik: tanya pemilik dulu. Commit hanya bila diminta, repo git lokal tanpa
  remote.
