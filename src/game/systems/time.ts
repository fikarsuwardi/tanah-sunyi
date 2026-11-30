/**
 * Waktu: 4 fase per hari (Pagi, Siang, Sore, Malam), 3 aksi utama per fase. Fase berakhir saat
 * aksi habis; hari berakhir setelah Malam, lalu sistem survival, sekutu, resource, dan cuaca
 * dievaluasi.
 */
import type { GameState } from '../types';
import { PHASES } from '../types';
import { LOCATIONS, SCENARIO, WEATHER } from './data';
import { atBase, spoilFood, takeFromStorage } from './inventory';
import { actionsForEnergy, changeStat, die, phaseTick, removeCondition, sheltered } from './survival';
import { dailyAllies, isCompanionHere } from './relationship';
import { checkStory, enqueue, runScheduled, triggerRandom } from './events';
import { rollForecast, rollPhaseWeather } from './weather';
import { addLog, PHASE_NAMES } from './util';
import { pushFx } from './fx';

/** Habiskan aksi. Bila aksi habis, fase berakhir. Aksi yang melebihi sisa fase dipotong dari fase berikutnya. */
export function spend(s: GameState, cost: number): void {
  if (cost <= 0 || s.dead || s.ending) return;
  s.flags.aksi = (s.flags.aksi ?? 0) + 1;
  if (cost <= s.actionsLeft) {
    s.actionsLeft -= cost;
  } else {
    s.flags.utang_aksi = cost - s.actionsLeft;
    s.actionsLeft = 0;
  }
  if (s.actionsLeft <= 0) endPhase(s);
}

export function endPhase(s: GameState): void {
  if (s.dead || s.ending) return;
  phaseTick(s);
  if (s.dead) return;
  const w = WEATHER[s.weather];

  if (s.fire > 0) {
    s.fire -= w.rain >= 3 && !sheltered(s) ? 2 : 1;
    if (s.fire <= 0) {
      s.fire = 0;
      if (atBase(s)) addLog(s, 'Api unggun padam.', 'info');
    }
  }
  if (w.rain > 0 && s.structures.penampung_hujan) {
    const cur = s.storage.air_hujan ?? 0;
    const add = Math.max(0, Math.min(w.rain, 10 - cur));
    if (add > 0) s.storage.air_hujan = cur + add;
  }
  for (const loc of Object.values(LOCATIONS)) {
    for (const r of loc.resources) {
      const extra = r.weather?.[s.weather];
      if (!extra) continue;
      const pool = (s.pools[loc.id] ??= {});
      pool[r.item] = Math.min(r.max + 3, (pool[r.item] ?? 0) + extra);
    }
  }
  const sh = s.structures.shelter;
  if (sh) {
    sh.durability -= s.weather === 'badai' ? (atBase(s) ? 4 : 8) : s.weather === 'hujan_deras' ? 2 : 0;
    if (sh.durability <= 0) {
      delete s.structures.shelter;
      addLog(s, 'Shelter-mu roboh diterjang cuaca. Kamu harus membangunnya lagi.', 'buruk');
    }
  }
  s.damageThisPhase = {};

  if (s.phase === 'malam') endDay(s);
  else {
    s.phase = PHASES[PHASES.indexOf(s.phase) + 1];
    startPhase(s);
  }
}

function startPhase(s: GameState): void {
  if (s.dead || s.ending) return;
  rollPhaseWeather(s);
  s.actionsMax = actionsForEnergy(s.stats.energi);
  const debt = s.flags.utang_aksi ?? 0;
  delete s.flags.utang_aksi;
  s.actionsLeft = Math.max(1, s.actionsMax - debt);
  s.randomThisPhase = 0;
  s.storageUsedPhase = false;
  if (s.phase === 'pagi' && s.rescueDay > 0 && s.day >= s.rescueDay) {
    s.rescueDay = 0;
    enqueue(s, 'f_penyelamat', true);
  }
  runScheduled(s);
  checkStory(s);
  triggerRandom(s, s.phase === 'malam' ? 'night' : 'phase');
  if (s.phase === 'malam') addLog(s, 'Malam turun. Tidur memulihkan tenaga, terutama di shelter dengan api menyala.', 'info');
}

function endDay(s: GameState): void {
  if (!s.slept) {
    // Malam habis tanpa tidur yang layak: Arun tertidur kelelahan di mana pun ia berada.
    rest(s, 0.55);
    changeStat(s, 'moral', -3);
    addLog(s, 'Kamu tertidur kelelahan tanpa sempat bersiap. Tidurmu dangkal dan tidak memulihkan banyak.', 'buruk');
  }
  if (s.day >= SCENARIO.deadlineDay) {
    if (s.candra === 'mati') {
      s.day += 1;
      s.phase = 'pagi';
      s.slept = false;
      s.actionsLeft = 3;
      s.actionsMax = 3;
      enqueue(s, 'f_akhir_aman', true);
      return;
    }
    die(s, 'anomali');
    return;
  }
  s.day += 1;
  s.phase = 'pagi';
  s.slept = false;
  s.usedToday = [];

  for (const loc of Object.values(LOCATIONS)) {
    const pool = (s.pools[loc.id] ??= {});
    for (const r of loc.resources) {
      if (r.regen > 0) pool[r.item] = Math.min(r.max, (pool[r.item] ?? 0) + r.regen);
    }
  }
  const spoiled = spoilFood(s);
  if (spoiled.length) addLog(s, `Membusuk semalam: ${spoiled.join(', ')}.`, 'buruk');
  dailyAllies(s);
  if (s.structures.shelter) s.structures.shelter.durability = Math.max(1, s.structures.shelter.durability - 2);
  s.clothing = Math.max(0, s.clothing - 2);
  startPhase(s);
  rollForecast(s);
  s.flags.autosave = s.day;
  addLog(s, `Hari ${s.day} dimulai. ${WEATHER[s.weather].name}.`, 'info');
}

/** Pemulihan tidur. `factor` di bawah 1 untuk tidur yang tidak direncanakan. */
function rest(s: GameState, factor: number): void {
  const roof = sheltered(s);
  const fire = atBase(s) && s.fire > 0;
  const rainy = WEATHER[s.weather].rain > 0;
  let energy = 34 + (roof ? 18 : 0) + (fire ? 6 : 0);
  if (!roof && rainy) {
    energy -= 8;
    changeStat(s, 'suhu', -6);
  }
  changeStat(s, 'energi', Math.round(energy * factor));
  if (s.stats.hidrasi > 30 && s.stats.kenyang > 30 && !s.conditions.infeksi) changeStat(s, 'kesehatan', Math.round((roof ? 7 : 4) * factor));
  if (roof && fire) changeStat(s, 'moral', 3);
  else if (!roof) changeStat(s, 'moral', -2);
}

/** Tidur di malam hari sampai pagi. */
export function sleep(s: GameState): string {
  const roof = sheltered(s);
  const fire = atBase(s) && s.fire > 0;
  rest(s, 1);
  let text = roof ? (fire ? 'Kamu tidur di bawah atap, dihangatkan bara api.' : 'Kamu tidur di bawah atap.') : 'Kamu tidur di tempat terbuka. Tidurmu gelisah.';
  if (isCompanionHere(s, 'sari') && s.conditions.luka && (s.storage.herbal ?? 0) > 0) {
    takeFromStorage(s, 'herbal', 1);
    removeCondition(s, 'luka');
    text += ' Sari merawat lukamu dengan herbal sebelum tidur.';
  }
  if (!LOCATIONS[s.location]?.tags.includes('camp') && !roof) {
    changeStat(s, 'energi', -8);
    text += ' Tempat ini tidak cocok untuk tidur.';
  }
  pushFx('tidur');
  addLog(s, text, 'info');
  s.slept = true;
  s.actionsLeft = 0;
  endPhase(s);
  return text;
}

export function phaseName(s: GameState): string {
  return PHASE_NAMES[s.phase];
}
