/** Tujuan: quest aktif, babak cerita, kebenaran Candra, dan tiga jalan keluar. */
import type { GameState } from '../../game/types';
import { SCENARIO } from '../../game/systems/data';
import { objectives } from '../../game/systems/quest';
import { escapeRoutes } from '../../game/systems/actions';
import { actOf } from '../../game/systems/util';
import { bar, esc } from '../dom';

export function renderQuests(s: GameState): string {
  const act = SCENARIO.acts.find((a) => a.act === actOf(s.day))!;
  const list = objectives(s)
    .map(
      (o) => `<div class="quest ${o.status}">
        <div class="quest-head"><b>${esc(o.title)}</b><span class="pill ${o.type === 'utama' ? 'pill-accent' : ''}">${o.type === 'utama' ? 'Utama' : 'Pribadi'}</span></div>
        <div>${o.status === 'done' ? '✓ ' : ''}${esc(o.text)}</div>
        ${o.status !== 'done' ? `<div class="muted small">Petunjuk: ${esc(o.hint)}</div>` : ''}
        <div class="small muted">Langkah ${Math.min(o.step, o.total)} dari ${o.total}</div>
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
      <div class="small">Kebenaran tentang Candra ${bar((Math.min(s.truth, truthMax) / truthMax) * 100, 'accent')} <span class="muted">${s.truth} potong bukti${s.truth >= SCENARIO.truthNeeded ? ', cukup untuk memahami' : ''}</span></div>
      <div class="small muted">Candra: ${s.candra === 'tidur' ? 'tertidur' : s.candra === 'aktif' ? 'AKTIF' : 'mati'}</div>
    </div>
    ${list}
    ${routes ? `<h4>Jalan keluar</h4>${routes}` : ''}`;
}
