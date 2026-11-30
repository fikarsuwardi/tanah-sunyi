/** Layar kematian: penyebab, hari bertahan, keputusan penting, dan saran untuk permainan berikutnya. */
import type { GameState } from '../../game/types';
import { deathReport } from '../../game/systems/ending';
import { PHASE_NAMES } from '../../game/systems/util';
import { esc } from '../dom';

export function renderGameOver(s: GameState, hasManual: boolean): string {
  const r = deathReport(s)!;
  const decisions = r.decisions.length
    ? `<h4>Keputusan yang membawamu ke sini</h4><ul>${r.decisions.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`
    : `<h4>Keputusan yang membawamu ke sini</h4><p>Tidak ada satu keputusan besar yang tercatat. Kematian ini datang perlahan, dari kebutuhan dasar yang tidak terpenuhi hari demi hari.</p>`;
  const hints = r.hints.length ? `<ul>${r.hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : '';
  return `<div class="screen over">
    <div class="screen-card">
      <div class="eyebrow">Kamu tidak selamat</div>
      <h1>${esc(r.title)}</h1>
      <p class="lead">${esc(r.text)}</p>
      <p class="muted">Bertahan sampai hari ke-${r.day}, ${PHASE_NAMES[r.phase].toLowerCase()}.</p>
      ${decisions}
      <h4>Untuk run berikutnya</h4>
      <p>${esc(r.tip)}</p>
      ${hints}
      <div class="screen-btns">
        <button class="btn btn-accent" data-ui="new-game">Coba lagi</button>
        ${hasManual ? '<button class="btn" data-ui="load-manual">Muat save manual</button>' : ''}
        <button class="btn btn-ghost" data-ui="title">Kembali ke judul</button>
      </div>
    </div>
  </div>`;
}
