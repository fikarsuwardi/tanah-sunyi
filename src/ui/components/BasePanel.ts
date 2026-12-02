/** Basis: bangunan, api, penampung, simpanan, sekutu, jatah, jebakan, dan perahu. */
import type { GameState, RationMode } from '../../game/types';
import { ALLY_IDS } from '../../game/types';
import { CHARACTERS, LOCATIONS, itemName } from '../../game/systems/data';
import { atBase, storageLimit, storageUsed } from '../../game/systems/inventory';
import { bar, esc } from '../dom';
import { L } from '../../i18n/lang';

function rations(): [RationMode, string, string][] {
  return [
    ['penuh', L('Penuh', 'Full'), L('Satu makanan dan satu air per sekutu per hari. Sekutu pulih dan membantu.', 'One food and one water per ally per day. Allies recover and help.')],
    ['hemat', L('Hemat', 'Half'), L('Setengah jatah. Persediaan awet, sekutu perlahan melemah.', 'Half rations. Supplies last longer, allies slowly weaken.')],
    ['tidak', L('Tidak ada', 'None'), L('Sekutu tidak diberi jatah. Mereka melemah cepat dan kehilangan kepercayaan.', 'Allies get nothing. They weaken fast and lose trust.')],
  ];
}

export function renderBase(s: GameState): string {
  const base = LOCATIONS[s.baseCamp];
  const structs = ['shelter', 'api_unggun', 'penampung_hujan', 'rak_penyimpanan']
    .map((id) => {
      const st = s.structures[id];
      const extra = id === 'api_unggun' && st ? (s.fire > 0 ? L(` · menyala ${s.fire} fase lagi`, ` · burning for ${s.fire} more phases`) : L(' · padam', ' · out')) : '';
      return `<div class="row ${st ? '' : 'locked'}"><div class="row-main"><b>${esc(itemName(id))}</b><span class="muted small">${st ? `${L('Kondisi', 'Condition')} ${Math.round(st.durability)}%${extra}` : L('Belum dibangun', 'Not built')}</span></div>${st ? bar(st.durability, st.durability < 30 ? 'danger' : 'ok') : ''}</div>`;
    })
    .join('');
  const companions = ALLY_IDS.filter((id) => s.allies[id].alive && s.allies[id].companion)
    .map((id) => `<div class="row"><div class="row-main"><b>${esc(CHARACTERS[id].name)}</b><span class="muted small">${L('Kesehatan', 'Health')}</span></div>${bar(s.allies[id].health, s.allies[id].health < 30 ? 'danger' : s.allies[id].health < 50 ? 'warn' : 'ok')}</div>`)
    .join('');
  const ration = rations().map(([id, label, hint]) => `<button class="seg ${s.ration === id ? 'on' : ''}" data-cmd="ration" data-arg="${id}" title="${esc(hint)}">${label}</button>`).join('');
  const rationHint = rations().find((r) => r[0] === s.ration)![2];
  const traps = s.traps.map((t) => `<li>${esc(LOCATIONS[t.loc].name)}, ${L(`dipasang hari ${t.day}`, `set on day ${t.day}`)}</li>`).join('');
  const boat = s.flags.perahu_ditemukan ? `<div class="row"><div class="row-main"><b>${esc(itemName('perahu_kecil'))}</b><span class="muted small">${esc(LOCATIONS.teluk_bulan.name)}</span></div>${bar(s.boat, s.boat >= 100 ? 'ok' : 'warn')}<span class="small">${s.boat}%</span></div>` : '';
  const beacon = s.structures.sinyal_darurat ? `<div class="row"><div class="row-main"><b>${esc(itemName('sinyal_darurat'))}</b><span class="muted small">${esc(LOCATIONS.tebing_angin.name)}</span></div><span class="pill pill-ok">${L('Terpasang', 'Installed')}</span></div>` : '';
  return `<div class="loc-card"><h3>⛺ ${L('Basis', 'Base')}: ${esc(base.name)}</h3>
      <p class="muted small">${atBase(s) ? L('Kamu sedang di basis.', 'You are at your base.') : L('Kamu sedang jauh dari basis.', 'You are away from your base.')} ${L('Simpanan', 'Storage')} ${storageUsed(s)} / ${storageLimit(s)} kg. ${L('Air hujan tertampung', 'Rainwater collected')}: ${s.storage.air_hujan ?? 0}.</p></div>
    <h4>${L('Bangunan', 'Structures')}</h4>${structs}${boat}${beacon}
    <h4>${L('Sekutu di basis', 'Allies at base')}</h4>${companions || `<p class="muted small">${L('Belum ada yang tinggal bersamamu.', 'No one lives with you yet.')}</p>`}
    <h4>${L('Aturan jatah', 'Rations')}</h4><div class="segs">${ration}</div><p class="muted small">${esc(rationHint)}</p>
    ${traps ? `<h4>${L('Jebakan terpasang', 'Traps set')}</h4><ul class="small">${traps}</ul>` : ''}`;
}
