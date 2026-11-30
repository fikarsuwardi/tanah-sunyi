/** Jembatan antara UI HTML dan scene Phaser: state terbaru, pilihan lokasi, dan efek visual. */
import type { GameState } from './types';

type SelectFn = (loc: string) => void;

class MapBridge {
  state: GameState | null = null;
  title = true;
  reduceMotion = false;
  private selectFns = new Set<SelectFn>();
  private changeFns = new Set<() => void>();
  private flashFns = new Set<(kind: string) => void>();

  update(s: GameState | null, title: boolean): void {
    this.state = s;
    this.title = title;
    for (const f of this.changeFns) f();
  }
  onChange(f: () => void): void {
    this.changeFns.add(f);
  }
  select(loc: string): void {
    for (const f of this.selectFns) f(loc);
  }
  onSelect(f: SelectFn): void {
    this.selectFns.add(f);
  }
  flash(kind: string): void {
    for (const f of this.flashFns) f(kind);
  }
  onFlash(f: (kind: string) => void): void {
    this.flashFns.add(f);
  }
}

export const bridge = new MapBridge();
