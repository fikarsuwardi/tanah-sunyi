/** Menu: simpan manual, muat, ekspor, impor, reset, pengaturan, review, dan tautan dukungan. */
import type { Settings } from '../../game/systems/save';
import { esc } from '../dom';

export interface SaveInfo {
  inGame: boolean;
  canManual: boolean;
  auto: { day: number; phase: string; savedAt: string } | null;
  manual: { day: number; phase: string; savedAt: string } | null;
  baseName: string;
  /** Bagian Review: null bila pemain belum pernah main, 'ubah' bila sudah pernah mengirim. */
  review: 'tulis' | 'ubah' | null;
}

/** Halaman Trakteer pemilik (permintaan pemilik 30 Nov 2026). Tautan biasa, dibuka di tab baru. */
export const TRAKTEER_URL = 'https://trakteer.id/fikarsuwardi/tip';

function when(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

export function renderSettings(st: Settings): string {
  return `<h4>Pengaturan</h4>
    <label class="toggle"><input type="checkbox" data-set="sound" ${st.sound ? 'checked' : ''}> Suara</label>
    <label class="slider">Volume <input type="range" min="0" max="1" step="0.05" value="${st.volume}" data-set="volume"></label>
    <label class="toggle"><input type="checkbox" data-set="bigText" ${st.bigText ? 'checked' : ''}> Teks besar</label>
    <label class="toggle"><input type="checkbox" data-set="reduceMotion" ${st.reduceMotion ? 'checked' : ''}> Kurangi animasi</label>
    <label class="toggle"><input type="checkbox" data-set="confirmRisky" ${st.confirmRisky ? 'checked' : ''}> Konfirmasi aksi berisiko</label>
    <p class="muted small">Setiap kunjungan dihitung untuk statistik kami: jenis perangkat dan perkiraan kota. Alamat IP tidak disimpan.</p>`;
}

export function renderSavePanel(info: SaveInfo, st: Settings): string {
  const auto = info.auto ? `Autosave: hari ${info.auto.day}, ${esc(when(info.auto.savedAt))}` : 'Belum ada autosave.';
  const manual = info.manual ? `Save manual: hari ${info.manual.day}, ${esc(when(info.manual.savedAt))}` : 'Belum ada save manual.';
  return `<div class="modal-card menu">
    <div class="sub-head"><h2>Menu</h2><button class="icon-btn" data-ui="close" aria-label="Tutup">✕</button></div>
    ${info.inGame ? `<h4>Simpan</h4>
      <p class="muted small">Permainan tersimpan otomatis setiap pergantian hari. Simpan manual hanya bisa di basis (${esc(info.baseName)}).</p>
      <button class="btn btn-wide" data-ui="save-manual" ${info.canManual ? '' : 'disabled'}>Simpan manual di basis</button>` : ''}
    <p class="muted small">${auto}<br>${manual}</p>
    <div class="btn-row">
      <button class="btn" data-ui="load-manual" ${info.manual ? '' : 'disabled'}>Muat save manual</button>
      ${info.inGame ? '<button class="btn" data-ui="export">Ekspor save (.json)</button>' : ''}
      <button class="btn" data-ui="import">Impor save</button>
    </div>
    ${renderSettings(st)}
    ${info.review ? `<h4>Review</h4>
    <p class="muted small">Ceritakan pendapatmu ke pembuat game. Hanya pembuat game yang membacanya.</p>
    <button class="btn btn-wide" data-ui="review">${info.review === 'ubah' ? 'Ubah review' : 'Tulis review'}</button>` : ''}
    <h4>Dukung pembuat game</h4>
    <p class="muted small">Game ini gratis. Kalau kamu suka, kamu bisa mentraktir pembuatnya lewat Trakteer.</p>
    <a class="btn btn-wide" href="${TRAKTEER_URL}" target="_blank" rel="noopener">Traktir di Trakteer</a>
    <h4>Lainnya</h4>
    <div class="btn-row">
      ${info.inGame ? '<button class="btn btn-ghost" data-ui="title">Kembali ke judul</button>' : ''}
      <button class="btn btn-danger" data-ui="reset" data-confirm="Hapus semua save di perangkat ini? Ending yang sudah terbuka tetap tersimpan.">Reset permainan</button>
    </div>
  </div>`;
}
