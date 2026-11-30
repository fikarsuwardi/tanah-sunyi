import { describe, expect, it } from 'vitest';
import { chooseFor, run, survivalStep } from './bot';
import type { GameState } from '../src/game/types';
import type { Command } from '../src/game/systems/actions';
import { getWarnings } from '../src/game/systems/warnings';

describe('keseimbangan', () => {
  it('pemain yang bertahan dengan masuk akal bisa mencapai hari ke-30', () => {
    const results = Array.from({ length: 16 }, (_, i) => run(1000 + i * 77, survivalStep, 30));
    const reached = results.filter((r) => r.maxDay >= 30).length;
    const causes = results.filter((r) => r.state.dead && r.maxDay < 30).map((r) => `${r.state.dead!.cause}@${r.maxDay}`);
    console.log('mencapai hari 30:', reached, '/', results.length, 'mati lebih awal:', causes.join(', '));
    expect(reached).toBeGreaterThanOrEqual(12);
  });

  it('pemain yang diam saja mati, dan selalu diperingatkan lebih dulu', () => {
    for (const seed of [3, 9, 27]) {
      let warned = false;
      const passive = (s: GameState): Command => {
        if (getWarnings(s).some((w) => w.level === 'bahaya')) warned = true;
        if (s.active) return chooseFor(s);
        return s.phase === 'malam' ? { type: 'sleep' } : { type: 'rest' };
      };
      const r = run(seed, passive, 30, 3000);
      expect(r.state.dead, `seed ${seed}`).toBeTruthy();
      expect(warned, `seed ${seed} mati tanpa peringatan`).toBe(true);
      expect(r.maxDay).toBeLessThan(12);
      console.log('pasif mati:', r.state.dead!.cause, 'hari', r.maxDay);
    }
  });
});
