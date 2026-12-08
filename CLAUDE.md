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
- Catatan kunjungan (permintaan pemilik 30 Nov 2026): `src/kunjungan.ts` mengirim satu catatan per
  halaman dibuka dari situs live ke laporan pribadi pemilik (laporan-game.pages.dev). Jangan simpan
  IP. Lokasi browser hanya boleh diminta lewat kartu lokasi opsional di bawah. Kalau yang dicatat
  bertambah, perbarui kalimat pemberitahuan di `renderSettings` (`src/ui/components/SavePanel.ts`).
- Kartu lokasi (permintaan pemilik 8 Des 2026, 1.7.0): kartu kecil 15 detik setelah pemain masuk
  permainan, sekali per halaman sampai dijawab (`src/ui/components/KartuLokasi.ts`, logika di
  `src/lokasi.ts`). Izin lokasi browser hanya diminta setelah pemain menekan Boleh; posisi dipotong
  ke 2 desimal (sekitar 1 km) dan dikirim sekali dari situs live ke
  `https://laporan-game.pages.dev/api/lokasi` dengan id `ts:perangkat`. Jawaban apa pun disimpan di
  `ts:lokasi` dan kartu tidak muncul lagi. Tidak di itch.io; game tidak menunggu, kegagalan diabaikan.
- Nama panggilan (permintaan pemilik 8 Des 2026, 1.8.0): wajib sebelum masuk permainan, sekali per
  perangkat, 2 sampai 20 karakter (`denganNama` di `src/ui/App.ts`, kartu di
  `src/ui/components/KartuNama.ts`, logika di `src/nama.ts`); bisa diganti di Menu, Pengaturan.
  Bukan akun. Disimpan di kunci sendiri `ts:nama`: jangan pernah mengubah format save, meta, atau
  pengaturan untuk fitur ini. Dikirim ke `https://laporan-game.pages.dev/api/nama` dari situs live
  dan itch.io dengan id `ts:perangkat`, diulang saat halaman dibuka sampai dijawab 204.
- Tautan donasi (permintaan pemilik 30 Nov dan 4 Des 2026): Menu punya bagian "Dukung pembuat
  game" dengan dua tautan biasa yang selalu tampil di bahasa apa pun: Ko-fi (`KOFI_URL`) dan
  Trakteer (`TRAKTEER_URL`), keduanya di `src/ui/components/SavePanel.ts`, dibuka di tab baru. Tanpa kode pembayaran, SDK, atau pelacakan, dan jangan menambah fitur donasi
  atau pembayaran lain kecuali pemilik meminta.
- Review pemain (permintaan pemilik 2 Des 2026): Menu punya bagian "Review" setelah pemain pernah
  main (`bolehReview` di `src/review.ts`), tanpa pop-up dan tidak di layar game over atau ending.
  Dikirim ke laporan pribadi pemilik `https://laporan-game.pages.dev/api/review` (proyek sendiri
  `../laporan-game`); hanya pemilik yang membaca, tidak pernah tampil publik. Satu review per
  perangkat (id `ts:perangkat`), kirim lagi mengganti. Tanpa IP. Review terakhir yang terkirim
  disimpan di `ts:review`.
- Jumlah pemain (permintaan pemilik 2 Des 2026): layar judul menampilkan angka bulat "Sudah
  dimainkan 400+ orang" dari `https://laporan-game.pages.dev/api/pemain?game=tanah-sunyi`
  (`src/jumlahPemain.ts`, simpanan `ts:pemain`). Sejak 1.6.2 (7 Des 2026) juga berapa kali
  dimainkan (`main`, simpanan `ts:main`): "Dimainkan 500+ orang, 900+ kali". Tiap angka baru tampil
  mulai 100, tidak pernah turun, dan tidak pernah menampilkan angka pasti (angka pasti hanya untuk
  pemilik di laporan).
- Dua bahasa (permintaan pemilik 2 Des 2026): Bahasa Indonesia adalah sumber, bahasa Inggris
  lapisan terjemahan. Isi game ada di `src/data/en/*.json` (bentuk sama dengan sumber, hanya teks;
  kerangka dibuat `npx vite-node tools/i18n-skeleton.ts <folder>`), teks di kode lewat `L('id', 'en')`
  dari `src/i18n/lang.ts`. Teks baru untuk pemain wajib punya versi Inggris; `tests/i18n.test.ts`
  menolak terjemahan yang hilang atau masih berbahasa Indonesia. Pemilih bahasa ada di layar judul
  dan Menu; kunjungan pertama mengikuti bahasa browser.
- Deploy menerbitkan ke publik: tanya pemilik dulu. Commit hanya bila diminta, repo git lokal tanpa
  remote.
- itch.io (permintaan pemilik 2 Des 2026): build yang sama juga terbit di
  https://fikarsuwardi.itch.io/tanah-sunyi. itch menjalankannya dalam iframe di
  `html-classic.itch.zone` (`HOST_ITCH` di `src/kunjungan.ts`); laporan-game menerima kunjungan dan
  review dari sana dan menandai versinya " itch". Setiap rilis baru: unggah ulang zip `dist/` tanpa
  `_headers` di halaman sunting itch (catatan di `itch/page.md`).
