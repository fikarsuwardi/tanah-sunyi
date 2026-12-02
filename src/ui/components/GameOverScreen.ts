/** Layar kematian: penyebab, hari bertahan, keputusan penting, dan saran untuk permainan berikutnya. */
import type { GameState } from '../../game/types';
import { deathReport } from '../../game/systems/ending';
import { phaseLabel } from '../../game/systems/util';
import { L } from '../../i18n/lang';
import { esc } from '../dom';

export function renderGameOver(s: GameState, hasManual: boolean): string {
  const r = deathReport(s)!;
  const decisions = r.decisions.length
    ? `<h4>${L('Keputusan yang membawamu ke sini', 'The decisions that led you here')}</h4><ul>${r.decisions.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`
    : `<h4>${L('Keputusan yang membawamu ke sini', 'The decisions that led you here')}</h4><p>${L('Tidak ada satu keputusan besar yang tercatat. Kematian ini datang perlahan, dari kebutuhan dasar yang tidak terpenuhi hari demi hari.', 'No single big decision was recorded. This death came slowly, from basic needs that went unmet day after day.')}</p>`;
  const hints = r.hints.length ? `<ul>${r.hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : '';
  return `<div class="screen over">
    <div class="screen-card">
      <div class="eyebrow">${L('Kamu tidak selamat', 'You did not survive')}</div>
      <h1>${esc(r.title)}</h1>
      <p class="lead">${esc(r.text)}</p>
      <p class="muted">${L(`Bertahan sampai hari ke-${r.day}, ${phaseLabel(r.phase).toLowerCase()}.`, `Survived until day ${r.day}, ${phaseLabel(r.phase).toLowerCase()}.`)}</p>
      ${decisions}
      <h4>${L('Untuk run berikutnya', 'For your next run')}</h4>
      <p>${esc(r.tip)}</p>
      ${hints}
      <div class="screen-btns">
        <button class="btn btn-accent" data-ui="new-game">${L('Coba lagi', 'Try again')}</button>
        ${hasManual ? `<button class="btn" data-ui="load-manual">${L('Muat save manual', 'Load manual save')}</button>` : ''}
        <button class="btn btn-ghost" data-ui="title">${L('Kembali ke judul', 'Back to title')}</button>
      </div>
    </div>
  </div>`;
}
