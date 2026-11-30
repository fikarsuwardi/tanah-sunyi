/**
 * Status tubuh Arun: energi, kenyang, hidrasi, suhu, kesehatan, moral, kebersihan, dan kondisi
 * (luka, infeksi, keracunan). Kematian selalu didahului peringatan: kerusakan yang akan membunuh
 * dari keadaan belum kritis ditahan di ambang hidup sekali, dengan peringatan yang jelas.
 */
import type { ConditionId, DeathCause, GameState, StatId } from '../types';
import { ITEMS, LOCATIONS, WEATHER, itemName } from './data';
import { atBase, have, takeItem } from './inventory';
import { chance } from './rng';
import { addLog, clamp } from './util';
import { pushFx } from './fx';

export const CONDITION_NAMES: Record<ConditionId, string> = { luka: 'Luka', infeksi: 'Infeksi', keracunan: 'Keracunan' };

export function changeStat(s: GameState, stat: StatId, delta: number): void {
  if (stat === 'kesehatan' && delta < 0) {
    damage(s, -delta, 'luka');
    return;
  }
  s.stats[stat] = clamp(Math.round((s.stats[stat] + delta) * 10) / 10);
}

/** Kerusakan pada kesehatan dengan penyebab yang tercatat. */
export function damage(s: GameState, amount: number, cause: DeathCause): void {
  if (s.dead || amount <= 0) return;
  s.damageThisPhase[cause] = (s.damageThisPhase[cause] ?? 0) + amount;
  let next = s.stats.kesehatan - amount;
  if (next <= 0 && !s.warnedCritical) {
    next = 4;
    s.warnedCritical = true;
    addLog(s, 'Kamu nyaris mati. Tubuhmu tidak akan bertahan dari pukulan berikutnya. Pulihkan diri sekarang: obati luka, minum, makan, dan berlindung.', 'peringatan');
    pushFx('alarm');
  }
  s.stats.kesehatan = clamp(next);
  if (s.stats.kesehatan <= 0) die(s, mainCause(s, cause));
}

function mainCause(s: GameState, fallback: DeathCause): DeathCause {
  let best: DeathCause = fallback;
  let max = -1;
  for (const [c, v] of Object.entries(s.damageThisPhase)) {
    if ((v ?? 0) > max) {
      max = v ?? 0;
      best = c as DeathCause;
    }
  }
  return best;
}

export function die(s: GameState, cause: DeathCause): void {
  if (s.dead) return;
  s.stats.kesehatan = 0;
  s.dead = { cause, day: s.day, phase: s.phase, decisions: s.decisions.slice(-5).map((d) => `Hari ${d.day}: ${d.text}`) };
  s.active = null;
  s.queue = [];
  pushFx('mati');
}

export function addCondition(s: GameState, c: ConditionId): void {
  const fresh = !s.conditions[c];
  s.conditions[c] = c === 'keracunan' ? 3 : 1;
  if (fresh) addLog(s, conditionNews(c), 'buruk');
}

function conditionNews(c: ConditionId): string {
  if (c === 'luka') return 'Kamu terluka. Luka terbuka menguras kesehatan dan bisa terinfeksi bila tubuhmu kotor.';
  if (c === 'infeksi') return 'Lukamu terinfeksi: merah, bengkak, panas. Tanpa obat atau ramuan, kondisimu memburuk setiap fase.';
  return 'Kamu keracunan. Perut melilit, tubuh kehilangan cairan. Minum air bersih dan istirahat.';
}

export function removeCondition(s: GameState, c: ConditionId): void {
  delete s.conditions[c];
}

/** Aksi efektif per fase turun saat energi rendah. */
export function actionsForEnergy(energi: number): number {
  if (energi >= 30) return 3;
  if (energi >= 12) return 2;
  return 1;
}

/** Penalti peluang dari tubuh yang lemah. */
export function weaknessPenalty(s: GameState): number {
  let p = 0;
  if (s.stats.energi < 25) p += 0.12;
  if (s.stats.moral < 25) p += 0.1;
  if (s.stats.kesehatan < 30) p += 0.08;
  return p;
}

export function sheltered(s: GameState): boolean {
  if (LOCATIONS[s.location]?.tags.includes('shelter_alami')) return true;
  return atBase(s) && (s.structures.shelter?.durability ?? 0) > 0;
}

/** Suhu lingkungan yang dirasakan Arun saat ini. */
export function ambientTemp(s: GameState): number {
  const w = WEATHER[s.weather];
  const loc = LOCATIONS[s.location];
  let t = w.temp[s.phase] + (loc?.temp ?? 0);
  const night = s.phase === 'malam';
  if (loc?.tags.includes('shelter_alami')) t += night ? 10 : 6;
  if (atBase(s)) {
    const sh = s.structures.shelter?.durability ?? 0;
    if (sh > 0) t += (night ? 14 : 8) * Math.min(1, sh / 30);
    if (s.fire > 0) t += 12;
  }
  t += (s.clothing - 60) / 8;
  if (w.rain > 0 && !sheltered(s)) t -= 4;
  return t;
}

/** Penurunan status di akhir setiap fase. */
export function phaseTick(s: GameState): void {
  if (s.dead) return;
  const w = WEATHER[s.weather];
  const loc = LOCATIONS[s.location];
  const phaseMul = s.phase === 'siang' ? 1.5 : s.phase === 'malam' ? 0.3 : 1;
  const st = s.stats;

  changeStat(s, 'kenyang', -5);
  changeStat(s, 'hidrasi', -(5 + Math.max(0, w.hydration) * phaseMul + (loc?.tags.includes('kawah') ? 4 : 0)));
  changeStat(s, 'kebersihan', loc?.tags.includes('kotor') ? -5 : -2);
  if (w.rain > 0 && !sheltered(s)) changeStat(s, 'kebersihan', 2);

  // Suhu tubuh bergerak mendekati suhu lingkungan.
  const target = ambientTemp(s);
  st.suhu = clamp(Math.round((st.suhu + (target - st.suhu) * 0.45) * 10) / 10);

  if (st.hidrasi <= 0) damage(s, 12, 'dehidrasi');
  else if (st.hidrasi < 15) damage(s, 5, 'dehidrasi');
  else if (st.hidrasi < 25) changeStat(s, 'energi', -3);

  if (st.kenyang <= 0) {
    damage(s, 7, 'kelaparan');
    changeStat(s, 'energi', -6);
  } else if (st.kenyang < 15) {
    damage(s, 3, 'kelaparan');
    changeStat(s, 'energi', -4);
  } else if (st.kenyang < 25) changeStat(s, 'energi', -2);

  if (st.suhu < 22) damage(s, 9, 'hipotermia');
  else if (st.suhu < 30) {
    damage(s, 3, 'hipotermia');
    changeStat(s, 'energi', -3);
  }
  if (st.suhu > 84) {
    damage(s, 9, 'heatstroke');
    changeStat(s, 'hidrasi', -5);
  } else if (st.suhu > 76) {
    damage(s, 3, 'heatstroke');
    changeStat(s, 'hidrasi', -3);
  }

  // Kondisi.
  if (s.conditions.luka) {
    damage(s, 2, 'luka');
    s.conditions.luka += 1;
    const infectP = st.kebersihan < 25 ? 0.25 : st.kebersihan < 40 ? 0.08 : 0;
    if (!s.conditions.infeksi && chance(s, infectP)) addCondition(s, 'infeksi');
    if (s.conditions.luka > 9 && st.kebersihan >= 35) {
      removeCondition(s, 'luka');
      addLog(s, 'Lukamu akhirnya menutup sendiri.', 'baik');
    }
  }
  if (!s.conditions.infeksi && st.kebersihan < 10 && chance(s, 0.08)) addCondition(s, 'infeksi');
  if (s.conditions.infeksi) damage(s, 5, 'infeksi');
  if (s.conditions.keracunan) {
    damage(s, 5, 'keracunan');
    changeStat(s, 'hidrasi', -5);
    s.conditions.keracunan -= 1;
    if (s.conditions.keracunan <= 0) {
      removeCondition(s, 'keracunan');
      addLog(s, 'Racun di tubuhmu mereda.', 'baik');
    }
  }

  // Moral.
  if (st.hidrasi < 20 || st.kenyang < 20) changeStat(s, 'moral', -1);
  if (st.kebersihan < 25) changeStat(s, 'moral', -1);
  if (st.moral < 20) changeStat(s, 'energi', -2);

  // Pemulihan alami bila tubuh terawat.
  const calm = !s.conditions.infeksi && !s.conditions.keracunan;
  if (calm && st.hidrasi >= 40 && st.kenyang >= 40 && st.suhu >= 30 && st.suhu <= 76) {
    changeStat(s, 'kesehatan', s.conditions.luka ? 0.5 : 2);
  }
  if (st.kesehatan >= 35) s.warnedCritical = false;
}

export interface UseResult {
  ok: boolean;
  text: string;
}

/** Makan, minum, atau mengobati diri dengan sebuah item. */
export function consumeItem(s: GameState, id: string): UseResult {
  const def = ITEMS[id];
  const use = def?.use;
  if (!def || !use || have(s, id) <= 0) return { ok: false, text: 'Barang itu tidak ada.' };
  if (use.verb !== 'makan' && use.verb !== 'minum' && use.verb !== 'obati') return { ok: false, text: 'Barang itu tidak bisa dipakai begitu.' };
  takeItem(s, id, 1);
  const parts: string[] = [];
  const sariHere = s.allies.sari.companion && s.allies.sari.alive && atBase(s);
  const knows = !!use.safeWith && (s.knowledge.includes(use.safeWith) || sariHere);

  if (use.verb === 'obati') {
    if (id === 'herbal' && !knows) {
      changeStat(s, 'kesehatan', 2);
      return { ok: true, text: 'Kamu menempelkan daun-daun itu tanpa yakin mana yang benar. Sedikit membantu, tidak lebih.' };
    }
    if (use.stats) for (const [k, v] of Object.entries(use.stats)) changeStat(s, k as StatId, v ?? 0);
    for (const c of use.cures ?? []) {
      if (!s.conditions[c]) continue;
      if (c === 'infeksi' && use.cureChance && !chance(s, use.cureChance)) {
        parts.push('Infeksinya belum menyerah');
        continue;
      }
      removeCondition(s, c);
      parts.push(`${CONDITION_NAMES[c]} sembuh`);
    }
    pushFx('makan');
    return { ok: true, text: `Kamu memakai ${def.name}. ${parts.length ? parts.join(', ') + '.' : 'Tubuhmu terasa sedikit lebih baik.'}` };
  }

  if (use.stats) for (const [k, v] of Object.entries(use.stats)) changeStat(s, k as StatId, v ?? 0);
  pushFx(use.verb === 'minum' ? 'minum' : 'makan');
  if (use.poison && !knows && chance(s, use.poison)) {
    addCondition(s, 'keracunan');
    return { ok: true, text: `Kamu ${use.verb} ${def.name.toLowerCase()}. Tidak lama kemudian perutmu melilit.` };
  }
  return { ok: true, text: `Kamu ${use.verb} ${def.name.toLowerCase()}.` };
}

/** Pilihan minum terbaik yang ada (yang aman dulu). */
export function bestWater(s: GameState): string | null {
  for (const id of ['air_hujan', 'air_matang', 'kelapa', 'air_kotor']) if (have(s, id) > 0) return id;
  return null;
}

export function describeStat(stat: StatId, v: number): string {
  if (stat === 'suhu') {
    if (v < 22) return 'Hipotermia';
    if (v < 30) return 'Kedinginan';
    if (v < 40) return 'Dingin';
    if (v <= 66) return 'Nyaman';
    if (v <= 76) return 'Gerah';
    if (v <= 84) return 'Kepanasan';
    return 'Heatstroke';
  }
  if (v >= 70) return 'Baik';
  if (v >= 45) return 'Cukup';
  if (v >= 25) return 'Rendah';
  if (v > 0) return 'Kritis';
  return 'Habis';
}

export { itemName };
