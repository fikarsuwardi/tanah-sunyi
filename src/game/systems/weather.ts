/** Cuaca: rantai Markov per fase, cuaca paksaan dari skenario, dan prakiraan esok hari. */
import type { GameState, PhaseId, WeatherId } from '../types';
import { SCENARIO, WEATHER } from './data';
import { rand, weighted } from './rng';
import { actOf } from './util';

function forced(day: number, phase: PhaseId): WeatherId | null {
  return SCENARIO.forcedWeather.find((f) => f.day === day && f.phase === phase)?.weather ?? null;
}

/** Pilih cuaca berikutnya dari cuaca sekarang. Babak III dan Candra aktif membawa lebih banyak anomali. */
export function nextWeather(s: GameState, from: WeatherId): WeatherId {
  const def = WEATHER[from];
  const act = actOf(s.day);
  const entries = Object.entries(def.next).map(([id, w]) => {
    let weight = w ?? 0;
    if (id === 'kabut_anomali') weight *= s.candra === 'aktif' ? 3 : act === 2 ? 1.3 : 1;
    if (id === 'badai' || id === 'gelombang_ekstrem') weight *= act === 3 ? 1.6 : 1;
    if (id === 'badai' && act === 1) weight *= 0.5;
    if (s.candra === 'mati' && id === 'kabut_anomali') weight = 0;
    return { value: id as WeatherId, weight };
  });
  return weighted(s, entries) ?? from;
}

/** Cuaca di awal fase baru. Cuaca cenderung bertahan beberapa fase. */
export function rollPhaseWeather(s: GameState): void {
  const f = forced(s.day, s.phase);
  if (f) {
    s.weather = f;
    return;
  }
  if (s.phase === 'pagi') {
    s.weather = s.forecast;
  } else if (rand(s) < 0.3) {
    s.weather = nextWeather(s, s.weather);
  }
  if (s.candra === 'mati' && s.weather === 'kabut_anomali') s.weather = 'berawan';
}

/** Prakiraan cuaca pagi esok hari (dibaca bila tahu cara membaca langit). */
export function rollForecast(s: GameState): void {
  const f = forced(s.day + 1, 'pagi');
  s.forecast = f ?? nextWeather(s, s.weather);
}

export function canForecast(s: GameState): boolean {
  return s.knowledge.includes('ilmu_cuaca') || (s.allies.pakmat.companion && s.allies.pakmat.alive);
}

/** Badai yang sudah pasti datang dalam beberapa hari (cuaca paksaan dari cerita). */
export function upcomingStorm(s: GameState, within: number): { day: number; phase: PhaseId; weather: WeatherId } | null {
  return SCENARIO.forcedWeather.find((f) => (f.weather === 'badai' || f.weather === 'hujan_deras') && f.day >= s.day && f.day <= s.day + within && !(f.day === s.day && f.phase === s.phase)) ?? null;
}
