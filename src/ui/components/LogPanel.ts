/** Catatan kejadian: singkat, naratif, dikelompokkan per hari. */
import type { GameState } from '../../game/types';
import { phaseLabel } from '../../game/systems/util';
import { L } from '../../i18n/lang';
import { esc } from '../dom';

export function renderLog(s: GameState, limit = 80): string {
  const entries = s.log.slice(-limit).reverse();
  let lastDay = -1;
  const rows = entries
    .map((e) => {
      const head = e.day !== lastDay ? `<div class="log-day">${L('Hari', 'Day')} ${e.day}</div>` : '';
      lastDay = e.day;
      return `${head}<div class="log-row tone-${e.tone}"><span class="log-ph">${phaseLabel(e.phase)}</span><span>${esc(e.text)}</span></div>`;
    })
    .join('');
  return `<div class="log">${rows || `<p class="muted">${L('Belum ada catatan.', 'Nothing logged yet.')}</p>`}</div>`;
}
