/** Crafting, memasak, membangun, dan memperbaiki. Semua resep datang dari recipes.json. */
import type { GameState, RecipeDef } from '../types';
import { ITEMS, LOCATIONS, RECIPE_LIST, KNOWLEDGE, itemName } from './data';
import { addItem, atBase, have, repairTools, takeItem, toolBroken, toolReady, wearTool } from './inventory';
import { applyEffects, checkConditions } from './events';
import { isCompanionHere } from './relationship';
import { addLog, clamp, setFlag } from './util';
import { pushFx } from './fx';
import { L } from '../../i18n/lang';

export interface RecipeStatus {
  def: RecipeDef;
  ok: boolean;
  reasons: string[];
  missing: string[];
  batch: number;
}

/** Bisakah basis pertama didirikan di sini (saat belum ada bangunan atau simpanan di basis lama)? */
export function canFoundBase(s: GameState): boolean {
  const loc = LOCATIONS[s.location];
  if (!loc?.tags.includes('camp') || s.location === s.baseCamp) return false;
  const anyStructure = ['shelter', 'api_unggun', 'penampung_hujan', 'rak_penyimpanan'].some((id) => s.structures[id]);
  return !anyStructure && Object.keys(s.storage).length === 0;
}

function stationCheck(s: GameState, r: RecipeDef): string | null {
  if (r.station === 'mana_saja') return null;
  if (r.station === 'api') {
    if (!atBase(s) || !s.structures.api_unggun) return L('Butuh api unggun di basis.', 'Needs a campfire at the base.');
    if (s.fire <= 0) return L('Api unggun harus menyala. Gunakan aksi Membuat api.', 'The campfire must be lit. Use the Make fire action.');
    return null;
  }
  if (r.station === 'basis') {
    if (atBase(s)) return null;
    if (r.output.structure === 'shelter' && canFoundBase(s)) return null;
    return L(`Hanya bisa di basis (${LOCATIONS[s.baseCamp]?.name ?? s.baseCamp}).`, `Only at your base (${LOCATIONS[s.baseCamp]?.name ?? s.baseCamp}).`);
  }
  if (s.location !== r.station) return L(`Hanya bisa di ${LOCATIONS[r.station]?.name ?? r.station}.`, `Only at ${LOCATIONS[r.station]?.name ?? r.station}.`);
  return null;
}

function batchFor(s: GameState, r: RecipeDef): number {
  let max = r.batch ?? 1;
  for (const [tool, n] of Object.entries(r.batchWith ?? {})) if (toolReady(s, tool)) max = Math.max(max, n);
  let n = max;
  for (const [id, need] of Object.entries(r.inputs)) n = Math.min(n, Math.floor(have(s, id) / need));
  return Math.max(0, n);
}

function repairBlock(s: GameState, r: RecipeDef): string | null {
  switch (r.output.repair) {
    case 'pakaian':
      return s.clothing >= 95 ? L('Pakaianmu masih utuh.', 'Your clothes are still whole.') : null;
    case 'alat': {
      const worn = Object.keys(s.inventory).some((id) => {
        const d = ITEMS[id]?.durability;
        return d && (s.durability[id] ?? d) < d;
      });
      return worn ? null : L('Tidak ada alat yang aus.', 'No tools are worn.');
    }
    case 'shelter':
      return (s.structures.shelter?.durability ?? 100) >= 98 ? L('Shelter masih kokoh.', 'The shelter is still sturdy.') : null;
    case 'perahu':
      return s.boat >= 100 ? L('Perahu sudah siap berlayar.', 'The boat is ready to sail.') : null;
    default:
      return null;
  }
}

export function recipeStatus(s: GameState, r: RecipeDef): RecipeStatus {
  const reasons: string[] = [];
  const st = stationCheck(s, r);
  if (st) reasons.push(st);
  if (r.knowledge && !s.knowledge.includes(r.knowledge)) reasons.push(r.knowledgeHint ?? L(`Butuh pengetahuan: ${KNOWLEDGE[r.knowledge] ?? r.knowledge}.`, `Needs knowledge: ${KNOWLEDGE[r.knowledge] ?? r.knowledge}.`));
  if (r.requires && !checkConditions(s, r.requires)) reasons.push(r.requiresHint ?? L('Syarat belum terpenuhi.', 'Requirements not met.'));
  if (r.output.structure && s.structures[r.output.structure]) reasons.push(L('Sudah dibangun.', 'Already built.'));
  if (r.output.item && ITEMS[r.output.item]?.category === 'langka' && have(s, r.output.item) > 0) reasons.push(L('Kamu sudah memilikinya.', 'You already have one.'));
  const rb = repairBlock(s, r);
  if (rb) reasons.push(rb);
  for (const t of r.tools ?? []) {
    if (!toolReady(s, t)) reasons.push(toolBroken(s, t) ? L(`${itemName(t)} rusak.`, `${itemName(t)} is broken.`) : L(`Butuh ${itemName(t)}.`, `Needs ${itemName(t)}.`));
  }
  const missing: string[] = [];
  for (const [id, n] of Object.entries(r.inputs)) {
    const h = have(s, id);
    if (h < n) missing.push(`${itemName(id)} ${h}/${n}`);
  }
  const batch = batchFor(s, r);
  return { def: r, ok: reasons.length === 0 && missing.length === 0 && batch > 0, reasons, missing, batch };
}

export function recipesByKind(s: GameState, kinds: RecipeDef['kind'][]): RecipeStatus[] {
  return RECIPE_LIST.filter((r) => kinds.includes(r.kind)).map((r) => recipeStatus(s, r));
}

/** Jalankan resep. Pemanggil yang menghabiskan aksi (lihat actions.ts). */
export function craft(s: GameState, id: string): { ok: boolean; text: string; summary: string[] } {
  const r = RECIPE_LIST.find((x) => x.id === id);
  if (!r) return { ok: false, text: L('Resep tidak dikenal.', 'Unknown recipe.'), summary: [] };
  const st = recipeStatus(s, r);
  if (!st.ok) return { ok: false, text: [...st.reasons, ...st.missing.map((m) => L(`Kurang ${m}`, `Missing ${m}`))].join(' '), summary: [] };
  const n = r.kind === 'masak' ? st.batch : 1;
  for (const [item, need] of Object.entries(r.inputs)) takeItem(s, item, need * n);
  for (const t of r.tools ?? []) wearTool(s, t);
  s.stats.energi = clamp(s.stats.energi - r.energy);
  const summary: string[] = [];
  let text = '';
  const o = r.output;
  if (o.item) {
    addItem(s, o.item, (o.qty ?? 1) * n);
    summary.push(`+${(o.qty ?? 1) * n} ${itemName(o.item)}`);
    text = L(`Kamu membuat ${(o.qty ?? 1) * n > 1 ? (o.qty ?? 1) * n + ' ' : ''}${itemName(o.item).toLowerCase()}.`, `You make ${(o.qty ?? 1) * n > 1 ? (o.qty ?? 1) * n + ' ' : ''}${itemName(o.item).toLowerCase()}.`);
  }
  if (o.structure) {
    if (o.structure === 'shelter' && s.location !== s.baseCamp) {
      s.baseCamp = s.location;
      addLog(s, L(`${LOCATIONS[s.location].name} kini menjadi basismu.`, `${LOCATIONS[s.location].name} is now your base.`), 'baik');
    }
    s.structures[o.structure] = { durability: 100 };
    if (o.structure === 'shelter' && s.baseCamp === 'gua_kupu') setFlag(s, 'basis_gua');
    text = L(`${itemName(o.structure)} berdiri.`, `The ${itemName(o.structure).toLowerCase()} is built.`);
    summary.push(L(`Bangunan baru: ${itemName(o.structure)}`, `New structure: ${itemName(o.structure)}`));
  }
  if (o.repair === 'pakaian') {
    s.clothing = clamp(s.clothing + (o.amount ?? 40));
    text = L('Pakaianmu kembali utuh, sebisanya.', 'Your clothes are whole again, more or less.');
  } else if (o.repair === 'alat') {
    const fixed = repairTools(s, o.amount ?? 60);
    text = L(`Kamu memperbaiki ${fixed.join(', ').toLowerCase()}.`, `You repair: ${fixed.join(', ').toLowerCase()}.`);
  } else if (o.repair === 'shelter' && s.structures.shelter) {
    s.structures.shelter.durability = clamp(s.structures.shelter.durability + (o.amount ?? 40));
    text = L('Shelter kembali kokoh.', 'The shelter is sturdy again.');
  } else if (o.repair === 'perahu') {
    const gain = (o.amount ?? 20) + (s.knowledge.includes('ilmu_perahu') ? 12 : 0) + (isCompanionHere(s, 'pakmat') || s.allies.pakmat.companion ? 8 : 0);
    s.boat = clamp(s.boat + gain);
    text = s.boat >= 100 ? L('Perahu siap berlayar. Layarnya menggembung oleh angin pertama.', 'The boat is ready to sail. Its sail fills with the first wind.') : L(`${itemName('perahu_kecil')}: ${s.boat}% siap.`, `${itemName('perahu_kecil')}: ${s.boat}% ready.`);
    summary.push(L(`Perahu ${s.boat}%`, `Boat ${s.boat}%`));
  } else if (o.repair === 'menara') {
    setFlag(s, 'menara_diperbaiki');
    text = L('Antena menara tersambung kembali. Menara ini bisa memancarkan sinyal lagi.', 'The tower antenna is reconnected. It can transmit again.');
  }
  summary.push(...applyEffects(s, r.effects));
  pushFx(r.kind === 'masak' ? 'api' : 'craft');
  addLog(s, text, 'baik');
  return { ok: true, text, summary };
}
