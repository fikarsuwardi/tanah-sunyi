/**
 * Kartu kecil yang menanyakan lokasi kasar (lihat `src/lokasi.ts`): sekali per halaman, sedikit
 * setelah pemain masuk permainan, sampai dijawab. Letaknya di bawah layar, tidak menutup permainan,
 * dan game tidak pernah menunggunya. Lapisan layar judul dan game over menutupinya.
 */
import { idPerangkat } from '../../kunjungan';
import { L } from '../../i18n/lang';
import { JEDA_KARTU_MS, OPSI_GEO, bacaJawaban, bolehKirimLokasi, bolehTanya, isiLokasi, kirimLokasi, simpanJawaban, type JawabanLokasi } from '../../lokasi';

/** Ketukan yang jatuh tepat saat kartu muncul (maksudnya untuk tombol di bawahnya) diabaikan. */
const GUARD_MS = 350;

let terjadwal = false;

/** Setelah Boleh: browser meminta izinnya sendiri; posisi dikirim sekali (hanya situs live). */
function cariLokasi(): void {
  try {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const isi = isiLokasi(idPerangkat(), pos.coords);
        const debug = new URLSearchParams(location.search).has('debug');
        if (isi && bolehKirimLokasi(location.hostname, debug, import.meta.env.DEV)) void kirimLokasi(isi);
      },
      () => undefined,
      OPSI_GEO,
    );
  } catch {
    // Lokasi ini opsional.
  }
}

function tampilkan(): void {
  if (bacaJawaban() !== null) return;
  const muncul = Date.now();
  const kartu = document.createElement('div');
  kartu.className = 'kartu-lokasi';
  kartu.setAttribute('role', 'group');
  const tanya = L(
    'Boleh tahu kira-kira lokasimu? Hanya untuk statistik pemain, disimpan kasar sekitar 1 km.',
    'Mind telling us roughly where you are? Only for player statistics, stored roughly to about 1 km.',
  );
  kartu.setAttribute('aria-label', tanya);
  const teks = document.createElement('p');
  teks.textContent = tanya;
  const baris = document.createElement('div');
  baris.className = 'kartu-lokasi-aksi';
  const tombol = (label: string, jawaban: JawabanLokasi, kelas: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = kelas;
    b.textContent = label;
    b.addEventListener('click', () => {
      if (Date.now() - muncul < GUARD_MS) return;
      simpanJawaban(jawaban);
      kartu.remove();
      if (jawaban === 'boleh') cariLokasi();
    });
    return b;
  };
  baris.append(tombol(L('Tidak', 'No'), 'tidak', 'btn btn-sm'), tombol(L('Boleh', 'Sure'), 'boleh', 'btn btn-sm btn-accent'));
  kartu.append(teks, baris);
  document.body.append(kartu);
}

/** Dipanggil setiap kali permainan tampil; hanya panggilan pertama yang menjadwalkan kartu. */
export function jadwalkanKartuLokasi(): void {
  if (terjadwal) return;
  terjadwal = true;
  if (!bolehTanya(location.hostname, 'geolocation' in navigator, bacaJawaban())) return;
  window.setTimeout(tampilkan, JEDA_KARTU_MS);
}
