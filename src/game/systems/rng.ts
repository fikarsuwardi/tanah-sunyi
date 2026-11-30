/**
 * RNG berbibit (mulberry32). Status RNG disimpan di state, sehingga permainan bisa diulang persis
 * dari save yang sama dan test bisa deterministik.
 */
import type { GameState } from '../types';

export function rand(s: GameState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function chance(s: GameState, p: number): boolean {
  return rand(s) < p;
}

export function randInt(s: GameState, min: number, max: number): number {
  return min + Math.floor(rand(s) * (max - min + 1));
}

export function pick<T>(s: GameState, list: T[]): T {
  return list[Math.floor(rand(s) * list.length)];
}

export function weighted<T>(s: GameState, entries: { value: T; weight: number }[]): T | null {
  const total = entries.reduce((sum, e) => sum + Math.max(0, e.weight), 0);
  if (total <= 0) return null;
  let r = rand(s) * total;
  for (const e of entries) {
    r -= Math.max(0, e.weight);
    if (r <= 0) return e.value;
  }
  return entries[entries.length - 1].value;
}
