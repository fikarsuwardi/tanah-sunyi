/** State awal permainan baru dari skenario Pulau Seruni. */
import type { GameState, RelCharId } from '../types';
import { REL_IDS } from '../types';
import { ITEMS, LOCATION_LIST, SCENARIO } from './data';
import { rollForecast } from './weather';

export const SAVE_VERSION = 1;

export function newGame(seed = Date.now() % 2147483647, opts: { ngPlus?: boolean } = {}): GameState {
  const relations = {} as GameState['relations'];
  for (const id of REL_IDS) relations[id as RelCharId] = { trust: 0, doubt: 0, bond: 0 };
  const pools: GameState['pools'] = {};
  for (const loc of LOCATION_LIST) {
    pools[loc.id] = {};
    for (const r of loc.resources) pools[loc.id][r.item] = r.start;
  }
  const durability: Record<string, number> = {};
  for (const id of Object.keys(SCENARIO.startInventory)) if (ITEMS[id]?.durability) durability[id] = ITEMS[id].durability!;
  const s: GameState = {
    version: SAVE_VERSION,
    seed,
    rng: seed | 0,
    ngPlus: !!opts.ngPlus,
    day: SCENARIO.startDay,
    phase: 'pagi',
    actionsLeft: 3,
    actionsMax: 3,
    slept: false,
    weather: SCENARIO.startWeather,
    forecast: SCENARIO.startWeather,
    location: SCENARIO.startLocation,
    baseCamp: SCENARIO.startLocation,
    stats: { ...SCENARIO.startStats },
    conditions: {},
    clothing: 70,
    inventory: { ...SCENARIO.startInventory },
    storage: {},
    durability,
    structures: {},
    fire: 0,
    discovered: [SCENARIO.startLocation],
    unlocked: [SCENARIO.startLocation],
    explored: {},
    pools,
    traps: [],
    boat: 0,
    relations,
    allies: {
      sari: { met: false, alive: true, companion: false, health: 60 },
      pakmat: { met: false, alive: true, companion: false, health: 70 },
      rendra: { met: false, alive: true, companion: false, health: 55 },
    },
    ration: 'penuh',
    jejak: { manusiawi: 0, pragmatis: 0, pemberontak: 0 },
    quests: { q_air_atap: { status: 'active', step: 0 }, q_jejak: { status: 'active', step: 0 } },
    flags: {},
    knowledge: [],
    eventsSeen: {},
    scheduled: [],
    queue: [],
    active: null,
    randomThisPhase: 0,
    storageUsedPhase: false,
    usedToday: [],
    candra: 'tidur',
    truth: 0,
    candraAlert: 0,
    sinyalStage: 0,
    sinyalOn: true,
    rescueDay: 0,
    log: [],
    decisions: [],
    warnedCritical: false,
    damageThisPhase: {},
    dead: null,
    ending: null,
  };
  if (opts.ngPlus) {
    s.discovered = LOCATION_LIST.map((l) => l.id);
    s.stats.moral = Math.min(100, s.stats.moral + 8);
    s.flags.ngplus = 1;
  }
  rollForecast(s);
  return s;
}
