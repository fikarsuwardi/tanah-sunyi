/** Kartu lokasi di atas peta saat pemain mengetuk sebuah lokasi. */
import type { GameState } from '../../game/types';
import { LOCATIONS } from '../../game/systems/data';
import { isUnlocked, travelOptions } from '../../game/systems/exploration';
import { esc, riskPill } from '../dom';
import { L } from '../../i18n/lang';

export function renderMapCard(s: GameState, id: string | null): string {
  if (!id) return '';
  const loc = LOCATIONS[id];
  if (!loc || !s.discovered.includes(id)) return '';
  const opt = travelOptions(s).find((o) => o.to === id);
  let action = '';
  if (id === s.location) action = `<span class="pill pill-ok">${L('Kamu di sini', 'You are here')}</span>`;
  else if (opt?.ok) {
    const confirm = opt.risk === 'Berbahaya' ? `data-confirm="${esc(L(`Perjalanan ke ${loc.name} berbahaya sekarang. Kamu bisa terluka. Tetap berangkat?`, `The way to ${loc.name} is dangerous right now. You could get hurt. Go anyway?`))}"` : '';
    action = `${riskPill(opt.risk)}<button class="btn btn-sm" data-cmd="travel" data-arg="${id}" ${confirm}>${L(`Pergi (${opt.cost} aksi)`, `Go (${opt.cost} ${opt.cost === 1 ? 'action' : 'actions'})`)}</button>`;
  } else if (opt) action = `<span class="muted small">${esc(opt.reason ?? '')}</span>`;
  else action = `<span class="muted small">${isUnlocked(s, id) ? L('Tidak terhubung langsung dari sini.', 'Not directly connected from here.') : esc(loc.lockedText ?? L('Terkunci.', 'Locked.'))}</span>`;
  return `<div class="map-card">
    <div class="sub-head"><b>${esc(loc.name)}</b><button class="icon-btn sm" data-ui="map-close" aria-label="${L('Tutup', 'Close')}">✕</button></div>
    <p class="small">${esc(s.phase === 'malam' ? loc.descNight : loc.desc)}</p>
    <p class="muted small">${esc(loc.risk)}</p>
    <div class="map-card-act">${action}</div>
  </div>`;
}
