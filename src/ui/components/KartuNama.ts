/**
 * Kartu nama panggilan (permintaan pemilik 8 Des 2026, logika di `src/nama.ts`). Sebelum masuk
 * permainan kartunya wajib: tanpa Batal, Esc dan latar tidak menutupnya, Lanjut aktif mulai 2
 * karakter. Dari Menu kartunya mengganti nama dan boleh dibatalkan. Kartu lokasi (yang baru muncul
 * 15 detik setelah masuk permainan) disembunyikan selama kartu ini terbuka, jadi keduanya tidak
 * pernah bertumpuk.
 */
import { bolehKirim, idPerangkat } from '../../kunjungan';
import { L } from '../../i18n/lang';
import { NAMA_MAKS, bacaNama, isiNama, kirimNama, namaSah, rapikanNamaPanggilan, tandaiTerkirim } from '../../nama';
import { esc } from '../dom';

export function renderKartuNama(draft: string, wajib: boolean): string {
  const sah = namaSah(rapikanNamaPanggilan(draft));
  const tutup = wajib ? '' : `<button class="icon-btn" data-ui="nama-batal" aria-label="${L('Tutup', 'Close')}">✕</button>`;
  // Satu kolom teks dalam form: Enter di keyboard HP atau desktop ikut menyimpan (lihat App.ts).
  return `<div class="modal-card menu kartu-nama" role="dialog" aria-modal="true" aria-labelledby="nama-title" tabindex="-1">
    <div class="sub-head"><h2 id="nama-title">${L('Nama panggilanmu', 'Your nickname')}</h2>${tutup}</div>
    <form class="nama-form">
      ${wajib ? `<p>${L('Mau dipanggil apa? Isi nama panggilan untuk mulai main.', 'What should we call you? Type a nickname to start playing.')}</p>` : ''}
      <input id="nama-input" type="text" maxlength="${NAMA_MAKS}" autocomplete="nickname" autocapitalize="words" spellcheck="false" enterkeyhint="done" aria-label="${L('Nama panggilan', 'Nickname')}" placeholder="${L('2 sampai 20 karakter', '2 to 20 characters')}" value="${esc(draft)}">
      <p class="muted small">${L('Hanya untuk statistik pemain. Hanya pembuat game yang melihatnya, dan bisa diubah di Menu.', 'Only for player statistics. Only the game maker sees it, and you can change it in the Menu.')}</p>
      <div class="btn-row">
        <button type="button" class="btn btn-accent" id="nama-simpan" data-ui="nama-simpan" ${sah ? '' : 'disabled'}>${wajib ? L('Lanjut', 'Continue') : L('Simpan', 'Save')}</button>
        ${wajib ? '' : `<button type="button" class="btn btn-ghost" data-ui="nama-batal">${L('Batal', 'Cancel')}</button>`}
      </div>
    </form>
  </div>`;
}

let antrean: Promise<void> = Promise.resolve();

async function kirimTersimpan(): Promise<void> {
  const n = bacaNama();
  if (!n || n.sent) return;
  const debug = new URLSearchParams(location.search).has('debug');
  if (!bolehKirim(location.hostname, navigator.onLine !== false, debug, import.meta.env.DEV)) return;
  const hasil = await kirimNama(isiNama(idPerangkat(), n.name), true);
  if (hasil === 'ok') tandaiTerkirim(n.name);
}

/**
 * Mengirim nama yang belum diterima laporan: setelah diisi atau diganti, dan setiap halaman dibuka
 * sampai berhasil (offline, 429, dan 500 dicoba lagi lain kali). Hanya situs live dan itch.io.
 * Satu kiriman sekali jalan, jadi nama baru tidak pernah tiba sebelum nama yang digantinya.
 */
export function sinkronNama(): void {
  antrean = antrean.then(kirimTersimpan).catch(() => undefined);
}
