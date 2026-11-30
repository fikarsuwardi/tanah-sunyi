/** Basis: bangunan, api, penampung, simpanan, sekutu, jatah, jebakan, dan perahu. */
import type { GameState, RationMode } from '../../game/types';
import { ALLY_IDS } from '../../game/types';
import { CHARACTERS, LOCATIONS, itemName } from '../../game/systems/data';
import { atBase, storageLimit, storageUsed } from '../../game/systems/inventory';
import { bar, esc } from '../dom';

const RATION: [RationMode, string, string][] = [
  ['penuh', 'Penuh', 'Satu makanan dan satu air per sekutu per hari. Sekutu pulih dan membantu.'],
  ['hemat', 'Hemat', 'Setengah jatah. Persediaan awet, sekutu perlahan melemah.'],
  ['tidak', 'Tidak ada', 'Sekutu tidak diberi jatah. Mereka melemah cepat dan kehilangan kepercayaan.'],
];

export function renderBase(s: GameState): string {
  const base = LOCATIONS[s.baseCamp];
  const structs = ['shelter', 'api_unggun', 'penampung_hujan', 'rak_penyimpanan']
    .map((id) => {
      const st = s.structures[id];
      const extra = id === 'api_unggun' && st ? (s.fire > 0 ? ` · menyala ${s.fire} fase lagi` : ' · padam') : '';
      return `<div class="row ${st ? '' : 'locked'}"><div class="row-main"><b>${esc(itemName(id))}</b><span class="muted small">${st ? `Kondisi ${Math.round(st.durability)}%${extra}` : 'Belum dibangun'}</span></div>${st ? bar(st.durability, st.durability < 30 ? 'danger' : 'ok') : ''}</div>`;
    })
    .join('');
  const companions = ALLY_IDS.filter((id) => s.allies[id].alive && s.allies[id].companion)
    .map((id) => `<div class="row"><div class="row-main"><b>${esc(CHARACTERS[id].name)}</b><span class="muted small">Kesehatan</span></div>${bar(s.allies[id].health, s.allies[id].health < 30 ? 'danger' : s.allies[id].health < 50 ? 'warn' : 'ok')}</div>`)
    .join('');
  const ration = RATION.map(([id, label, hint]) => `<button class="seg ${s.ration === id ? 'on' : ''}" data-cmd="ration" data-arg="${id}" title="${esc(hint)}">${label}</button>`).join('');
  const rationHint = RATION.find((r) => r[0] === s.ration)![2];
  const traps = s.traps.map((t) => `<li>${esc(LOCATIONS[t.loc].name)}, dipasang hari ${t.day}</li>`).join('');
  const boat = s.flags.perahu_ditemukan ? `<div class="row"><div class="row-main"><b>${esc(itemName('perahu_kecil'))}</b><span class="muted small">Di Teluk Bulan</span></div>${bar(s.boat, s.boat >= 100 ? 'ok' : 'warn')}<span class="small">${s.boat}%</span></div>` : '';
  const beacon = s.structures.sinyal_darurat ? `<div class="row"><div class="row-main"><b>${esc(itemName('sinyal_darurat'))}</b><span class="muted small">Tebing Angin</span></div><span class="pill pill-ok">Terpasang</span></div>` : '';
  return `<div class="loc-card"><h3>⛺ Basis: ${esc(base.name)}</h3>
      <p class="muted small">${atBase(s) ? 'Kamu sedang di basis.' : 'Kamu sedang jauh dari basis.'} Simpanan ${storageUsed(s)} / ${storageLimit(s)} kg. Air hujan tertampung: ${s.storage.air_hujan ?? 0}.</p></div>
    <h4>Bangunan</h4>${structs}${boat}${beacon}
    <h4>Sekutu di basis</h4>${companions || '<p class="muted small">Belum ada yang tinggal bersamamu.</p>'}
    <h4>Aturan jatah</h4><div class="segs">${ration}</div><p class="muted small">${esc(rationHint)}</p>
    ${traps ? `<h4>Jebakan terpasang</h4><ul class="small">${traps}</ul>` : ''}`;
}
