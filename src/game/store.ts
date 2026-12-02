/**
 * State manager buatan sendiri: satu sumber kebenaran, perubahan lewat perintah, pendengar
 * dipanggil setelah setiap perubahan. Logika permainan tetap murni di systems/; store hanya
 * menyalin state, menjalankan perintah, menyimpan, dan mengabari UI.
 */
import type { GameState } from './types';
import { newGame } from './systems/state';
import { afterStep, perform, type CmdResult, type Command } from './systems/actions';
import { drainFx, type FxId } from './systems/fx';
import { atBase } from './systems/inventory';
import {
  KEY_AUTO,
  KEY_MANUAL,
  clearSaves,
  loadFrom,
  loadMeta,
  saveMeta,
  saveTo,
  serialize,
  validate,
  type Meta,
  type Settings,
  type ValidateResult,
} from './systems/save';
import { L } from '../i18n/lang';

export interface ChangeInfo {
  result?: CmdResult;
  fx: FxId[];
  dayChanged: boolean;
}

type Listener = (s: GameState | null, info: ChangeInfo) => void;

export class GameStore {
  state: GameState | null = null;
  meta: Meta = loadMeta();
  private listeners = new Set<Listener>();

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(info: Partial<ChangeInfo> = {}): void {
    const full: ChangeInfo = { fx: drainFx(), dayChanged: false, ...info };
    for (const l of this.listeners) l(this.state, full);
  }

  startNew(ngPlus = false): void {
    const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) % 2147483647;
    this.state = newGame(Math.abs(seed) || 7, { ngPlus });
    afterStep(this.state);
    this.meta.runs += 1;
    saveMeta(this.meta);
    saveTo(KEY_AUTO, this.state);
    this.emit({ dayChanged: true });
  }

  /** Muat dari autosave atau save manual. */
  load(slot: 'auto' | 'manual'): ValidateResult {
    const r = loadFrom(slot === 'auto' ? KEY_AUTO : KEY_MANUAL);
    if (r.ok) {
      this.state = r.state;
      if (slot === 'manual') saveTo(KEY_AUTO, this.state);
      this.emit({ dayChanged: true });
    }
    return r;
  }

  dispatch(cmd: Command): CmdResult {
    if (!this.state) return { ok: false, text: L('Belum ada permainan.', 'No game in progress.') };
    const s = structuredClone(this.state);
    const day = s.day;
    const wasOver = !!(s.dead || s.ending);
    const result = perform(s, cmd);
    this.state = s;
    const dayChanged = s.day !== day;
    if (!wasOver && (s.dead || s.ending)) this.recordFinish(s);
    if (dayChanged || s.dead || s.ending) saveTo(KEY_AUTO, s);
    this.emit({ result, dayChanged });
    return result;
  }

  private recordFinish(s: GameState): void {
    if (s.ending && !this.meta.endings.includes(s.ending.id)) this.meta.endings.push(s.ending.id);
    if (s.dead) this.meta.deaths += 1;
    saveMeta(this.meta);
  }

  canSaveManual(): boolean {
    return !!this.state && atBase(this.state) && !this.state.active && !this.state.dead && !this.state.ending;
  }

  saveManual(): { ok: boolean; text: string } {
    if (!this.state) return { ok: false, text: L('Belum ada permainan.', 'No game in progress.') };
    if (!this.canSaveManual()) return { ok: false, text: L('Simpan manual hanya bisa dilakukan di basis, saat tidak ada kejadian berlangsung.', 'Manual saves only work at your base, when no event is in progress.') };
    const ok = saveTo(KEY_MANUAL, this.state);
    return { ok, text: ok ? L('Permainan disimpan di basis.', 'Game saved at your base.') : L('Gagal menyimpan. Penyimpanan browser mungkin penuh atau diblokir.', 'Could not save. Browser storage may be full or blocked.') };
  }

  exportText(): string | null {
    return this.state ? serialize(this.state) : null;
  }

  importText(text: string): ValidateResult {
    const r = validate(text);
    if (r.ok) {
      this.state = r.state;
      saveTo(KEY_AUTO, this.state);
      this.emit({ dayChanged: true });
    }
    return r;
  }

  reset(): void {
    clearSaves();
    this.state = null;
    this.emit();
  }

  quitToTitle(): void {
    this.state = null;
    this.emit();
  }

  setSettings(patch: Partial<Settings>): void {
    this.meta.settings = { ...this.meta.settings, ...patch };
    saveMeta(this.meta);
    this.emit();
  }

  /** Untuk UI: beri tahu pendengar tanpa mengubah state (misalnya setelah pengaturan berubah). */
  refresh(): void {
    this.emit();
  }
}

export const store = new GameStore();
