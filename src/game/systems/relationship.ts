/**
 * Relasi Trust, Doubt, Bond untuk setiap karakter, Jejak moral, kehadiran karakter, dan
 * kehidupan sekutu di basis (jatah, kontribusi harian, kesehatan).
 */
import type { AllyId, GameState, JejakId, RelCharId } from '../types';
import { ALLY_IDS } from '../types';
import { CHARACTERS, charName } from './data';
import { atBase, FOOD_PRIORITY, WATER_PRIORITY, takeFromStorage, takeItem, count } from './inventory';
import { addLog, clamp, setFlag } from './util';
import { changeStat } from './survival';
import { L } from '../../i18n/lang';

/** Nilai yang paling dihargai tiap karakter memperbesar kenaikan Trust. */
const VALUE_AXIS: Partial<Record<RelCharId, JejakId>> = { sari: 'manusiawi', rendra: 'pragmatis', pakmat: 'pemberontak' };

export function changeRelation(s: GameState, who: RelCharId, key: 'trust' | 'doubt' | 'bond', delta: number): number {
  let d = delta;
  if (key === 'trust' && d > 0) {
    const axis = VALUE_AXIS[who];
    if (axis) d *= 1 + Math.min(0.4, s.jejak[axis] * 0.05);
  }
  const r = s.relations[who];
  const before = r[key];
  r[key] = clamp(Math.round(before + d));
  return r[key] - before;
}

export function addJejak(s: GameState, axis: JejakId, n: number): void {
  s.jejak[axis] = Math.max(0, s.jejak[axis] + n);
}

/** Jejak yang paling menonjol, untuk teks dan ringkasan. */
export function dominantJejak(s: GameState): JejakId | null {
  const entries = Object.entries(s.jejak) as [JejakId, number][];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][1] > 0 ? entries[0][0] : null;
}

export function isCompanionHere(s: GameState, id: AllyId): boolean {
  const a = s.allies[id];
  return a.alive && a.companion && atBase(s);
}

/** Apakah karakter bisa diajak bicara di lokasi saat ini. */
export function present(s: GameState, id: AllyId): boolean {
  const a = s.allies[id];
  if (!a.alive || !a.met) return false;
  if (a.companion) return atBase(s);
  if (id === 'pakmat') return s.location === 'desa_terlantar';
  if (id === 'rendra') return s.location === 'tebing_angin' && !s.flags.rendra_pergi;
  if (id === 'sari') return s.location === 'teluk_bulan' && !!s.flags.sari_sendiri;
  return false;
}

export function companions(s: GameState): AllyId[] {
  return ALLY_IDS.filter((id) => s.allies[id].alive && s.allies[id].companion);
}

export function joinAlly(s: GameState, id: AllyId): void {
  const a = s.allies[id];
  if (!a.alive) return;
  a.met = true;
  if (!a.companion) {
    a.companion = true;
    if (id === 'sari') delete s.flags.sari_sendiri;
    addLog(s, L(`${charName(id)} bergabung di basismu. ${CHARACTERS[id].allyBenefit ?? ''}`, `${charName(id)} joins your base. ${CHARACTERS[id].allyBenefit ?? ''}`), 'baik');
  }
}

export function killAlly(s: GameState, id: AllyId, reason?: string): void {
  const a = s.allies[id];
  if (!a.alive) return;
  a.alive = false;
  a.companion = false;
  a.health = 0;
  setFlag(s, `${id}_mati`);
  changeStat(s, 'moral', -18);
  addLog(s, reason ?? L(`${charName(id)} meninggal. Pulau ini terasa jauh lebih sunyi.`, `${charName(id)} is dead. The island feels far quieter.`), 'buruk');
}

export function changeAllyHealth(s: GameState, id: AllyId, delta: number): void {
  const a = s.allies[id];
  if (!a.alive) return;
  a.health = clamp(a.health + delta);
  if (a.health <= 0) killAlly(s, id);
}

function feed(s: GameState, order: string[]): boolean {
  for (const id of order) {
    if (takeFromStorage(s, id, 1) > 0) return true;
  }
  if (atBase(s)) {
    for (const id of order) {
      if (count(s, id) > 0) {
        takeItem(s, id, 1);
        return true;
      }
    }
  }
  return false;
}

/** Kehidupan sekutu di basis setiap pergantian hari. */
export function dailyAllies(s: GameState): void {
  const food = s.fire > 0 ? FOOD_PRIORITY : FOOD_PRIORITY.filter((f) => f !== 'ikan' && f !== 'daging_mentah');
  const water = s.fire > 0 ? WATER_PRIORITY : WATER_PRIORITY.filter((w) => w !== 'air_kotor');
  for (const id of companions(s)) {
    const name = charName(id);
    let fed = false;
    if (s.ration === 'penuh') {
      const ate = feed(s, food);
      const drank = feed(s, water);
      fed = ate && drank;
      if (fed) changeAllyHealth(s, id, 6);
      else {
        changeAllyHealth(s, id, ate || drank ? -6 : -12);
        changeRelation(s, id, 'trust', -3);
        changeRelation(s, id, 'doubt', 4);
        addLog(s, L(`${name} tidak mendapat jatah ${ate ? 'air' : drank ? 'makanan' : 'makan dan minum'} hari ini. Persediaan basis kosong.`, `${name} got no ${ate ? 'water' : drank ? 'food' : 'food or water'} today. The base stores are empty.`), 'buruk');
      }
    } else if (s.ration === 'hemat') {
      const got = s.day % 2 === 0 ? feed(s, food) || feed(s, water) : feed(s, water) || feed(s, food);
      fed = got;
      changeAllyHealth(s, id, got ? -2 : -10);
      if (id === 'sari') changeRelation(s, id, 'doubt', 1);
    } else {
      changeAllyHealth(s, id, -14);
      changeRelation(s, id, 'trust', -5);
      changeRelation(s, id, 'doubt', 6);
      addLog(s, L(`${name} tidak mendapat jatah apa pun. Tubuhnya melemah.`, `${name} got no rations at all and is getting weaker.`), 'buruk');
    }
    const a = s.allies[id];
    if (!a.alive) continue;
    const daily = CHARACTERS[id].daily;
    if (fed && daily && a.health >= 40) {
      for (const [item, qty] of Object.entries(daily.items)) s.storage[item] = (s.storage[item] ?? 0) + qty;
      addLog(s, daily.text, 'baik');
    }
    if (a.health < 30) addLog(s, L(`${name} sangat lemah. Ia butuh makan, minum, atau obat.`, `${name} is very weak and needs food, water, or medicine.`), 'peringatan');
    if (s.relations[id].bond >= 30 && atBase(s)) changeStat(s, 'moral', 2);
  }
}

export function relationWord(v: number): string {
  if (v >= 75) return L('Sangat tinggi', 'Very high');
  if (v >= 50) return L('Tinggi', 'High');
  if (v >= 25) return L('Sedang', 'Medium');
  if (v > 5) return L('Rendah', 'Low');
  return L('Tidak ada', 'None');
}

export { ALLY_IDS };
