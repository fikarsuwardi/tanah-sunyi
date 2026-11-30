import type { GameState } from '../src/game/types';
import { newGame } from '../src/game/systems/state';
import { perform, type Command } from '../src/game/systems/actions';
import { chooseFor } from './bot';

/** Permainan baru dengan event pembuka sudah diselesaikan. */
export function fresh(seed = 42): GameState {
  const s = newGame(seed);
  settle(s);
  return s;
}

/** Selesaikan semua event yang sedang menunggu dengan pilihan aman. */
export function settle(s: GameState, prefer: string[] = []): void {
  let guard = 0;
  while (s.active && guard++ < 40) perform(s, chooseFor(s, prefer));
}

export function act(s: GameState, cmd: Command, prefer: string[] = []): ReturnType<typeof perform> {
  const r = perform(s, cmd);
  settle(s, prefer);
  return r;
}
