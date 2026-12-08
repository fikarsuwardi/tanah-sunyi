/** Menu: simpan manual, muat, ekspor, impor, reset, pengaturan, review, dan tautan dukungan. */
import type { Settings } from '../../game/systems/save';
import { esc } from '../dom';
import { L, LANGS, LANG_NAMES, LANG_SHORT, lang } from '../../i18n/lang';

export interface SaveInfo {
  inGame: boolean;
  canManual: boolean;
  auto: { day: number; phase: string; savedAt: string } | null;
  manual: { day: number; phase: string; savedAt: string } | null;
  baseName: string;
  /** Bagian Review: null bila pemain belum pernah main, 'ubah' bila sudah pernah mengirim. */
  review: 'tulis' | 'ubah' | null;
  /** Nama panggilan perangkat ini (permintaan pemilik 8 Des 2026), null bila belum ada. */
  nama: string | null;
}

/**
 * Halaman Ko-fi dan Trakteer pemilik (permintaan pemilik 30 Nov dan 4 Des 2026). Keduanya selalu
 * tampil di bahasa apa pun. Tautan biasa, dibuka di tab baru.
 */
export const KOFI_URL = 'https://ko-fi.com/freebenchtools/tip/';
export const TRAKTEER_URL = 'https://trakteer.id/fikarsuwardi/tip';

function when(iso: string): string {
  try {
    return new Date(iso).toLocaleString(lang() === 'en' ? 'en-GB' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

/** Pemilih bahasa. `short` untuk layar judul (ID / EN). */
export function languageSwitch(short = false): string {
  const opts = LANGS.map(
    (l) => `<button class="seg ${lang() === l ? 'on' : ''}" data-ui="lang:${l}" lang="${l}" aria-pressed="${lang() === l}">${short ? LANG_SHORT[l] : LANG_NAMES[l]}</button>`,
  ).join('');
  return `<div class="segs lang-switch ${short ? 'short' : ''}" role="group" aria-label="${L('Bahasa', 'Language')}">${opts}</div>`;
}

export function renderSettings(st: Settings, nama: string | null = null): string {
  return `<h4>${L('Pengaturan', 'Settings')}</h4>
    ${languageSwitch()}
    ${nama ? `<div class="nama-baris"><p>${L('Nama panggilan', 'Nickname')}: <b>${esc(nama)}</b></p><button class="btn btn-sm" data-ui="nama-ubah">${L('Ubah', 'Change')}</button></div>` : ''}
    <label class="toggle"><input type="checkbox" data-set="sound" ${st.sound ? 'checked' : ''}> ${L('Suara', 'Sound')}</label>
    <label class="slider">${L('Volume', 'Volume')} <input type="range" min="0" max="1" step="0.05" value="${st.volume}" data-set="volume"></label>
    <label class="toggle"><input type="checkbox" data-set="bigText" ${st.bigText ? 'checked' : ''}> ${L('Teks besar', 'Large text')}</label>
    <label class="toggle"><input type="checkbox" data-set="reduceMotion" ${st.reduceMotion ? 'checked' : ''}> ${L('Kurangi animasi', 'Reduce motion')}</label>
    <label class="toggle"><input type="checkbox" data-set="confirmRisky" ${st.confirmRisky ? 'checked' : ''}> ${L('Konfirmasi aksi berisiko', 'Confirm risky actions')}</label>
    <p class="muted small">${L('Setiap kunjungan dihitung untuk statistik kami: jenis perangkat dan perkiraan kota. Alamat IP tidak disimpan.', 'Each visit is counted for our statistics: device type and approximate city. IP addresses are not stored.')}</p>
    <p class="muted small">${L('Kalau kamu menjawab Boleh di kartu lokasi, lokasi kasarmu (sekitar 1 km) juga dihitung.', 'If you said Sure to the location card, your rough location (about 1 km) is counted too.')}</p>
    <p class="muted small">${L('Nama panggilanmu juga ikut tersimpan di statistik ini. Hanya pembuat game yang melihatnya.', 'Your nickname is saved with these statistics too. Only the game maker sees it.')}</p>`;
}

export function renderSavePanel(info: SaveInfo, st: Settings): string {
  const auto = info.auto ? L(`Autosave: hari ${info.auto.day}, ${esc(when(info.auto.savedAt))}`, `Autosave: day ${info.auto.day}, ${esc(when(info.auto.savedAt))}`) : L('Belum ada autosave.', 'No autosave yet.');
  const manual = info.manual ? L(`Save manual: hari ${info.manual.day}, ${esc(when(info.manual.savedAt))}`, `Manual save: day ${info.manual.day}, ${esc(when(info.manual.savedAt))}`) : L('Belum ada save manual.', 'No manual save yet.');
  return `<div class="modal-card menu">
    <div class="sub-head"><h2>Menu</h2><button class="icon-btn" data-ui="close" aria-label="${L('Tutup', 'Close')}">✕</button></div>
    ${info.inGame ? `<h4>${L('Simpan', 'Save')}</h4>
      <p class="muted small">${L(`Permainan tersimpan otomatis setiap pergantian hari. Simpan manual hanya bisa di basis (${esc(info.baseName)}).`, `The game saves automatically every new day. Manual saves only work at your base (${esc(info.baseName)}).`)}</p>
      <button class="btn btn-wide" data-ui="save-manual" ${info.canManual ? '' : 'disabled'}>${L('Simpan manual di basis', 'Manual save at base')}</button>` : ''}
    <p class="muted small">${auto}<br>${manual}</p>
    <div class="btn-row">
      <button class="btn" data-ui="load-manual" ${info.manual ? '' : 'disabled'}>${L('Muat save manual', 'Load manual save')}</button>
      ${info.inGame ? `<button class="btn" data-ui="export">${L('Ekspor save (.json)', 'Export save (.json)')}</button>` : ''}
      <button class="btn" data-ui="import">${L('Impor save', 'Import save')}</button>
    </div>
    ${renderSettings(st, info.nama)}
    ${info.review ? `<h4>Review</h4>
    <p class="muted small">${L('Ceritakan pendapatmu ke pembuat game. Hanya pembuat game yang membacanya.', 'Tell the game maker what you think. Only the game maker reads it.')}</p>
    <button class="btn btn-wide" data-ui="review">${info.review === 'ubah' ? L('Ubah review', 'Edit review') : L('Tulis review', 'Write a review')}</button>` : ''}
    <h4>${L('Dukung pembuat game', 'Support the game maker')}</h4>
    <p class="muted small">${L('Game ini gratis. Kalau kamu suka, kamu bisa mendukung pembuatnya lewat Ko-fi atau Trakteer.', 'This game is free. If you enjoy it, you can support its maker on Ko-fi or Trakteer.')}</p>
    <div class="btn-row dukungan">
      <a class="btn" href="${KOFI_URL}" target="_blank" rel="noopener">Ko-fi</a>
      <a class="btn" href="${TRAKTEER_URL}" target="_blank" rel="noopener">Trakteer</a>
    </div>
    <h4>${L('Lainnya', 'Other')}</h4>
    <div class="btn-row">
      ${info.inGame ? `<button class="btn btn-ghost" data-ui="title">${L('Kembali ke judul', 'Back to title')}</button>` : ''}
      <button class="btn btn-danger" data-ui="reset" data-confirm="${L('Hapus semua save di perangkat ini? Ending yang sudah terbuka tetap tersimpan.', 'Delete every save on this device? Endings you have unlocked stay saved.')}">${L('Reset permainan', 'Reset game')}</button>
    </div>
  </div>`;
}
