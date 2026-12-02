/** Inventori, simpanan basis, daya tahan alat, berat bawaan, dan pembusukan. */
import type { GameState } from '../types';
import { ITEMS, SCENARIO, itemName } from './data';
import { rand } from './rng';
import { addLog } from './util';
import { L } from '../../i18n/lang';

/** Urutan makanan yang dipakai otomatis (untuk sekutu, umpan, dan biaya "makanan apa saja"). */
export const FOOD_PRIORITY = ['beri', 'kelapa', 'ikan_bakar', 'daging_matang', 'daging_asap', 'ransum', 'ikan', 'daging_mentah'];
export const WATER_PRIORITY = ['air_hujan', 'air_matang', 'air_kotor'];

export function atBase(s: GameState): boolean {
  return s.location === s.baseCamp;
}

export function count(s: GameState, id: string): number {
  return s.inventory[id] ?? 0;
}

export function stored(s: GameState, id: string): number {
  return s.storage[id] ?? 0;
}

/** Jumlah yang bisa dipakai sekarang: tas, ditambah simpanan bila sedang di basis. */
export function have(s: GameState, id: string): number {
  if (id === '_makanan') return FOOD_PRIORITY.reduce((n, f) => n + have(s, f), 0);
  if (id === '_air') return WATER_PRIORITY.reduce((n, w) => n + have(s, w), 0);
  return count(s, id) + (atBase(s) ? stored(s, id) : 0);
}

export function addItem(s: GameState, id: string, n = 1): void {
  if (n <= 0) return;
  if (id === '_makanan' || id === '_air') return;
  if (!ITEMS[id]) return;
  s.inventory[id] = count(s, id) + n;
  const dur = ITEMS[id].durability;
  if (dur && (s.durability[id] === undefined || s.durability[id] <= 0)) s.durability[id] = dur;
}

function removeFrom(bag: Record<string, number>, id: string, n: number): number {
  const has = bag[id] ?? 0;
  const take = Math.min(has, n);
  if (take <= 0) return 0;
  bag[id] = has - take;
  if (bag[id] <= 0) delete bag[id];
  return take;
}

/** Ambil dari tas dulu, lalu simpanan (bila di basis). Mengembalikan jumlah yang benar-benar diambil. */
export function takeItem(s: GameState, id: string, n = 1): number {
  if (id === '_makanan') return takeAny(s, FOOD_PRIORITY, n);
  if (id === '_air') return takeAny(s, WATER_PRIORITY, n);
  let got = removeFrom(s.inventory, id, n);
  if (got < n && atBase(s)) got += removeFrom(s.storage, id, n - got);
  if (count(s, id) <= 0 && s.durability[id] !== undefined && stored(s, id) <= 0) delete s.durability[id];
  return got;
}

function takeAny(s: GameState, order: string[], n: number): number {
  let got = 0;
  for (const id of order) {
    while (got < n && have(s, id) > 0) got += takeItem(s, id, 1);
    if (got >= n) break;
  }
  return got;
}

/** Ambil dari simpanan basis saja (untuk event yang menyerang persediaan basis). */
export function takeFromStorage(s: GameState, id: string, n: number): number {
  if (id === '_makanan') {
    let got = 0;
    for (const f of FOOD_PRIORITY) {
      got += removeFrom(s.storage, f, n - got);
      if (got >= n) break;
    }
    return got;
  }
  return removeFrom(s.storage, id, n);
}

export function canPay(s: GameState, cost: Record<string, number> | undefined): boolean {
  if (!cost) return true;
  return Object.entries(cost).every(([id, n]) => have(s, id) >= n);
}

export function pay(s: GameState, cost: Record<string, number> | undefined): void {
  if (!cost) return;
  for (const [id, n] of Object.entries(cost)) takeItem(s, id, n);
}

export function missingFor(s: GameState, cost: Record<string, number>): string[] {
  const out: string[] = [];
  for (const [id, n] of Object.entries(cost)) {
    const h = have(s, id);
    if (h < n) out.push(`${itemName(id)} ${h}/${n}`);
  }
  return out;
}

/* ---------------------------------------------------------------- alat */

export function toolReady(s: GameState, id: string): boolean {
  if (have(s, id) <= 0) return false;
  const dur = ITEMS[id]?.durability;
  if (!dur) return true;
  return (s.durability[id] ?? dur) > 0;
}

export function toolBroken(s: GameState, id: string): boolean {
  return have(s, id) > 0 && !!ITEMS[id]?.durability && (s.durability[id] ?? 1) <= 0;
}

/** Kurangi daya tahan. Alat yang habis menjadi rusak (tetap di tas, bisa diperbaiki). */
export function wearTool(s: GameState, id: string, amount = 1): void {
  const dur = ITEMS[id]?.durability;
  if (!dur || have(s, id) <= 0) return;
  const before = s.durability[id] ?? dur;
  const after = Math.max(0, before - amount);
  s.durability[id] = after;
  if (before > 0 && after <= 0) addLog(s, L(`${itemName(id)} rusak. Perbaiki dengan aksi Memperbaiki.`, `Your ${itemName(id).toLowerCase()} broke. Fix it with the Repair action.`), 'buruk');
}

export function repairTools(s: GameState, percent: number): string[] {
  const fixed: string[] = [];
  for (const id of Object.keys(s.inventory)) {
    const dur = ITEMS[id]?.durability;
    if (!dur) continue;
    const cur = s.durability[id] ?? dur;
    if (cur >= dur) continue;
    s.durability[id] = Math.min(dur, cur + Math.ceil((dur * percent) / 100));
    fixed.push(itemName(id));
  }
  return fixed;
}

/* ----------------------------------------------------- berat dan simpanan */

export function carryWeight(s: GameState): number {
  let w = 0;
  for (const [id, n] of Object.entries(s.inventory)) w += (ITEMS[id]?.weight ?? 0) * n;
  return Math.round(w * 10) / 10;
}

export function carryLimit(_s: GameState): number {
  return SCENARIO.carryLimit;
}

export function overloaded(s: GameState): boolean {
  return carryWeight(s) > carryLimit(s);
}

export function storageUsed(s: GameState): number {
  let w = 0;
  for (const [id, n] of Object.entries(s.storage)) w += (ITEMS[id]?.weight ?? 0) * n;
  return Math.round(w * 10) / 10;
}

export function storageLimit(s: GameState): number {
  return s.structures.rak_penyimpanan ? SCENARIO.storageLimitRack : SCENARIO.storageLimit;
}

/** Pindahkan dari tas ke simpanan basis. */
export function storeItem(s: GameState, id: string, n: number): number {
  if (!atBase(s)) return 0;
  const w = ITEMS[id]?.weight ?? 0;
  const room = w > 0 ? Math.floor((storageLimit(s) - storageUsed(s)) / w + 1e-9) : n;
  const moved = removeFrom(s.inventory, id, Math.min(n, room));
  if (moved > 0) s.storage[id] = stored(s, id) + moved;
  return moved;
}

/** Ambil dari simpanan basis ke tas. */
export function retrieveItem(s: GameState, id: string, n: number): number {
  if (!atBase(s)) return 0;
  const moved = removeFrom(s.storage, id, n);
  if (moved > 0) addItem(s, id, moved);
  return moved;
}

/** Badai dan hujan menghilangkan sebagian simpanan. Rak penyimpanan melindungi sebagian besar. */
export function loseStorage(s: GameState, fraction: number): number {
  const f = s.structures.rak_penyimpanan ? fraction * 0.25 : fraction;
  let lost = 0;
  for (const [id, n] of Object.entries(s.storage)) {
    if (ITEMS[id]?.keep) continue;
    const k = Math.floor(n * f + rand(s) * 0.5);
    lost += removeFrom(s.storage, id, k);
  }
  return lost;
}

/** Makanan membusuk tiap pergantian hari. Rak penyimpanan memperlambatnya. */
export function spoilFood(s: GameState): string[] {
  const notes: string[] = [];
  const rack = !!s.structures.rak_penyimpanan;
  const bags: [Record<string, number>, number][] = [
    [s.inventory, 1],
    [s.storage, rack ? 0.5 : 1],
  ];
  for (const [bag, mul] of bags) {
    for (const [id, n] of Object.entries(bag)) {
      const spoil = (ITEMS[id]?.spoil ?? 0) * mul;
      if (spoil <= 0) continue;
      const k = Math.min(n, Math.floor(n * spoil + rand(s)));
      if (k > 0) {
        removeFrom(bag, id, k);
        notes.push(`${k} ${itemName(id)}`);
      }
    }
  }
  return notes;
}

export function isFood(id: string): boolean {
  return ITEMS[id]?.use?.verb === 'makan';
}

export function isWater(id: string): boolean {
  return ITEMS[id]?.use?.verb === 'minum';
}
