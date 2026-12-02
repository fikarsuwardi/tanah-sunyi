/** Peta dan eksplorasi: jalur, kunci lokasi, perjalanan, penjelajahan, dan resource pool. */
import type { ConnectionDef, GameState, RiskLabel } from '../types';
import { ITEMS, LOCATIONS, WEATHER, itemName } from './data';
import { addItem, carryLimit, carryWeight, have, overloaded, toolReady, wearTool } from './inventory';
import { chance, pick, rand } from './rng';
import { addCondition, damage } from './survival';
import { applyEffects, checkConditions, riskLabel } from './events';
import { addLog } from './util';
import { L } from '../../i18n/lang';

export interface TravelOption {
  to: string;
  name: string;
  cost: number;
  risk: RiskLabel;
  ok: boolean;
  reason?: string;
  discovered: boolean;
}

export function connectionCost(s: GameState, from: string, c: ConnectionDef): number {
  return s.flags[`conn_${from}_${c.to}`] ?? c.cost;
}

export function isUnlocked(s: GameState, id: string): boolean {
  if (s.unlocked.includes(id)) return true;
  const loc = LOCATIONS[id];
  return !loc?.unlock || checkConditions(s, loc.unlock);
}

export function travelDanger(s: GameState, c: ConnectionDef): number {
  let d = c.danger * WEATHER[s.weather].travelDanger;
  if (s.knowledge.includes('ilmu_jalur')) d *= 0.5;
  if (s.weather === 'kabut_anomali' && have(s, 'kompas') > 0) d *= 0.5;
  if (s.phase === 'malam') d *= 1.5;
  if (overloaded(s)) d += 0.05;
  return d;
}

export function travelOptions(s: GameState): TravelOption[] {
  const here = LOCATIONS[s.location];
  if (!here) return [];
  return here.connections.map((c) => {
    const dest = LOCATIONS[c.to];
    const discovered = s.discovered.includes(c.to);
    const cost = connectionCost(s, s.location, c);
    const danger = travelDanger(s, c);
    const risk: RiskLabel = s.weather === 'badai' || danger >= 0.25 ? 'Berbahaya' : riskLabel(1 - danger * 2.2);
    let ok = discovered;
    let reason: string | undefined = discovered ? undefined : L('Belum ditemukan. Jelajahi sekitar untuk menemukan jalan.', 'Not found yet. Explore around to find the way.');
    if (ok && c.requires && !checkConditions(s, c.requires)) {
      ok = false;
      reason = c.lockedText ?? L('Jalan ini belum bisa dilalui.', 'This path cannot be used yet.');
    }
    if (ok && !isUnlocked(s, c.to)) {
      ok = false;
      reason = dest.lockedText ?? L('Tempat ini terkunci.', 'This place is locked.');
    }
    return { to: c.to, name: discovered ? dest.name : L('Tempat yang belum dikenal', 'Unknown place'), cost, risk, ok, reason, discovered };
  });
}

/** Berjalan ke lokasi yang terhubung. Mengembalikan teks perjalanan. */
export function travel(s: GameState, to: string): { ok: boolean; text: string; cost: number } {
  const opt = travelOptions(s).find((o) => o.to === to);
  if (!opt) return { ok: false, text: L('Tidak ada jalan ke sana dari sini.', 'There is no path there from here.'), cost: 0 };
  if (!opt.ok) return { ok: false, text: opt.reason ?? L('Jalan tertutup.', 'The path is blocked.'), cost: 0 };
  const conn = LOCATIONS[s.location].connections.find((c) => c.to === to)!;
  const danger = travelDanger(s, conn);
  const dest = LOCATIONS[to];
  const parts: string[] = [];
  s.stats.energi = Math.max(0, s.stats.energi - (5 * opt.cost + (overloaded(s) ? 4 : 0)));
  s.stats.hidrasi = Math.max(0, s.stats.hidrasi - 2 * opt.cost);
  if (chance(s, danger)) {
    const storm = s.weather === 'badai' || s.weather === 'hujan_deras' || s.weather === 'gelombang_ekstrem';
    const mishaps = storm
      ? [L('Angin menjatuhkan dahan ke bahumu.', 'The wind drops a branch on your shoulder.'), L('Kamu tergelincir di lumpur dan lututmu terbentur batu.', 'You slip in the mud and crack your knee on a rock.')]
      : [L('Kakimu terkilir di akar yang tersembunyi.', 'You twist your ankle on a hidden root.'), L('Duri rotan merobek lenganmu.', 'Rattan thorns tear your arm.'), L('Batu longgar membuatmu jatuh terguling.', 'A loose rock sends you tumbling.')];
    parts.push(pick(s, mishaps));
    damage(s, storm ? 8 : 5, storm ? 'badai' : 'luka');
    if (chance(s, 0.4)) addCondition(s, 'luka');
    if (chance(s, 0.25)) s.clothing = Math.max(0, s.clothing - 10);
  }
  s.location = to;
  if (!s.unlocked.includes(to)) s.unlocked.push(to);
  const first = !s.flags[`visit_${to}`];
  s.flags[`visit_${to}`] = 1;
  if (s.location === 'gua_kupu' && !s.flags.basis_gua && s.baseCamp === 'gua_kupu') s.flags.basis_gua = 1;
  const text = `${first ? L('Tiba untuk pertama kali di', 'You arrive for the first time at') : L('Tiba di', 'You arrive at')} ${dest.name}.${parts.length ? ' ' + parts.join(' ') : ''}`;
  addLog(s, `${L('Tiba di', 'Arrived at')} ${dest.name}.${parts.length ? ' ' + parts.join(' ') : ''}`, parts.length ? 'buruk' : 'info');
  return { ok: true, text, cost: opt.cost };
}

/** Telusuri sekitar: tiap tingkat eksplorasi membuka rahasia lokasi. */
export function explore(s: GameState): { text: string; summary: string[] } {
  const loc = LOCATIONS[s.location];
  const lvl = s.explored[s.location] ?? 0;
  if (lvl < loc.explore.length) {
    const entry = loc.explore[lvl];
    s.explored[s.location] = lvl + 1;
    const summary = applyEffects(s, entry.effects);
    addLog(s, `${loc.name}: ${entry.text.split('. ')[0]}.`, 'cerita');
    return { text: entry.text, summary };
  }
  // Sudah disisir habis: kadang masih ada temuan kecil.
  const pool = s.pools[s.location] ?? {};
  const items = Object.keys(pool).filter((k) => pool[k] > 0);
  if (items.length && rand(s) < 0.5) {
    const id = pick(s, items);
    pool[id] -= 1;
    addItem(s, id, 1);
    return { text: L(`Kamu menyisir lagi dan menemukan sedikit ${itemName(id).toLowerCase()} yang terlewat.`, `You search again and find a little ${itemName(id).toLowerCase()} you missed.`), summary: [`+1 ${itemName(id)}`] };
  }
  return { text: L('Kamu menyisir tempat ini sekali lagi. Tidak ada yang baru, hanya kelelahan.', 'You search this place once more. Nothing new, only tiredness.'), summary: [] };
}

export function poolWord(n: number): string {
  if (n >= 6) return L('Melimpah', 'Plenty');
  if (n >= 3) return L('Cukup', 'Some');
  if (n >= 1) return L('Sedikit', 'Little');
  return L('Habis', 'None');
}

export interface GatherOption {
  item: string;
  name: string;
  amount: number;
  word: string;
  renewable: boolean;
  bonus?: string;
}

export function gatherOptions(s: GameState): GatherOption[] {
  const loc = LOCATIONS[s.location];
  const pool = s.pools[s.location] ?? {};
  return loc.resources
    .filter((r) => r.item !== 'ikan')
    .map((r) => {
      const n = pool[r.item] ?? 0;
      let bonus: string | undefined;
      if (r.item === 'kayu' && toolReady(s, 'kapak_batu')) bonus = L('Kapak: hasil ganda', 'Axe: double yield');
      if (r.item === 'serat' && toolReady(s, 'pisau')) bonus = L('Pisau: hasil lebih', 'Knife: more yield');
      if (r.item === 'air_kotor' && toolReady(s, 'ember')) bonus = L('Ember: hasil lebih', 'Bucket: more yield');
      return { item: r.item, name: itemName(r.item), amount: n, word: poolWord(n), renewable: r.regen > 0, bonus };
    });
}

/** Ambil bahan dari lokasi. */
export function gather(s: GameState, item: string): { ok: boolean; text: string } {
  const pool = s.pools[s.location] ?? {};
  const avail = pool[item] ?? 0;
  if (avail <= 0) return { ok: false, text: L(`${itemName(item)} di sini sudah habis untuk sementara.`, `The ${itemName(item).toLowerCase()} here has run out for now.`) };
  const w = ITEMS[item]?.weight ?? 1;
  if (carryWeight(s) + w > carryLimit(s)) return { ok: false, text: L('Tasmu sudah penuh. Simpan barang di basis atau tinggalkan sebagian.', 'Your bag is full. Store items at the base or drop some.') };
  let n = 2;
  if (item === 'kayu' && toolReady(s, 'kapak_batu')) {
    n = 4;
    wearTool(s, 'kapak_batu');
  }
  if (item === 'serat' && toolReady(s, 'pisau')) {
    n = 3;
    wearTool(s, 'pisau');
  }
  if (item === 'air_kotor' && toolReady(s, 'ember')) {
    n = 4;
    wearTool(s, 'ember');
  }
  if (['logam', 'kabel', 'komponen', 'baterai', 'obat', 'bahan_bakar'].includes(item)) n = 1;
  if (s.stats.energi < 15) n = Math.max(1, n - 1);
  n = Math.min(n, avail);
  const room = Math.max(1, Math.floor((carryLimit(s) - carryWeight(s)) / Math.max(0.1, w)));
  n = Math.min(n, room);
  pool[item] = avail - n;
  addItem(s, item, n);
  return { ok: true, text: L(`Kamu mengumpulkan ${n} ${itemName(item).toLowerCase()}.`, `You gather ${n} ${itemName(item).toLowerCase()}.`) };
}
