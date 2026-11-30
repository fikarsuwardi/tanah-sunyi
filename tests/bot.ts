/** Pemain otomatis sederhana untuk menguji keseimbangan dan alur permainan. */
import type { GameState } from '../src/game/types';
import { perform, type Command } from '../src/game/systems/actions';
import { afterStep } from '../src/game/systems/actions';
import { choiceAvailable, eventDef, successChance } from '../src/game/systems/events';
import { atBase, have } from '../src/game/systems/inventory';
import { recipeStatus } from '../src/game/systems/crafting';
import { RECIPES } from '../src/game/systems/data';
import { newGame } from '../src/game/systems/state';
import { travelOptions } from '../src/game/systems/exploration';

const AVOID = ['sendiri', 'tinggal', 'korban', 'rendra', 'pakmat', 'usir', 'biar'];

export function chooseFor(s: GameState, prefer: string[] = []): Command {
  const act = s.active!;
  if (act.result) return { type: 'dismiss' };
  const def = eventDef(act.id)!;
  const avail = def.choices.filter((c) => choiceAvailable(s, c).ok);
  for (const p of prefer) {
    const c = avail.find((x) => x.id === p);
    if (c) return { type: 'choose', choice: c.id };
  }
  if (def.id.startsWith('f_')) {
    const wait = avail.find((c) => c.id === 'belum' || c.id === 'pergi');
    if (wait) return { type: 'choose', choice: wait.id };
  }
  const ranked = avail
    .filter((c) => !AVOID.includes(c.id) || avail.length === 1)
    .sort((a, b) => successChance(s, b.check) - successChance(s, a.check) - ((b.success.effects?.damage?.amount ?? 0) - (a.success.effects?.damage?.amount ?? 0)) / 100);
  const c = ranked[0] ?? avail[0] ?? def.choices[def.choices.length - 1];
  return { type: 'choose', choice: c.id };
}

function firstHave(s: GameState, ids: string[]): string | null {
  return ids.find((id) => have(s, id) > 0) ?? null;
}

function tryCraft(s: GameState, ids: string[]): Command | null {
  for (const id of ids) {
    const r = RECIPES[id];
    if (r?.output.item && r.kind === 'alat' && have(s, r.output.item) > 0) continue;
    if (r && recipeStatus(s, r).ok) return { type: 'craft', recipe: id };
  }
  return null;
}

/** Kebijakan bertahan hidup yang masuk akal, tanpa mengejar cerita. */
export function survivalStep(s: GameState): Command {
  if (s.active) return chooseFor(s);
  const st = s.stats;
  if (st.hidrasi < 62) {
    const w = firstHave(s, ['air_hujan', 'air_matang', 'kelapa']) ?? (st.hidrasi < 30 ? firstHave(s, ['air_kotor']) : null);
    if (w) return { type: 'use', item: w };
  }
  if (st.kenyang < 55) {
    const f = firstHave(s, ['daging_matang', 'ikan_bakar', 'daging_asap', 'ransum', 'kelapa', 'beri']) ?? (st.kenyang < 20 ? firstHave(s, ['ikan']) : null);
    if (f) return { type: 'use', item: f };
  }
  if ((s.conditions.infeksi || s.conditions.keracunan || (s.conditions.luka && st.kesehatan < 50)) && have(s, 'obat') > 0) return { type: 'use', item: 'obat' };
  if (s.conditions.luka && have(s, 'herbal') > 0 && s.knowledge.includes('ilmu_herbal')) return { type: 'use', item: 'herbal' };
  if (st.kebersihan < 35 && ['teluk_bulan', 'hutan_seruni', 'pantai_karam', 'desa_terlantar', 'gua_kupu'].includes(s.location)) return { type: 'bathe' };
  const base = atBase(s);
  if (s.phase === 'malam') {
    if (!base) {
      const home = travelOptions(s).find((o) => o.to === s.baseCamp && o.ok);
      if (home && s.actionsLeft >= home.cost) return { type: 'travel', to: home.to };
    }
    if (base && s.structures.api_unggun && s.fire === 0 && have(s, 'kayu') >= 2) return { type: 'fire' };
    return { type: 'sleep' };
  }
  if (base) {
    const c = tryCraft(s, ['r_api_unggun', 'r_shelter', 'r_penampung', 'r_kapak', 'r_kail', 'r_ember', 'r_tombak', 'r_rak', 'r_obor']);
    if (c) return c;
    if (s.clothing < 45) {
      const t = tryCraft(s, ['r_tambal_pakaian']);
      if (t) return t;
    }
    if ((s.structures.shelter?.durability ?? 100) < 50) {
      const t = tryCraft(s, ['r_perbaiki_shelter']);
      if (t) return t;
    }
    const t = tryCraft(s, ['r_perbaiki_alat']);
    if (t && Object.entries(s.durability).some(([, v]) => v <= 2)) return t;
    const needCook = have(s, 'ikan') + have(s, 'daging_mentah') + have(s, 'air_kotor') > 0;
    if (needCook && s.structures.api_unggun && s.fire === 0 && have(s, 'kayu') >= 2) return { type: 'fire' };
    if (s.fire > 0) {
      const cook = tryCraft(s, ['r_ikan_bakar', 'r_daging_matang', 'r_air_matang']);
      if (cook) return cook;
    }
    if (have(s, 'serat') >= 3 && have(s, 'tali') < 2) {
      const tl = tryCraft(s, ['r_tali']);
      if (tl) return tl;
    }
  }
  const pool = s.pools[s.location] ?? {};
  const wants: [string, number][] = [
    ['kelapa', 4],
    ['kayu', 9],
    ['serat', 7],
    ['batu', 5],
    ['plastik', 5],
    ['kain', 3],
    ['logam', 2],
    ['air_kotor', 4],
  ];
  for (const [id, n] of wants) if (have(s, id) < n && (pool[id] ?? 0) > 0) return { type: 'gather', item: id };
  if (['jaring', 'kail', 'tombak'].some((t) => have(s, t) > 0) && (pool.ikan ?? 0) > 0 && have(s, 'ikan') + have(s, 'ikan_bakar') < 6) return { type: 'fish' };
  if ((s.explored[s.location] ?? 0) < 1) return { type: 'explore' };
  // Bergerak: pagi dan siang ke tempat sumber daya, sore pulang.
  const opts = travelOptions(s).filter((o) => o.ok);
  if (s.phase === 'sore' && !base) {
    const home = opts.find((o) => o.to === s.baseCamp);
    if (home) return { type: 'travel', to: home.to };
  }
  if (s.phase !== 'sore') {
    const target = have(s, 'kayu') < 9 || have(s, 'serat') < 7 ? 'hutan_seruni' : 'teluk_bulan';
    const t = opts.find((o) => o.to === target) ?? opts.find((o) => o.to === s.baseCamp);
    if (t && t.to !== s.location) return { type: 'travel', to: t.to };
  }
  return { type: 'rest' };
}

export interface RunResult {
  state: GameState;
  maxDay: number;
  steps: number;
}

export function run(seed: number, policy: (s: GameState) => Command, until = 30, maxSteps = 4000): RunResult {
  const s = newGame(seed);
  afterStep(s);
  let steps = 0;
  let maxDay = s.day;
  while (!s.dead && !s.ending && s.day <= until && steps < maxSteps) {
    const cmd = policy(s);
    const r = perform(s, cmd);
    if (!r.ok && cmd.type !== 'choose' && cmd.type !== 'dismiss') {
      // Aksi gagal tanpa menghabiskan aksi: istirahat agar tidak terjebak.
      if (s.active) continue;
      perform(s, s.phase === 'malam' ? { type: 'sleep' } : { type: 'rest' });
    }
    maxDay = Math.max(maxDay, s.day);
    steps++;
  }
  return { state: s, maxDay, steps };
}
