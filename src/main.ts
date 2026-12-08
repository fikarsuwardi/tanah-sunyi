import './styles/main.css';
import { App } from './ui/App';
import { createPhaserGame } from './game/PhaserGame';
import { sound } from './audio/sound';
import { catatKunjungan } from './kunjungan';
import { ambilJumlahPemain } from './jumlahPemain';
import { sinkronNama } from './ui/components/KartuNama';

const root = document.getElementById('app')!;
const app = new App(root);
createPhaserGame(app.mapEl);
sound.arm();
// Satu catatan per halaman dibuka untuk laporan pribadi pemilik (hanya situs live, lihat kunjungan.ts).
catatKunjungan();
// Angka "Sudah dimainkan 400+ orang" di layar judul (lihat jumlahPemain.ts).
ambilJumlahPemain();
// Nama panggilan yang belum diterima laporan (offline, atau laporan sibuk) dikirim lagi (lihat nama.ts).
sinkronNama();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
