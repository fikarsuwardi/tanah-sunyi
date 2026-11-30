/** Registri data permainan. Semua isi game datang dari JSON di src/data. */
import type {
  ActionDef,
  AnimalDef,
  CharacterDef,
  DeathDef,
  EndingDef,
  EventDef,
  ItemDef,
  LocationDef,
  QuestDef,
  RecipeDef,
  ScenarioDef,
  WeatherDef,
  WeatherId,
} from '../types';
import itemsJson from '../../data/items.json';
import recipesJson from '../../data/recipes.json';
import locationsJson from '../../data/locations.json';
import actionsJson from '../../data/actions.json';
import weatherJson from '../../data/weather.json';
import animalsJson from '../../data/animals.json';
import charactersJson from '../../data/characters.json';
import eventsJson from '../../data/events.json';
import dialoguesJson from '../../data/dialogues.json';
import questsJson from '../../data/quests.json';
import endingsJson from '../../data/endings.json';
import scenarioJson from '../../data/scenario_pulau_seruni.json';
import knowledgeJson from '../../data/knowledge.json';

function byId<T extends { id: string }>(list: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const x of list) out[x.id] = x;
  return out;
}

export const ITEM_LIST = itemsJson as unknown as ItemDef[];
export const ITEMS = byId(ITEM_LIST);
export const RECIPE_LIST = recipesJson as unknown as RecipeDef[];
export const RECIPES = byId(RECIPE_LIST);
export const LOCATION_LIST = locationsJson as unknown as LocationDef[];
export const LOCATIONS = byId(LOCATION_LIST);
export const ACTION_LIST = actionsJson as unknown as ActionDef[];
export const ACTIONS = byId(ACTION_LIST);
export const WEATHER_LIST = weatherJson as unknown as WeatherDef[];
export const WEATHER = byId(WEATHER_LIST) as Record<WeatherId, WeatherDef>;
export const ANIMAL_LIST = animalsJson as unknown as AnimalDef[];
export const ANIMALS = byId(ANIMAL_LIST);
export const CHARACTER_LIST = charactersJson as unknown as CharacterDef[];
export const CHARACTERS = byId(CHARACTER_LIST);
export const EVENT_LIST = eventsJson as unknown as EventDef[];
export const DIALOGUE_LIST = dialoguesJson as unknown as EventDef[];
export const EVENTS = byId([...EVENT_LIST, ...DIALOGUE_LIST]);
export const QUEST_LIST = questsJson as unknown as QuestDef[];
export const QUESTS = byId(QUEST_LIST);
const endingsData = endingsJson as unknown as { endings: EndingDef[]; epilog: Record<string, string>; deaths: DeathDef[] };
export const ENDING_LIST = endingsData.endings;
export const ENDINGS = byId(ENDING_LIST);
export const EPILOG = endingsData.epilog;
export const DEATHS: Record<string, DeathDef> = {};
for (const d of endingsData.deaths) DEATHS[d.cause] = d;
export const SCENARIO = scenarioJson as unknown as ScenarioDef;
export const KNOWLEDGE = knowledgeJson as Record<string, string>;

export function itemName(id: string): string {
  if (id === '_makanan') return 'makanan';
  if (id === '_air') return 'air minum';
  return ITEMS[id]?.name ?? id;
}

export function charName(id: string): string {
  return CHARACTERS[id]?.name ?? id;
}
