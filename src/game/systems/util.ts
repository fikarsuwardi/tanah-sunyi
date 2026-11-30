import type { GameState, LogEntry } from '../types';

export function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, v));
}

export function addLog(s: GameState, text: string, tone: LogEntry['tone'] = 'info'): void {
  s.log.push({ day: s.day, phase: s.phase, text, tone });
  if (s.log.length > 250) s.log.splice(0, s.log.length - 250);
}

export function recordDecision(s: GameState, text: string): void {
  s.decisions.push({ day: s.day, text });
  if (s.decisions.length > 60) s.decisions.splice(0, s.decisions.length - 60);
}

export function flag(s: GameState, name: string): number {
  return s.flags[name] ?? 0;
}

export function setFlag(s: GameState, name: string, value = 1): void {
  s.flags[name] = value;
}

export const PHASE_NAMES: Record<string, string> = { pagi: 'Pagi', siang: 'Siang', sore: 'Sore', malam: 'Malam' };

export function actOf(day: number): number {
  return day >= 22 ? 3 : day >= 8 ? 2 : 1;
}
