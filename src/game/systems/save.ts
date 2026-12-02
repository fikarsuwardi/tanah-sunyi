/**
 * Simpan dan muat: autosave tiap pergantian hari, simpan manual di basis, ekspor dan impor file
 * JSON, versi save, dan validasi saat memuat. Data lintas permainan (ending terbuka, pengaturan)
 * disimpan terpisah sebagai meta.
 */
import type { GameState } from '../types';
import { PHASES, STAT_IDS } from '../types';
import { ITEMS, LOCATIONS } from './data';
import { newGame, SAVE_VERSION } from './state';
import { L, detectLang, isLang, type Lang } from '../../i18n/lang';

export const KEY_AUTO = 'tanah-sunyi:auto';
export const KEY_MANUAL = 'tanah-sunyi:manual';
export const KEY_META = 'tanah-sunyi:meta';

export interface SaveFile {
  game: 'tanah-sunyi';
  version: number;
  savedAt: string;
  state: GameState;
}

export interface Settings {
  sound: boolean;
  volume: number;
  bigText: boolean;
  reduceMotion: boolean;
  confirmRisky: boolean;
  lang: Lang;
}

export interface Meta {
  endings: string[];
  deaths: number;
  runs: number;
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = { sound: true, volume: 0.6, bigText: false, reduceMotion: false, confirmRisky: true, lang: 'id' };

/** Bahasa untuk kunjungan pertama, dari bahasa browser. */
function browserLang(): Lang {
  return detectLang(typeof navigator === 'undefined' ? 'id' : navigator.language);
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function storage(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Salinan state yang aman untuk disimpan (tanpa event aktif yang setengah jalan). */
function snapshot(s: GameState): GameState {
  const copy = structuredClone(s);
  copy.version = SAVE_VERSION;
  return copy;
}

export function serialize(s: GameState): string {
  const file: SaveFile = { game: 'tanah-sunyi', version: SAVE_VERSION, savedAt: new Date().toISOString(), state: snapshot(s) };
  return JSON.stringify(file);
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Migrasi dari versi lama. Versi 1 adalah versi pertama, jadi belum ada yang perlu diubah. */
function migrate(state: Record<string, unknown>, from: number): Record<string, unknown> {
  void from;
  return state;
}

export type ValidateResult = { ok: true; state: GameState } | { ok: false; error: string };

export function validate(raw: unknown): ValidateResult {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return { ok: false, error: L('File bukan JSON yang valid.', 'The file is not valid JSON.') };
    }
  }
  if (!isObj(data) || data.game !== 'tanah-sunyi') return { ok: false, error: L('Ini bukan file save TANAH SUNYI.', 'This is not a TANAH SUNYI save file.') };
  const version = typeof data.version === 'number' ? data.version : 0;
  if (version < 1 || version > SAVE_VERSION) return { ok: false, error: L(`Versi save ${version} tidak didukung oleh game ini (versi ${SAVE_VERSION}).`, `Save version ${version} is not supported by this game (version ${SAVE_VERSION}).`) };
  if (!isObj(data.state)) return { ok: false, error: L('Isi save rusak: state tidak ditemukan.', 'The save is damaged: no game state found.') };
  const st = migrate(data.state, version);
  const day = st.day;
  if (typeof day !== 'number' || day < 1 || day > 40) return { ok: false, error: L('Isi save rusak: hari tidak valid.', 'The save is damaged: invalid day.') };
  if (typeof st.phase !== 'string' || !PHASES.includes(st.phase as never)) return { ok: false, error: L('Isi save rusak: fase tidak valid.', 'The save is damaged: invalid phase.') };
  if (!isObj(st.stats) || !STAT_IDS.every((k) => typeof (st.stats as Record<string, unknown>)[k] === 'number')) return { ok: false, error: L('Isi save rusak: status karakter tidak lengkap.', 'The save is damaged: character status is incomplete.') };
  if (typeof st.location !== 'string' || !LOCATIONS[st.location]) return { ok: false, error: L('Isi save rusak: lokasi tidak dikenal.', 'The save is damaged: unknown location.') };
  if (!isObj(st.inventory)) return { ok: false, error: L('Isi save rusak: inventori tidak valid.', 'The save is damaged: invalid inventory.') };
  for (const bag of ['inventory', 'storage'] as const) {
    const b = st[bag];
    if (!isObj(b)) continue;
    for (const [id, n] of Object.entries(b)) {
      if (!ITEMS[id] || typeof n !== 'number' || n < 0 || !Number.isFinite(n)) delete b[id];
    }
  }
  const seed = typeof st.seed === 'number' ? st.seed : 1;
  const base = newGame(seed) as unknown as Record<string, unknown>;
  const merged = { ...base, ...st } as unknown as GameState;
  for (const k of STAT_IDS) merged.stats[k] = Math.max(0, Math.min(100, merged.stats[k]));
  if (!LOCATIONS[merged.baseCamp]) merged.baseCamp = merged.location;
  merged.version = SAVE_VERSION;
  return { ok: true, state: merged };
}

export function saveTo(key: string, s: GameState, store: Store | null = storage()): boolean {
  if (!store) return false;
  try {
    store.setItem(key, serialize(s));
    return true;
  } catch {
    return false;
  }
}

export function loadFrom(key: string, store: Store | null = storage()): ValidateResult {
  const raw = store?.getItem(key);
  if (!raw) return { ok: false, error: L('Belum ada save.', 'No save yet.') };
  return validate(raw);
}

export function savedAt(key: string, store: Store | null = storage()): { day: number; phase: string; savedAt: string; ended: boolean } | null {
  const raw = store?.getItem(key);
  if (!raw) return null;
  try {
    const f = JSON.parse(raw) as SaveFile;
    return { day: f.state.day, phase: f.state.phase, savedAt: f.savedAt, ended: !!(f.state.dead || f.state.ending) };
  } catch {
    return null;
  }
}

export function clearSaves(store: Store | null = storage()): void {
  store?.removeItem(KEY_AUTO);
  store?.removeItem(KEY_MANUAL);
}

export function loadMeta(store: Store | null = storage()): Meta {
  const fresh: Meta = { endings: [], deaths: 0, runs: 0, settings: { ...DEFAULT_SETTINGS, lang: browserLang() } };
  try {
    const raw = store?.getItem(KEY_META);
    if (!raw) return fresh;
    const m = JSON.parse(raw) as Partial<Meta>;
    return {
      endings: Array.isArray(m.endings) ? m.endings.filter((e) => typeof e === 'string') : [],
      deaths: typeof m.deaths === 'number' ? m.deaths : 0,
      runs: typeof m.runs === 'number' ? m.runs : 0,
      settings: { ...DEFAULT_SETTINGS, ...(isObj(m.settings) ? m.settings : {}), lang: isObj(m.settings) && isLang(m.settings.lang) ? m.settings.lang : browserLang() },
    };
  } catch {
    return fresh;
  }
}

export function saveMeta(m: Meta, store: Store | null = storage()): void {
  try {
    store?.setItem(KEY_META, JSON.stringify(m));
  } catch {
    /* penyimpanan penuh atau diblokir: abaikan */
  }
}
