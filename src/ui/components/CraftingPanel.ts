/** Panel crafting: resep yang bisa dibuat, bahan yang kurang, dan alasannya. */
import type { GameState, RecipeDef } from '../../game/types';
import { recipesByKind } from '../../game/systems/crafting';
import { itemName } from '../../game/systems/data';
import { have } from '../../game/systems/inventory';
import { esc } from '../dom';

const KIND_LABEL: Record<RecipeDef['kind'], string> = { alat: 'Alat', bahan: 'Bahan', bangunan: 'Bangunan', masak: 'Masakan', perbaikan: 'Perbaikan' };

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
      const tools = (r.tools ?? []).map((t) => `<span class="chip ${have(s, t) ? 'has' : 'lack'}">alat: ${esc(itemName(t))}</span>`).join('');
      const reasons = st.reasons.map((x) => `<div class="reason">${esc(x)}</div>`).join('');
      const batch = r.kind === 'masak' && st.batch > 1 ? ` ×${st.batch}` : '';
      return `<div class="recipe ${st.ok ? 'ready' : ''}">
        <div class="recipe-head"><b>${esc(r.name)}${batch}</b><span class="muted small">${KIND_LABEL[r.kind]} · ${r.actions} aksi</span></div>
        <p class="small">${esc(r.desc)}</p>
        <div class="chips">${inputs}${tools}</div>
        ${reasons}
        ${st.ok ? `<button class="btn" data-cmd="craft" data-arg="${r.id}">${r.kind === 'bangunan' ? 'Bangun' : r.kind === 'masak' ? 'Masak' : r.kind === 'perbaikan' ? 'Perbaiki' : 'Buat'}</button>` : ''}
      </div>`;
    })
    .join('');
}

export function renderCraftingTab(s: GameState, filter: string): string {
  const tabs: [string, RecipeDef['kind'][], string][] = [
    ['alat', ['alat', 'bahan'], 'Alat'],
    ['bangunan', ['bangunan'], 'Bangun'],
    ['masak', ['masak'], 'Masak'],
    ['perbaikan', ['perbaikan'], 'Perbaiki'],
  ];
  const cur = tabs.find((t) => t[0] === filter) ?? tabs[0];
  const nav = tabs.map((t) => `<button class="seg ${t === cur ? 'on' : ''}" data-ui="craft:${t[0]}">${t[2]}</button>`).join('');
  return `<div class="segs">${nav}</div>${renderRecipes(s, cur[1])}`;
}
