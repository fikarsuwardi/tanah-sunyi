/**
 * Semua tipe data TANAH SUNYI. Data (JSON) dan state permainan memakai tipe di sini, sehingga
 * sistem, UI, dan test berbicara dengan bahasa yang sama.
 */

export type StatId = 'energi' | 'kenyang' | 'hidrasi' | 'suhu' | 'kesehatan' | 'moral' | 'kebersihan';
export const STAT_IDS: StatId[] = ['energi', 'kenyang', 'hidrasi', 'suhu', 'kesehatan', 'moral', 'kebersihan'];

export type PhaseId = 'pagi' | 'siang' | 'sore' | 'malam';
export const PHASES: PhaseId[] = ['pagi', 'siang', 'sore', 'malam'];

export type WeatherId = 'cerah' | 'berawan' | 'hujan_ringan' | 'hujan_deras' | 'badai' | 'kabut_anomali' | 'gelombang_ekstrem';

export type CharId = 'arun' | 'sari' | 'pakmat' | 'rendra' | 'sinyal' | 'nadia';
/** Karakter yang punya relasi Trust/Doubt/Bond dan bisa menjadi sekutu. */
export type AllyId = 'sari' | 'pakmat' | 'rendra';
export const ALLY_IDS: AllyId[] = ['sari', 'pakmat', 'rendra'];
export type RelCharId = AllyId | 'sinyal';
export const REL_IDS: RelCharId[] = ['sari', 'pakmat', 'rendra', 'sinyal'];

export type JejakId = 'manusiawi' | 'pragmatis' | 'pemberontak';
export type ConditionId = 'luka' | 'infeksi' | 'keracunan';

export type DeathCause =
  | 'dehidrasi'
  | 'kelaparan'
  | 'hipotermia'
  | 'heatstroke'
  | 'infeksi'
  | 'keracunan'
  | 'predator'
  | 'luka'
  | 'gas'
  | 'badai'
  | 'anomali'
  | 'tenggelam'
  | 'letusan';

export type ItemCategory =
  | 'makanan'
  | 'air'
  | 'bahan_alam'
  | 'material'
  | 'alat'
  | 'obat'
  | 'dokumen'
  | 'quest'
  | 'langka'
  | 'bangunan';

export type CandraStatus = 'tidur' | 'aktif' | 'mati';
export type QuestStatus = 'inactive' | 'active' | 'done' | 'failed';
export type RiskLabel = 'Aman' | 'Berisiko' | 'Berbahaya';
export type RationMode = 'penuh' | 'hemat' | 'tidak';

/* ------------------------------------------------------------------ data */

export interface ItemUse {
  verb: 'makan' | 'minum' | 'obati' | 'baca' | 'kenang' | 'buka';
  stats?: Partial<Record<StatId, number>>;
  /** Kemungkinan keracunan (0 sampai 1). Hilang bila punya pengetahuan `safeWith`. */
  poison?: number;
  safeWith?: string;
  cures?: ConditionId[];
  /** Untuk obat herbal: peluang menyembuhkan infeksi. */
  cureChance?: number;
  /** Efek tambahan (dokumen, kenangan). */
  effects?: Effects;
  /** Kenangan dan dokumen hanya sekali per hari. */
  oncePerDay?: boolean;
}

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  desc: string;
  weight: number;
  use?: ItemUse;
  /** Bagian tumpukan yang membusuk setiap pergantian hari (0 sampai 1). */
  spoil?: number;
  /** Alat: daya tahan awal. */
  durability?: number;
  /** Alat atau bahan yang tidak bisa dibuang (quest). */
  keep?: boolean;
}

export interface RecipeDef {
  id: string;
  name: string;
  desc: string;
  kind: 'alat' | 'bangunan' | 'masak' | 'perbaikan' | 'bahan';
  inputs: Record<string, number>;
  tools?: string[];
  /** Di mana resep bisa dibuat. */
  station: 'mana_saja' | 'api' | 'basis' | string;
  knowledge?: string;
  knowledgeHint?: string;
  requires?: Conditions;
  requiresHint?: string;
  output: {
    item?: string;
    qty?: number;
    structure?: string;
    repair?: 'pakaian' | 'perahu' | 'shelter' | 'alat' | 'menara';
    amount?: number;
  };
  actions: number;
  energy: number;
  /** Berapa unit sekali masak. */
  batch?: number;
  /** Batch lebih besar bila punya alat tertentu. */
  batchWith?: Record<string, number>;
  /** Menghasilkan efek tambahan saat selesai. */
  effects?: Effects;
}

export interface ResourceDef {
  item: string;
  start: number;
  max: number;
  /** Tambahan per hari. 0 berarti terbatas. */
  regen: number;
  /** Tambahan per fase saat cuaca tertentu (air hujan, kayu apung setelah badai). */
  weather?: Partial<Record<WeatherId, number>>;
}

export interface ConnectionDef {
  to: string;
  cost: number;
  danger: number;
  requires?: Conditions;
  lockedText?: string;
}

export interface LocationDef {
  id: string;
  name: string;
  short: string;
  desc: string;
  descNight: string;
  x: number;
  y: number;
  terrain: 'pantai' | 'teluk' | 'hutan' | 'gua' | 'rawa' | 'tebing' | 'fasilitas' | 'kawah' | 'desa' | 'selat';
  tags: string[];
  temp: number;
  connections: ConnectionDef[];
  resources: ResourceDef[];
  /** Hewan yang bisa muncul dan peluang dasarnya per aksi. */
  hazards: { animal: string; chance: number }[];
  unlock?: Conditions;
  lockedText?: string;
  /** Teks per tingkat eksplorasi. */
  explore: { text: string; effects?: Effects }[];
  risk: string;
}

export interface ActionDef {
  id: string;
  name: string;
  desc: string;
  cost: number;
  energy: number;
  group: 'utama' | 'darurat';
  icon: string;
}

export interface WeatherDef {
  id: WeatherId;
  name: string;
  desc: string;
  color: string;
  icon: string;
  /** Suhu lingkungan per fase (skala tubuh 0 sampai 100, 50 nyaman). */
  temp: Record<PhaseId, number>;
  hydration: number;
  travelDanger: number;
  fire: number;
  rain: number;
  fish: number;
  hunt: number;
  animals: number;
  mystery: number;
  next: Partial<Record<WeatherId, number>>;
}

export interface AnimalTactic {
  id: string;
  text: string;
  hint: string;
  base: number;
  requires?: Conditions;
  requireHint?: string;
  bonus?: { items?: Record<string, number>; companions?: Record<string, number>; knowledge?: Record<string, number> };
  cost?: Record<string, number>;
  success: Outcome;
  fail: Outcome;
}

export interface AnimalDef {
  id: string;
  name: string;
  desc: string;
  phases: PhaseId[];
  intro: string[];
  tactics: AnimalTactic[];
}

export interface CharacterDef {
  id: CharId;
  name: string;
  role: string;
  desc: string;
  color: string;
  skills: string[];
  allyBenefit?: string;
  values?: string;
  daily?: { items: Record<string, number>; text: string };
}

export interface DialogueLine {
  speaker: CharId | 'narasi';
  text: string;
}

export interface Conditions {
  day?: [number, number];
  act?: number[];
  phases?: PhaseId[];
  weather?: WeatherId[];
  notWeather?: WeatherId[];
  locations?: string[];
  atBase?: boolean;
  flags?: string[];
  notFlags?: string[];
  flagAtLeast?: Record<string, number>;
  items?: Record<string, number>;
  noItems?: string[];
  stats?: Partial<Record<StatId, [number, number]>>;
  relation?: Partial<Record<RelCharId, { trust?: [number, number]; doubt?: [number, number]; bond?: [number, number] }>>;
  companions?: AllyId[];
  notCompanions?: AllyId[];
  alive?: AllyId[];
  dead?: AllyId[];
  met?: CharId[];
  notMet?: CharId[];
  quests?: Record<string, QuestStatus[]>;
  questStep?: Record<string, [number, number]>;
  jejak?: Partial<Record<JejakId, number>>;
  structures?: string[];
  noStructures?: string[];
  knowledge?: string[];
  noKnowledge?: string[];
  candra?: CandraStatus[];
  sinyalStage?: [number, number];
  sinyalOn?: boolean;
  truth?: [number, number];
  boat?: [number, number];
  fireLit?: boolean;
  discovered?: string[];
  unlocked?: string[];
  any?: Conditions[];
}

export interface Effects {
  stats?: Partial<Record<StatId, number>>;
  damage?: { amount: number; cause: DeathCause };
  items?: Record<string, number>;
  storage?: Record<string, number>;
  flags?: string[];
  clearFlags?: string[];
  incFlags?: Record<string, number>;
  relation?: Partial<Record<RelCharId, { trust?: number; doubt?: number; bond?: number }>>;
  jejak?: Partial<Record<JejakId, number>>;
  addCondition?: ConditionId[];
  removeCondition?: ConditionId[];
  quest?: Record<string, QuestStatus | number>;
  knowledge?: string[];
  discover?: string[];
  unlock?: string[];
  structure?: Record<string, number>;
  removeStructure?: string[];
  pool?: { loc: string; item: string; amount: number }[];
  meet?: AllyId[];
  join?: AllyId[];
  leave?: AllyId[];
  allyHealth?: Partial<Record<AllyId, number>>;
  kill?: AllyId[];
  candra?: CandraStatus;
  truth?: number;
  candraAlert?: number;
  sinyalStage?: number;
  sinyalOn?: boolean;
  schedule?: { event: string; days: number; phase?: PhaseId }[];
  boat?: number;
  clothing?: number;
  fire?: number;
  extraActions?: number;
  moveTo?: string;
  baseCamp?: string;
  connection?: { from: string; to: string; cost: number }[];
  rescue?: number;
  ending?: string;
  log?: string;
  decision?: string;
  /** Tampilkan event lain segera setelah ini. */
  next?: string;
  /** Meninggalkan pulau (atau memilih tinggal). */
  depart?: 'semua' | 'sendiri' | 'tinggal';
  /** Bagian simpanan basis yang hilang (0 sampai 1). Rak penyimpanan melindungi. */
  loseStorage?: number;
  ration?: RationMode;
}

export interface Check {
  base: number;
  items?: Record<string, number>;
  knowledge?: Record<string, number>;
  companions?: Record<string, number>;
  flags?: Record<string, number>;
  structures?: Record<string, number>;
  /** Bonus atau penalti dari status, contoh energi rendah. */
  lowEnergy?: number;
  lowMoral?: number;
}

export interface Outcome {
  text: string;
  effects?: Effects;
}

export interface ChoiceDef {
  id: string;
  text: string;
  hint?: string;
  requires?: Conditions;
  requireHint?: string;
  cost?: Record<string, number>;
  check?: Check;
  risk?: RiskLabel;
  success: Outcome;
  fail?: Outcome;
  decision?: string;
}

export type EventType =
  | 'lingkungan'
  | 'resource'
  | 'predator'
  | 'naratif'
  | 'relasi'
  | 'moral'
  | 'krisis'
  | 'misteri'
  | 'dialog'
  | 'akhir';

export type EventTrigger = 'story' | 'action' | 'travel' | 'phase' | 'night' | 'sleep' | 'scheduled' | 'talk' | 'radio' | 'kenang';

export interface EventDef {
  id: string;
  type: EventType;
  title: string;
  text?: string;
  lines?: DialogueLine[];
  trigger: EventTrigger;
  conditions?: Conditions;
  weight?: number;
  cooldown?: number;
  once?: boolean;
  emergency?: boolean;
  priority?: number;
  vignette?: string;
  choices: ChoiceDef[];
  /** Efek yang berlaku apa pun pilihannya. */
  effects?: Effects;
  /** Untuk topik dialog. */
  char?: CharId;
  topic?: string;
  /** Teks acak untuk topik yang bisa diulang. */
  pool?: string[];
}

export interface QuestStep {
  text: string;
  hint: string;
  complete?: Conditions;
  effects?: Effects;
}

export interface QuestDef {
  id: string;
  title: string;
  type: 'utama' | 'pribadi';
  char?: CharId;
  desc: string;
  steps: QuestStep[];
}

export interface EndingDef {
  id: string;
  title: string;
  tone: string;
  text: string[];
  variants?: Record<string, string>;
  howTo: string;
}

export interface DeathDef {
  cause: DeathCause;
  title: string;
  text: string;
  tip: string;
}

export interface ActDef {
  act: number;
  title: string;
  days: [number, number];
  intro: string;
}

export interface ScenarioDef {
  id: string;
  title: string;
  tagline: string;
  premise: string[];
  startLocation: string;
  startDay: number;
  startWeather: WeatherId;
  startStats: Record<StatId, number>;
  startInventory: Record<string, number>;
  deadlineDay: number;
  carryLimit: number;
  storageLimit: number;
  storageLimitRack: number;
  acts: ActDef[];
  forcedWeather: { day: number; phase: PhaseId; weather: WeatherId }[];
  anomalyWarnFrom: number;
  truthNeeded: number;
  help: string[];
}

/* ----------------------------------------------------------------- state */

export interface LogEntry {
  day: number;
  phase: PhaseId;
  text: string;
  tone: 'info' | 'baik' | 'buruk' | 'cerita' | 'peringatan';
}

export interface Relation {
  trust: number;
  doubt: number;
  bond: number;
}

export interface AllyState {
  met: boolean;
  alive: boolean;
  companion: boolean;
  health: number;
}

export interface StructureState {
  durability: number;
}

export interface ActiveEvent {
  id: string;
  kind: 'event' | 'encounter' | 'dialog';
  /** Untuk encounter: hewan. */
  animal?: string;
  /** Teks pembuka yang sudah dipilih (save lama). */
  intro?: string;
  /** Nomor teks pembuka yang dipilih (encounter, topik berulang), agar ikut berganti bahasa. */
  introIdx?: number;
  emergency: boolean;
  result?: { text: string; summary: string[]; risk?: RiskLabel };
}

export interface DeathInfo {
  cause: DeathCause;
  day: number;
  phase: PhaseId;
  decisions: string[];
}

export interface EndingResult {
  id: string;
  variant?: string;
  day: number;
  allies: AllyId[];
  notes: string[];
  /** Kunci epilog, agar teksnya ikut berganti bahasa. */
  noteKeys?: string[];
}

export interface Warning {
  id: string;
  level: 'waspada' | 'bahaya';
  text: string;
}

export interface GameState {
  version: number;
  seed: number;
  rng: number;
  ngPlus: boolean;
  day: number;
  phase: PhaseId;
  actionsLeft: number;
  actionsMax: number;
  slept: boolean;
  weather: WeatherId;
  forecast: WeatherId;
  location: string;
  baseCamp: string;
  stats: Record<StatId, number>;
  conditions: Partial<Record<ConditionId, number>>;
  clothing: number;
  inventory: Record<string, number>;
  storage: Record<string, number>;
  durability: Record<string, number>;
  structures: Record<string, StructureState>;
  fire: number;
  discovered: string[];
  unlocked: string[];
  explored: Record<string, number>;
  pools: Record<string, Record<string, number>>;
  traps: { loc: string; day: number; phase: number }[];
  boat: number;
  relations: Record<RelCharId, Relation>;
  allies: Record<AllyId, AllyState>;
  ration: RationMode;
  jejak: Record<JejakId, number>;
  quests: Record<string, { status: QuestStatus; step: number }>;
  flags: Record<string, number>;
  knowledge: string[];
  eventsSeen: Record<string, number>;
  scheduled: { day: number; phase: PhaseId; event: string }[];
  queue: string[];
  active: ActiveEvent | null;
  randomThisPhase: number;
  storageUsedPhase: boolean;
  usedToday: string[];
  candra: CandraStatus;
  truth: number;
  candraAlert: number;
  sinyalStage: number;
  sinyalOn: boolean;
  rescueDay: number;
  log: LogEntry[];
  decisions: { day: number; text: string }[];
  warnedCritical: boolean;
  damageThisPhase: Partial<Record<DeathCause, number>>;
  dead: DeathInfo | null;
  ending: EndingResult | null;
}
