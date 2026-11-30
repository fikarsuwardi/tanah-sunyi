import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/game/types';
import { STAT_IDS } from '../src/game/types';
import { newGame } from '../src/game/systems/state';
import { afterStep, perform, type Command } from '../src/game/systems/actions';
import { eventDef, presentAllies, topicsFor } from '../src/game/systems/events';
import { RECIPE_LIST, ITEMS } from '../src/game/systems/data';
import { travelOptions, gatherOptions } from '../src/game/systems/exploration';
import { getWarnings } from '../src/game/systems/warnings';
import { validate, serialize } from '../src/game/systems/save';

function lcg(seed: number): () => number {
  let x = seed;
  return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
}

function randomCommand(s: GameState, r: () => number): Command {
  const pickOne = <T>(a: T[]): T => a[Math.floor(r() * a.length)];
  if (s.active) {
    if (s.active.result) return { type: 'dismiss' };
    const def = eventDef(s.active.id)!;
    return { type: 'choose', choice: pickOne(def.choices).id };
  }
  const roll = r();
  if (roll < 0.12) return { type: 'travel', to: pickOne(travelOptions(s)).to };
  if (roll < 0.22) {
    const g = gatherOptions(s);
    return g.length ? { type: 'gather', item: pickOne(g).item } : { type: 'explore' };
  }
  if (roll < 0.3) return { type: 'explore' };
  if (roll < 0.42) return { type: 'craft', recipe: pickOne(RECIPE_LIST).id };
  if (roll < 0.55) {
    const items = Object.keys(s.inventory);
    return items.length ? { type: 'use', item: pickOne(items) } : { type: 'rest' };
  }
  if (roll < 0.6) {
    const who = presentAllies(s);
    const topics = who.length ? topicsFor(s, pickOne(who)) : [];
    return topics.length ? { type: 'talk', topic: pickOne(topics).id } : { type: 'radio' };
  }
  const simple: Command[] = [{ type: 'rest' }, { type: 'sleep' }, { type: 'fire' }, { type: 'fish' }, { type: 'hunt' }, { type: 'trap' }, { type: 'bathe' }, { type: 'radio' }, { type: 'escape' }];
  if (roll < 0.66 && Object.keys(s.inventory).length) {
    const id = pickOne(Object.keys(s.inventory));
    return pickOne<Command>([{ type: 'store', item: id, n: 1 }, { type: 'retrieve', item: id, n: 1 }, { type: 'drop', item: id, n: 1 }]);
  }
  return pickOne(simple);
}

function checkInvariants(s: GameState): void {
  for (const k of STAT_IDS) {
    expect(s.stats[k]).toBeGreaterThanOrEqual(0);
    expect(s.stats[k]).toBeLessThanOrEqual(100);
  }
  for (const [id, n] of Object.entries(s.inventory)) {
    expect(ITEMS[id], id).toBeTruthy();
    expect(n).toBeGreaterThanOrEqual(0);
  }
  for (const [, n] of Object.entries(s.storage)) expect(n).toBeGreaterThanOrEqual(0);
  if (s.active) expect(eventDef(s.active.id), s.active.id).toBeTruthy();
  expect(s.actionsLeft).toBeGreaterThanOrEqual(0);
  expect(s.day).toBeLessThanOrEqual(31);
}

describe('fuzz', () => {
  it('ribuan perintah acak tidak membuat mesin crash atau melanggar invarian', () => {
    let finished = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = newGame(seed * 7919);
      afterStep(s);
      const r = lcg(seed);
      for (let i = 0; i < 1500 && !s.dead && !s.ending; i++) {
        const cmd = randomCommand(s, r);
        perform(s, cmd);
        checkInvariants(s);
        getWarnings(s);
        if (i % 300 === 0) expect(validate(serialize(s)).ok).toBe(true);
      }
      if (s.dead || s.ending) finished++;
    }
    expect(finished).toBeGreaterThan(0);
  });
});
