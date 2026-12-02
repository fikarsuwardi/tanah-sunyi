/** Panel crafting: resep yang bisa dibuat, bahan yang kurang, dan alasannya. */
import type { GameState, RecipeDef } from '../../game/types';
import { recipesByKind } from '../../game/systems/crafting';
import { itemName } from '../../game/systems/data';
import { have } from '../../game/systems/inventory';
import { esc } from '../dom';
import { L } from '../../i18n/lang';

function kindLabel(k: RecipeDef['kind']): string {
  const m: Record<RecipeDef['kind'], [string, string]> = { alat: ['Alat', 'Tool'], bahan: ['Bahan', 'Material'], bangunan: ['Bangunan', 'Structure'], masak: ['Masakan', 'Cooking'], perbaikan: ['Perbaikan', 'Repair'] };
  return L(m[k][0], m[k][1]);
}

export function renderRecipes(s: GameState, kinds: RecipeDef['kind'][]): string {
  const list = recipesByKind(s, kinds).sort((a, b) => Number(b.ok) - Number(a.ok));
  return list
    .map((st) => {
      const r = st.def;
      const inputs = Object.entries(r.inputs)
        .map(([id, n]) => {
          const h = have(s, id);
          const need = n * (r.kind === 'masak' ? Math.max(1, st.batch) : 1);
          return `<span class="chip ${h >= n ? 'has' : 'lack'}">${esc(itemName(id))} ${Math.min(h, 99)}/${need}</span>`;
        })
        .join('');
      const tools = (r.tools ?? []).map((t) => `<span class="chip ${have(s, t) ? 'has' : 'lack'}">${L('alat', 'tool')}: ${esc(itemName(t))}</span>`).join('');
      const reasons = st.reasons.map((x) => `<div class="reason">${esc(x)}</div>`).join('');
      const batch = r.kind === 'masak' && st.batch > 1 ? ` ×${st.batch}` : '';
      return `<div class="recipe ${st.ok ? 'ready' : ''}">
        <div class="recipe-head"><b>${esc(r.name)}${batch}</b><span class="muted small">${kindLabel(r.kind)} · ${L(`${r.actions} aksi`, `${r.actions} ${r.actions === 1 ? 'action' : 'actions'}`)}</span></div>
        <p class="small">${esc(r.desc)}</p>
        <div class="chips">${inputs}${tools}</div>
        ${reasons}
        ${st.ok ? `<button class="btn" data-cmd="craft" data-arg="${r.id}">${r.kind === 'bangunan' ? L('Bangun', 'Build') : r.kind === 'masak' ? L('Masak', 'Cook') : r.kind === 'perbaikan' ? L('Perbaiki', 'Repair') : L('Buat', 'Make')}</button>` : ''}
      </div>`;
    })
    .join('');
}

export function renderCraftingTab(s: GameState, filter: string): string {
  const tabs: [string, RecipeDef['kind'][], string][] = [
    ['alat', ['alat', 'bahan'], L('Alat', 'Tools')],
    ['bangunan', ['bangunan'], L('Bangun', 'Build')],
    ['masak', ['masak'], L('Masak', 'Cook')],
    ['perbaikan', ['perbaikan'], L('Perbaiki', 'Repair')],
  ];
  const cur = tabs.find((t) => t[0] === filter) ?? tabs[0];
  const nav = tabs.map((t) => `<button class="seg ${t === cur ? 'on' : ''}" data-ui="craft:${t[0]}">${t[2]}</button>`).join('');
  return `<div class="segs">${nav}</div>${renderRecipes(s, cur[1])}`;
}
