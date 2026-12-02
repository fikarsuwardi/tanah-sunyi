/** Tujuan: quest aktif, babak cerita, kebenaran Candra, dan tiga jalan keluar. */
import type { GameState } from '../../game/types';
import { SCENARIO } from '../../game/systems/data';
import { objectives } from '../../game/systems/quest';
import { escapeRoutes } from '../../game/systems/actions';
import { actOf } from '../../game/systems/util';
import { bar, esc } from '../dom';
import { L } from '../../i18n/lang';

export function renderQuests(s: GameState): string {
  const act = SCENARIO.acts.find((a) => a.act === actOf(s.day))!;
  const list = objectives(s)
    .map(
      (o) => `<div class="quest ${o.status}">
        <div class="quest-head"><b>${esc(o.title)}</b><span class="pill ${o.type === 'utama' ? 'pill-accent' : ''}">${o.type === 'utama' ? L('Utama', 'Main') : L('Pribadi', 'Personal')}</span></div>
        <div>${o.status === 'done' ? '✓ ' : ''}${esc(o.text)}</div>
        ${o.status !== 'done' ? `<div class="muted small">${L('Petunjuk', 'Hint')}: ${esc(o.hint)}</div>` : ''}
        <div class="small muted">${L(`Langkah ${Math.min(o.step, o.total)} dari ${o.total}`, `Step ${Math.min(o.step, o.total)} of ${o.total}`)}</div>
      </div>`,
    )
    .join('');
  const routes = s.day >= 8 || s.flags.perahu_ditemukan
    ? escapeRoutes(s)
        .map((r) => `<div class="route"><b>${esc(r.title)}</b> <span class="muted small">${esc(r.where)}</span><ul>${r.steps.map((st) => `<li class="${st.done ? 'done' : ''}">${st.done ? '✓' : '○'} ${esc(st.text)}</li>`).join('')}</ul></div>`)
        .join('')
    : '';
  const truthMax = 8;
  return `<div class="loc-card"><h3>${esc(act.title)}</h3><p class="small">${esc(act.intro)}</p>
      <div class="small">${L('Kebenaran tentang Candra', 'The truth about Candra')} ${bar((Math.min(s.truth, truthMax) / truthMax) * 100, 'accent')} <span class="muted">${L(`${s.truth} potong bukti${s.truth >= SCENARIO.truthNeeded ? ', cukup untuk memahami' : ''}`, `${s.truth} pieces of evidence${s.truth >= SCENARIO.truthNeeded ? ', enough to understand' : ''}`)}</span></div>
      <div class="small muted">Candra: ${s.candra === 'tidur' ? L('tertidur', 'dormant') : s.candra === 'aktif' ? L('AKTIF', 'ACTIVE') : L('mati', 'dead')}</div>
    </div>
    ${list}
    ${routes ? `<h4>${L('Jalan keluar', 'Ways out')}</h4>${routes}` : ''}`;
}
