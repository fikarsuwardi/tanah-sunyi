# TANAH SUNYI

> Tidak ada yang selamat sendirian. Tidak semua yang pulang adalah manusia yang sama.

Game survival naratif turn-based untuk browser. Tahun 2031, kapal penelitian Nusantara-7 karam.
Arun Wijaya terdampar di Pulau Seruni, pulau vulkanik yang tidak ada di peta. Bertahan 30 hari,
temukan penyintas lain, ungkap Fasilitas Candra, dan putuskan siapa yang pulang.

Berjalan sepenuhnya di browser (desktop dan HP), tanpa server game, tanpa akun, bisa dimainkan
offline setelah kunjungan pertama. Sejak 1.1.0 situs live mengirim satu catatan kunjungan ke laporan
pribadi pemilik (lihat bagian Catatan kunjungan). Sejak 1.2.0 pemain bisa mengirim review yang hanya
dibaca pemilik (lihat bagian Review pemain).

## Menjalankan

Butuh Node 22.11 atau lebih baru.

```bash
npm install
npm run dev         # server pengembangan di port 5175 (bisa dibuka dari HP di jaringan yang sama)
npm run typecheck   # TypeScript strict untuk game dan test
npm test            # unit test (vitest)
npm run build       # typecheck + build production ke dist/
npm run preview     # sajikan dist/ di port 4175
```

`dist/` adalah situs statis: bisa diunggah ke hosting statis apa pun.

## Deploy

Live di https://tanah-sunyi.pages.dev (Cloudflare Pages klasik, proyek `tanah-sunyi`). Deploy ulang
setelah `npm run build`, dari folder netral, tanpa `--force`:

```bash
cd /tmp && "$HOME/Documents/Cipta Asa Digital/reseller/worker/node_modules/.bin/wrangler" pages deploy "$HOME/Documents/Cipta Asa Digital/tanah-sunyi/dist" --project-name tanah-sunyi --branch main --commit-dirty=true
```

## Catatan kunjungan

Permintaan pemilik 30 Nov 2026: pemilik ingin melihat berapa pemain per hari, dari negara dan kota
mana, dan dengan perangkat apa, untuk semua game sekaligus. Setiap halaman dibuka, `src/kunjungan.ts`
mengirim satu catatan ke `https://laporan-game.pages.dev/api/visit` (proyek `../laporan-game`,
halaman laporannya berkata sandi): id acak perangkat (`ts:perangkat`), versi, user agent, model HP
(Client Hints, hanya Chromium), bahasa, zona waktu, ukuran layar. Laporan menambahkan perkiraan kota
dan negara dari Cloudflare; alamat IP tidak disimpan. Hanya dari situs live, tidak saat offline,
tidak dengan `?debug=1`, dan game tidak pernah menunggunya. Pemain diberi tahu satu baris di Menu,
Pengaturan.

Sejak 1.7.0 (permintaan pemilik 8 Des 2026) ada kartu lokasi opsional: 15 detik setelah pemain
masuk permainan, sekali per halaman sampai dijawab, kartu kecil di bawah layar bertanya "Boleh tahu
kira-kira lokasimu?" (Boleh / Tidak). Izin lokasi browser baru diminta setelah Boleh
(`enableHighAccuracy` false, batas 15 detik, posisi sampai sehari yang lalu). Posisi dipotong ke 2
desimal (sekitar 1 km) dan dikirim sekali dari situs live ke `https://laporan-game.pages.dev/api/lokasi`
sebagai teks JSON `{game, device, lat, lon, akurasi}` dengan id `ts:perangkat`. Jawaban apa pun
disimpan di `ts:lokasi`, jadi kartu tidak muncul lagi. Tidak ada kartu di itch.io atau tanpa
`navigator.geolocation`. Kode: `src/lokasi.ts` (tanpa DOM, diuji) dan
`src/ui/components/KartuLokasi.ts`. Menu, Pengaturan memberi tahu satu baris.

Sejak 1.8.0 (permintaan pemilik 8 Des 2026, wajib dan "tidak merusak progress yg lagi main") setiap
jalan masuk permainan (Permainan baru, New Game+, Lanjutkan, Muat save manual, Impor save) meminta
nama panggilan 2 sampai 20 karakter sekali per perangkat. Kartunya tidak bisa dilewati; di HP
letaknya di atas supaya keyboard tidak menutup kolomnya. Bukan akun: tanpa kata sandi, tanpa login.
Nama disimpan di kuncinya sendiri `ts:nama` (`{v, name, sent}`); save, meta dan pengaturan tidak
diubah, jadi save lama tetap jalan seperti sebelumnya (`tests/nama.test.ts` memuat save yang direkam
dari build 1.7.0). Bisa diganti di Menu, Pengaturan. Dikirim sebagai teks JSON `{game, device, name}`
ke `https://laporan-game.pages.dev/api/nama` dengan id `ts:perangkat` dari situs live dan itch.io
saat diisi atau diganti; `sent` disimpan setelah jawaban 204, dan sampai itu setiap halaman dibuka
mencoba lagi. Kode: `src/nama.ts` (tanpa DOM, diuji) dan `src/ui/components/KartuNama.ts`.

## Review pemain

Permintaan pemilik 2 Des 2026: setelah pernah mulai main, Menu punya bagian "Review" (tombol "Tulis
review" atau "Ubah review"). Formulirnya berisi skor 1 sampai 10 (wajib), teks (boleh kosong, maks
1000 karakter), dan nama atau anonim. `src/review.ts` mengirimnya ke
`https://laporan-game.pages.dev/api/review` dengan id perangkat yang sama dengan catatan kunjungan.
Hanya pemilik yang membacanya di laporan pribadinya, tidak pernah tampil publik. Satu review per
perangkat: kiriman berikutnya mengganti yang lama. Alamat IP tidak disimpan. Review terakhir yang
berhasil disimpan di perangkat (`ts:review`) untuk mengisi ulang formulir. Laporan hanya menerima
kiriman dari situs live, jadi dari localhost hasilnya selalu "gagal dikirim".

## Jumlah pemain

Permintaan pemilik 2 Des 2026 (1.4.0): layar judul menampilkan "Sudah dimainkan 400+ orang" ("Played
by 400+ people"). Angkanya bulat (100+, 200+ ... 900+, 1.000+, 2.000+ ...) dan baru tampil setelah
game punya 100 pemain. `src/jumlahPemain.ts` membacanya sekali per halaman dari
`https://laporan-game.pages.dev/api/pemain?game=tanah-sunyi` (GET biasa, tidak mengirim data
perangkat), menyimpannya di `ts:pemain` supaya langsung tampil dan tetap ada saat offline, dan tidak
pernah menurunkannya. Laporan menghitung ulang paling sering sekali per jam.

Sejak 1.6.2 (permintaan pemilik 7 Des 2026) baris itu juga memuat berapa kali game dimainkan
(jumlah kunjungan, `main` dari alamat yang sama, simpanan `ts:main`): "Dimainkan 500+ orang, 900+
kali" ("Played by 500+ people, 900+ times"). Tiap angka baru tampil mulai 100; bila hanya satu yang
sudah 100, baris memuat angka itu saja, dan bila keduanya belum, baris tersembunyi.

## Stack

- Vite 6 (Node 22.11 belum didukung Vite 7), TypeScript strict, Vitest.
- Phaser 3.90 untuk peta pulau dan lapisan cuaca.
- UI permainan: HTML dan CSS di atas Phaser, responsif.
- State manager buatan sendiri (`src/game/store.ts`), logika murni di `src/game/systems/`.
- Semua isi game di JSON (`src/data/`). Peta dilukis Canvas 2D, suara disintesis Web Audio. Tidak ada
  aset berhak cipta.

## Arsitektur

```
src/
  main.ts                  Titik masuk: UI, Phaser, audio, service worker
  kunjungan.ts             Catatan kunjungan untuk laporan pemilik
  review.ts                Review pemain: isi kiriman, kode jawaban, review tersimpan (tanpa DOM)
  jumlahPemain.ts          Jumlah pemain bulat di layar judul, dari laporan pemilik
  lokasi.ts                Kartu lokasi opsional: isi kiriman, kapan tampil, jawaban (tanpa DOM)
  nama.ts                  Nama panggilan wajib: merapikan, menyimpan, mengirim (tanpa DOM)
  data/*.json              Isi game: item, resep, lokasi, aksi, cuaca, hewan, karakter, event,
                           dialog, quest, ending, skenario Pulau Seruni, nama pengetahuan
  game/
    types.ts               Semua tipe data dan state
    store.ts               State manager: perintah masuk, state baru keluar, simpan otomatis
    bridge.ts              Jembatan UI dan Phaser (state, pilihan lokasi, kilatan efek)
    PhaserGame.ts          Kanvas Phaser seukuran panel peta, tajam di layar HP
    scenes/                BootScene (melukis tekstur), MapScene (pulau, jalur, kabut, posisi),
                           EventScene (malam, hujan, kabut, kilat, anomali), islandArt (lukisan)
    systems/               Logika permainan, tanpa DOM:
      actions.ts           Satu pintu untuk semua aksi pemain + status aksi untuk UI
      time.ts              4 fase per hari, 3 aksi per fase, pergantian hari
      survival.ts          7 status, kondisi (luka, infeksi, keracunan), kematian yang adil
      weather.ts           Rantai Markov cuaca, cuaca paksaan cerita, prakiraan
      inventory.ts         Tas, simpanan basis, berat, daya tahan alat, pembusukan
      crafting.ts          Resep, memasak, membangun, memperbaiki
      exploration.ts       Peta, kunci lokasi, perjalanan, penjelajahan, resource pool
      events.ts            Mesin event data-driven: syarat, efek, peluang, antrean, encounter
      relationship.ts      Trust, Doubt, Bond, Jejak, sekutu di basis dan jatahnya
      quest.ts             Quest dan langkah yang selesai otomatis
      ending.ts            Kepergian, penentuan ending, laporan kematian
      warnings.ts          Peringatan dini dalam bahasa manusia
      save.ts              Autosave, save manual, ekspor, impor, versi, validasi
      state.ts             State permainan baru
      rng.ts, util.ts, fx.ts, data.ts
  i18n/                    Bahasa: lang.ts (bahasa aktif, L()), overlay.ts (lapisan terjemahan data)
  data/en/*.json           Terjemahan Inggris untuk setiap file data
  ui/
    App.ts                 Kerangka layar, tab, modal, penangan klik tunggal, pelindung ketukan
    components/            StatusBar, ActionPanel, InventoryPanel, CraftingPanel, BasePanel,
                           CharacterPanel, QuestPanel, MapPanel, LogPanel, EventModal,
                           DialogueModal, SavePanel, ReviewModal, GameOverScreen, VictoryScreen,
                           TitleScreen
  audio/sound.ts           Suasana dan efek Web Audio
  styles/main.css          Tema gelap: laut malam, hutan, abu vulkanik, api, ungu anomali
tests/                     Unit test, bot keseimbangan, fuzz
```

Alur satu langkah: UI memanggil `store.dispatch(perintah)`. Store menyalin state, `perform()` di
`actions.ts` menjalankan aksi, menghabiskan aksi (`time.ts`), lalu `afterStep()` memeriksa quest,
event cerita, predator, dan event acak. UI dan peta digambar ulang dari state baru.

## Fitur

- Satu skenario lengkap, tiga babak, 30 hari: Terdampar, Jaring, Pilihan.
- 20 aksi utama (jelajah, pergi, kumpulkan, minum, makan, istirahat, tidur, membersihkan diri, api,
  masak, memancing, berburu, jebakan, membangun, crafting, memperbaiki, menyimpan, berbicara, radio,
  jalur pelarian) dan 5 jenis aksi darurat lewat kejadian krisis.
- 7 status tubuh, 3 kondisi, 12 penyebab kematian, dan peringatan dini sebelum bahaya fatal.
  Kerusakan acak tidak bisa membunuh tanpa peringatan: pukulan mematikan pertama ditahan di ambang.
- 10 lokasi dengan resource yang tumbuh kembali, terbatas, atau hanya dari event, plus kunci lokasi
  dan badai besar hari ke-15 yang mengubah peta.
- 49 item dan 6 bangunan, 26 resep, alat yang aus dan bisa diperbaiki, bangunan basis, rak, jatah sekutu.
- 7 jenis cuaca dengan efek nyata, 5 predator dengan encounter berbasis pilihan.
- 73 event dan 39 topik dialog, radio, dan kenangan, semuanya dari JSON, dengan biaya, risiko, efek
  langsung, efek tertunda, relasi, Jejak, dan quest.
- Sari, Pak Mat, Kapten Rendra, Sinyal, dan Nadia, masing-masing dengan jalur cerita dan pengaruh
  pada gameplay. Relasi Trust, Doubt, Bond dan Jejak Manusiawi, Pragmatis, Pemberontak.
- 7 ending: Pulang Sendiri, Pulang Bersama, Sinyal Terakhir, Kebenaran Terbuka, Pulau yang
  Dilindungi, Korban Berikutnya, Dua Orang di Laut. Galeri ending tersimpan di perangkat.
- Autosave tiap pergantian hari, save manual di basis, ekspor dan impor JSON, versi dan validasi,
  reset, New Game+.
- Dua bahasa: Bahasa Indonesia dan English, bisa diganti kapan saja dari layar judul atau Menu.
  Kunjungan pertama mengikuti bahasa browser.
- Pengaturan suara, volume, teks besar, kurangi animasi, konfirmasi aksi berisiko.
- Sejak 1.1.1 (permintaan pemilik 30 Nov 2026): bagian "Dukung pembuat game" di Menu, tautan
  "Traktir di Trakteer" ke https://trakteer.id/fikarsuwardi/tip (tab baru). Sejak 1.5.1 (permintaan
  pemilik 4 Des 2026) bagian itu selalu berisi dua tombol di bahasa apa pun: Ko-fi
  (https://ko-fi.com/freebenchtools/tip/, langsung ke form tip sejak 1.6.1) dan Trakteer.
- Sejak 1.2.0 (permintaan pemilik 2 Des 2026): bagian "Review" di Menu setelah pernah main, review
  pemain hanya untuk pemilik.
- Sejak 1.4.0 (permintaan pemilik 2 Des 2026): jumlah pemain bulat di layar judul. Sejak 1.6.2
  (7 Des 2026) juga berapa kali dimainkan.
- Sejak 1.7.0 (permintaan pemilik 8 Des 2026): kartu lokasi opsional, lokasi kasar sekitar 1 km hanya
  setelah pemain menjawab Boleh.
- Sejak 1.5.0 (masukan pemain 2 Des 2026): aksi Ambil air dan Rebus air (ember 4 sekaligus), energi
  aksi lebih hemat dan tampil di tombol, bencana (letusan Kawah Abadi dengan tanda gempa, hujan abu,
  longsor, angin badai, petir), serta komodo dan kawanan monyet.
- Sejak 1.6.0 (masukan pemain 5 Des 2026): makan dan minum tidak memakai jatah aksi dan tidak memajukan
  waktu. Mengobati tetap satu aksi.
- Bisa dimainkan offline (service worker) dan di HP (portrait dan landscape).

## Test

`npm test` menjalankan:

- `data.test.ts`: semua referensi antar JSON valid, setiap item dipakai, tidak ada em dash, en dash,
  atau TODO.
- `survival`, `crafting`, `actions`, `events`, `save`, `ending`: aturan inti dan ketujuh ending lewat
  alur event sungguhan.
- `balance.test.ts`: bot yang bermain wajar mencapai hari ke-30 di sebagian besar seed; pemain yang
  diam mati karena dehidrasi dalam beberapa hari, selalu setelah diperingatkan.
- `fuzz.test.ts`: ribuan perintah acak di 30 seed tanpa crash dan tanpa melanggar invarian.
- `kunjungan.test.ts`, `review.test.ts`, `jumlahPemain.test.ts`: isi catatan kunjungan dan review, pemangkasan, anonim, skor,
  kode jawaban, dan review tersimpan.
