/** Layar judul: premis, lanjutkan, permainan baru, muat, impor, dan galeri ending. */
import { SCENARIO } from '../../game/systems/data';
import type { Meta } from '../../game/systems/save';
import { endingGallery } from './VictoryScreen';
import { esc } from '../dom';
import { L } from '../../i18n/lang';
import { languageSwitch } from './SavePanel';
import { barisPemain } from '../../jumlahPemain';

export function renderTitle(meta: Meta, auto: { day: number; ended: boolean } | null, manual: boolean): string {
  const cont = auto && !auto.ended ? `<button class="btn btn-accent btn-wide" data-ui="continue">${L(`Lanjutkan (hari ${auto.day})`, `Continue (day ${auto.day})`)}</button>` : '';
  return `<div class="screen title">
    <div class="title-card">
      <div class="title-top"><div class="eyebrow">${L('Pulau Seruni, Kepulauan Karuna, 2031', 'Seruni Island, the Karuna Islands, 2031')}</div>${languageSwitch(true)}</div>
      <h1 class="logo">TANAH SUNYI</h1>
      <p class="tagline">${esc(SCENARIO.tagline)}</p>
      ${barisPemain()}
      <div class="premise">${SCENARIO.premise.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
      <div class="title-btns">
        ${cont}
        <button class="btn ${cont ? '' : 'btn-accent'} btn-wide" data-ui="new-game">${L('Permainan baru', 'New game')}</button>
        ${meta.endings.length ? `<button class="btn btn-wide" data-ui="new-game-plus">${L('New Game+ (peta sudah dikenal)', 'New Game+ (map already known)')}</button>` : ''}
        <div class="btn-row">
          ${manual ? `<button class="btn" data-ui="load-manual">${L('Muat save manual', 'Load manual save')}</button>` : ''}
          <button class="btn" data-ui="import">${L('Impor save', 'Import save')}</button>
          <button class="btn btn-ghost" data-ui="help">${L('Cara bermain', 'How to play')}</button>
          <button class="btn btn-ghost" data-ui="menu">${L('Pengaturan', 'Settings')}</button>
        </div>
      </div>
      ${meta.endings.length ? `<h4>${L('Ending ditemukan', 'Endings found')}: ${meta.endings.length}</h4>${endingGallery(meta)}` : ''}
      <p class="muted small">${L('Survival naratif turn-based, 45 sampai 120 menit. Tersimpan otomatis di perangkat ini. Tidak butuh akun atau internet.', 'A turn-based narrative survival game, 45 to 120 minutes. Saves automatically on this device. No account or internet needed.')}</p>
    </div>
  </div>`;
}

export function renderHelp(): string {
  return `<div class="modal-card menu">
    <div class="sub-head"><h2>${L('Cara bermain', 'How to play')}</h2><button class="icon-btn" data-ui="close" aria-label="${L('Tutup', 'Close')}">✕</button></div>
    ${SCENARIO.help.map((p) => `<p>${esc(p)}</p>`).join('')}
    <button class="btn btn-wide btn-accent" data-ui="close">${L('Mengerti', 'Got it')}</button>
  </div>`;
}
