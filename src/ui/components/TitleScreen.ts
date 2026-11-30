/** Layar judul: premis, lanjutkan, permainan baru, muat, impor, dan galeri ending. */
import { SCENARIO } from '../../game/systems/data';
import type { Meta } from '../../game/systems/save';
import { endingGallery } from './VictoryScreen';
import { esc } from '../dom';

export function renderTitle(meta: Meta, auto: { day: number; ended: boolean } | null, manual: boolean): string {
  const cont = auto && !auto.ended ? `<button class="btn btn-accent btn-wide" data-ui="continue">Lanjutkan (hari ${auto.day})</button>` : '';
  return `<div class="screen title">
    <div class="title-card">
      <div class="eyebrow">Pulau Seruni, Kepulauan Karuna, 2031</div>
      <h1 class="logo">TANAH SUNYI</h1>
      <p class="tagline">${esc(SCENARIO.tagline)}</p>
      <div class="premise">${SCENARIO.premise.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
      <div class="title-btns">
        ${cont}
        <button class="btn ${cont ? '' : 'btn-accent'} btn-wide" data-ui="new-game">Permainan baru</button>
        ${meta.endings.length ? '<button class="btn btn-wide" data-ui="new-game-plus">New Game+ (peta sudah dikenal)</button>' : ''}
        <div class="btn-row">
          ${manual ? '<button class="btn" data-ui="load-manual">Muat save manual</button>' : ''}
          <button class="btn" data-ui="import">Impor save</button>
          <button class="btn btn-ghost" data-ui="help">Cara bermain</button>
          <button class="btn btn-ghost" data-ui="menu">Pengaturan</button>
        </div>
      </div>
      ${meta.endings.length ? `<h4>Ending ditemukan: ${meta.endings.length}</h4>${endingGallery(meta)}` : ''}
      <p class="muted small">Survival naratif turn-based, 45 sampai 120 menit. Tersimpan otomatis di perangkat ini. Tidak butuh akun atau internet.</p>
    </div>
  </div>`;
}

export function renderHelp(): string {
  return `<div class="modal-card menu">
    <div class="sub-head"><h2>Cara bermain</h2><button class="icon-btn" data-ui="close" aria-label="Tutup">✕</button></div>
    ${SCENARIO.help.map((p) => `<p>${esc(p)}</p>`).join('')}
    <button class="btn btn-wide btn-accent" data-ui="close">Mengerti</button>
  </div>`;
}
