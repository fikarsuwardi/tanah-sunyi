/**
 * Mesin event berbasis data: syarat, efek, pilihan, peluang, antrean, event acak, event cerita,
 * encounter predator, dan topik dialog. Semua isi datang dari events.json, dialogues.json, dan
 * animals.json.
 */
import type {
  ActiveEvent,
  AllyId,
  ChoiceDef,
  Check,
  Conditions,
  Effects,
  EventDef,
  EventTrigger,
  GameState,
  JejakId,
  QuestStatus,
  RelCharId,
  RiskLabel,
  StatId,
} from '../types';
import { ALLY_IDS, PHASES } from '../types';
import { ANIMALS, EVENTS, EVENT_LIST, DIALOGUE_LIST, ITEMS, KNOWLEDGE, LOCATIONS, QUESTS, WEATHER, charName, itemName } from './data';
import { addItem, atBase, canPay, have, loseStorage, pay, takeFromStorage, takeItem, wearTool } from './inventory';
import { chance, rand, weighted } from './rng';
import { addCondition, changeStat, conditionName, damage, removeCondition, weaknessPenalty } from './survival';
import { addJejak, changeAllyHealth, changeRelation, isCompanionHere, joinAlly, killAlly, present } from './relationship';
import { addLog, actOf, clamp, recordDecision, setFlag } from './util';
import { pushFx } from './fx';
import { evaluateEnding, handleDepart } from './ending';
import { setQuest } from './quest';
import { L } from '../../i18n/lang';

/* ------------------------------------------------------------- syarat */

function inRange(v: number, r: [number, number] | undefined): boolean {
  return !r || (v >= r[0] && v <= r[1]);
}

export function checkConditions(s: GameState, c?: Conditions): boolean {
  if (!c) return true;
  if (c.day && !inRange(s.day, c.day)) return false;
  if (c.act && !c.act.includes(actOf(s.day))) return false;
  if (c.phases && !c.phases.includes(s.phase)) return false;
  if (c.weather && !c.weather.includes(s.weather)) return false;
  if (c.notWeather && c.notWeather.includes(s.weather)) return false;
  if (c.locations && !c.locations.includes(s.location)) return false;
  if (c.atBase !== undefined && atBase(s) !== c.atBase) return false;
  if (c.flags && !c.flags.every((f) => !!s.flags[f])) return false;
  if (c.notFlags && c.notFlags.some((f) => !!s.flags[f])) return false;
  if (c.flagAtLeast && !Object.entries(c.flagAtLeast).every(([f, n]) => (s.flags[f] ?? 0) >= n)) return false;
  if (c.items && !Object.entries(c.items).every(([id, n]) => have(s, id) >= n)) return false;
  if (c.noItems && c.noItems.some((id) => have(s, id) > 0)) return false;
  if (c.stats && !Object.entries(c.stats).every(([k, r]) => inRange(s.stats[k as StatId], r))) return false;
  if (c.relation) {
    for (const [who, rr] of Object.entries(c.relation)) {
      const rel = s.relations[who as RelCharId];
      if (!rel || !rr) return false;
      if (!inRange(rel.trust, rr.trust) || !inRange(rel.doubt, rr.doubt) || !inRange(rel.bond, rr.bond)) return false;
    }
  }
  if (c.companions && !c.companions.every((id) => isCompanionHere(s, id))) return false;
  if (c.notCompanions && c.notCompanions.some((id) => s.allies[id].companion && s.allies[id].alive)) return false;
  if (c.alive && !c.alive.every((id) => s.allies[id].alive)) return false;
  if (c.dead && !c.dead.every((id) => !s.allies[id].alive)) return false;
  if (c.met && !c.met.every((id) => (id in s.allies ? s.allies[id as AllyId].met : true))) return false;
  if (c.notMet && c.notMet.some((id) => (id in s.allies ? s.allies[id as AllyId].met : false))) return false;
  if (c.quests && !Object.entries(c.quests).every(([q, st]) => st.includes(s.quests[q]?.status ?? 'inactive'))) return false;
  if (c.questStep && !Object.entries(c.questStep).every(([q, r]) => inRange(s.quests[q]?.step ?? 0, r))) return false;
  if (c.jejak && !Object.entries(c.jejak).every(([k, n]) => s.jejak[k as JejakId] >= (n ?? 0))) return false;
  if (c.structures && !c.structures.every((id) => (s.structures[id]?.durability ?? 0) > 0)) return false;
  if (c.noStructures && c.noStructures.some((id) => (s.structures[id]?.durability ?? 0) > 0)) return false;
  if (c.knowledge && !c.knowledge.every((k) => s.knowledge.includes(k))) return false;
  if (c.noKnowledge && c.noKnowledge.some((k) => s.knowledge.includes(k))) return false;
  if (c.candra && !c.candra.includes(s.candra)) return false;
  if (c.sinyalStage && !inRange(s.sinyalStage, c.sinyalStage)) return false;
  if (c.sinyalOn !== undefined && s.sinyalOn !== c.sinyalOn) return false;
  if (c.truth && !inRange(s.truth, c.truth)) return false;
  if (c.boat && !inRange(s.boat, c.boat)) return false;
  if (c.fireLit !== undefined && (atBase(s) && s.fire > 0) !== c.fireLit) return false;
  if (c.discovered && !c.discovered.every((l) => s.discovered.includes(l))) return false;
  if (c.unlocked && !c.unlocked.every((l) => s.unlocked.includes(l))) return false;
  if (c.any && !c.any.some((sub) => checkConditions(s, sub))) return false;
  return true;
}

/* -------------------------------------------------------------- efek */

export function statName(k: StatId): string {
  const m: Record<StatId, [string, string]> = {
    energi: ['Energi', 'Energy'],
    kenyang: ['Kenyang', 'Fullness'],
    hidrasi: ['Hidrasi', 'Hydration'],
    suhu: ['Suhu tubuh', 'Body temperature'],
    kesehatan: ['Kesehatan', 'Health'],
    moral: ['Moral', 'Morale'],
    kebersihan: ['Kebersihan', 'Hygiene'],
  };
  return L(m[k][0], m[k][1]);
}
function relName(k: 'trust' | 'doubt' | 'bond'): string {
  return k === 'trust' ? L('kepercayaan', 'trust') : k === 'doubt' ? L('keraguan', 'doubt') : L('kedekatan', 'bond');
}
export function jejakName(k: JejakId): string {
  return k === 'manusiawi' ? L('Manusiawi', 'Humane') : k === 'pragmatis' ? L('Pragmatis', 'Pragmatic') : L('Pemberontak', 'Rebel');
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

/** Terapkan efek dan kembalikan ringkasan yang bisa dibaca pemain. */
export function applyEffects(s: GameState, e: Effects | undefined): string[] {
  const out: string[] = [];
  if (!e || s.dead) return out;
  if (e.stats) {
    for (const [k, v] of Object.entries(e.stats)) {
      if (!v) continue;
      changeStat(s, k as StatId, v);
      out.push(`${statName(k as StatId)} ${signed(v)}`);
    }
  }
  if (e.damage) {
    damage(s, e.damage.amount, e.damage.cause);
    out.push(`${statName('kesehatan')} -${e.damage.amount}`);
  }
  if (e.items) {
    for (const [id, n] of Object.entries(e.items)) {
      if (n > 0) {
        addItem(s, id, n);
        out.push(`+${n} ${itemName(id)}`);
      } else if (n < 0) {
        const got = takeItem(s, id, -n);
        if (got > 0) out.push(`-${got} ${itemName(id)}`);
      }
    }
  }
  if (e.storage) {
    for (const [id, n] of Object.entries(e.storage)) {
      if (n > 0) {
        s.storage[id] = (s.storage[id] ?? 0) + n;
        out.push(L(`+${n} ${itemName(id)} di basis`, `+${n} ${itemName(id)} at base`));
      } else if (n < 0) {
        const got = takeFromStorage(s, id, -n);
        if (got > 0) out.push(L(`-${got} ${itemName(id)} dari simpanan`, `-${got} ${itemName(id)} from storage`));
      }
    }
  }
  if (e.loseStorage) {
    const lost = loseStorage(s, e.loseStorage);
    if (lost > 0) out.push(L(`${lost} barang di simpanan hilang`, `${lost} stored items lost`));
  }
  for (const f of e.flags ?? []) setFlag(s, f);
  for (const f of e.clearFlags ?? []) delete s.flags[f];
  if (e.incFlags) for (const [f, n] of Object.entries(e.incFlags)) s.flags[f] = (s.flags[f] ?? 0) + n;
  if (e.relation) {
    for (const [who, rr] of Object.entries(e.relation)) {
      if (!rr) continue;
      const id = who as RelCharId;
      if (id !== 'sinyal' && !s.allies[id as AllyId].alive) continue;
      for (const key of ['trust', 'doubt', 'bond'] as const) {
        const v = rr[key];
        if (!v) continue;
        const d = changeRelation(s, id, key, v);
        if (d !== 0) out.push(`${charName(id)}: ${relName(key)} ${d > 0 ? L('naik', 'up') : L('turun', 'down')}`);
      }
    }
  }
  if (e.jejak) {
    for (const [k, v] of Object.entries(e.jejak)) {
      if (!v) continue;
      addJejak(s, k as JejakId, v);
      out.push(L(`Jejak ${jejakName(k as JejakId)} ${signed(v)}`, `Mark: ${jejakName(k as JejakId)} ${signed(v)}`));
    }
  }
  for (const c of e.addCondition ?? []) {
    addCondition(s, c);
    out.push(L(`Kondisi: ${conditionName(c)}`, `Condition: ${conditionName(c)}`));
  }
  for (const c of e.removeCondition ?? []) removeCondition(s, c);
  if (e.knowledge) {
    for (const k of e.knowledge) {
      if (s.knowledge.includes(k)) continue;
      s.knowledge.push(k);
      out.push(L(`Pengetahuan baru: ${KNOWLEDGE[k] ?? k}`, `New knowledge: ${KNOWLEDGE[k] ?? k}`));
    }
  }
  for (const l of e.discover ?? []) {
    if (!s.discovered.includes(l)) {
      s.discovered.push(l);
      out.push(L(`Lokasi baru di peta: ${LOCATIONS[l]?.name ?? l}`, `New place on the map: ${LOCATIONS[l]?.name ?? l}`));
    }
  }
  for (const l of e.unlock ?? []) if (!s.unlocked.includes(l)) s.unlocked.push(l);
  if (e.structure) {
    for (const [id, d] of Object.entries(e.structure)) {
      const cur = s.structures[id];
      if (!cur) {
        if (d > 0) s.structures[id] = { durability: clamp(d) };
        continue;
      }
      cur.durability = clamp(cur.durability + d);
      if (d < 0) out.push(L(`${itemName(id)} rusak (${Math.round(cur.durability)}%)`, `${itemName(id)} damaged (${Math.round(cur.durability)}%)`));
      if (cur.durability <= 0) {
        delete s.structures[id];
        addLog(s, L(`${itemName(id)} hancur.`, `The ${itemName(id).toLowerCase()} is destroyed.`), 'buruk');
      }
    }
  }
  for (const id of e.removeStructure ?? []) delete s.structures[id];
  for (const p of e.pool ?? []) {
    const pool = (s.pools[p.loc] ??= {});
    pool[p.item] = Math.max(0, (pool[p.item] ?? 0) + p.amount);
  }
  for (const id of e.meet ?? []) s.allies[id].met = true;
  for (const id of e.join ?? []) joinAlly(s, id);
  for (const id of e.leave ?? []) {
    if (s.allies[id].companion) {
      s.allies[id].companion = false;
      addLog(s, L(`${charName(id)} meninggalkan basis.`, `${charName(id)} leaves the base.`), 'buruk');
    }
  }
  if (e.allyHealth) {
    for (const [id, v] of Object.entries(e.allyHealth)) {
      const a = s.allies[id as AllyId];
      if (!a.alive || !v) continue;
      // Saat pertama bertemu, nilai ini adalah kesehatan awal.
      if (e.meet?.includes(id as AllyId)) a.health = clamp(v);
      else changeAllyHealth(s, id as AllyId, v);
    }
  }
  for (const id of e.kill ?? []) killAlly(s, id);
  if (e.candra && e.candra !== s.candra) {
    s.candra = e.candra;
    if (e.candra === 'mati') {
      s.sinyalOn = false;
      addLog(s, L('Candra mati. Dengung yang selama ini kamu kira bunyi pulau, berhenti.', 'Candra is dead. The hum you took for the sound of the island stops.'), 'cerita');
    }
  }
  if (e.truth) {
    s.truth = Math.max(0, s.truth + e.truth);
    if (e.truth > 0) out.push(L('Kebenaran tentang Candra makin jelas', 'The truth about Candra grows clearer'));
  }
  if (e.candraAlert) {
    s.candraAlert = Math.max(0, s.candraAlert + e.candraAlert);
    if (s.candraAlert >= 5 && s.candra === 'tidur') {
      s.candra = 'aktif';
      addLog(s, L('Candra terbangun lebih awal. Langit di atas kawah mulai berpendar ungu.', 'Candra wakes early. The sky above the crater starts to glow purple.'), 'peringatan');
    }
  }
  if (e.sinyalStage !== undefined) s.sinyalStage = Math.max(s.sinyalStage, e.sinyalStage);
  if (e.sinyalOn !== undefined) s.sinyalOn = e.sinyalOn;
  for (const sc of e.schedule ?? []) s.scheduled.push({ day: s.day + sc.days, phase: sc.phase ?? 'pagi', event: sc.event });
  if (e.boat) {
    if (e.boat > 0 || s.flags.perahu_ditemukan) {
      const before = s.boat;
      s.boat = clamp(s.boat + e.boat);
      if (s.boat !== before && e.boat < 0) out.push(L(`Perahu rusak (${s.boat}%)`, `Boat damaged (${s.boat}%)`));
    }
  }
  if (e.clothing) s.clothing = clamp(s.clothing + e.clothing);
  if (e.fire) {
    if (s.structures.api_unggun) s.fire = clamp(s.fire + e.fire, 0, 8);
  }
  if (e.extraActions) s.actionsLeft += e.extraActions;
  if (e.moveTo) s.location = e.moveTo;
  if (e.baseCamp) s.baseCamp = e.baseCamp;
  for (const c of e.connection ?? []) {
    s.flags[`conn_${c.from}_${c.to}`] = c.cost;
    s.flags[`conn_${c.to}_${c.from}`] = c.cost;
  }
  if (e.rescue) s.rescueDay = e.rescue > 0 ? s.day + e.rescue : 0;
  if (e.ration) s.ration = e.ration;
  for (const [q, v] of Object.entries(e.quest ?? {})) setQuest(s, q, v as QuestStatus | number);
  if (e.log) addLog(s, e.log, 'cerita');
  if (e.decision) recordDecision(s, e.decision);
  if (e.next) enqueue(s, e.next, true);
  if (e.depart) handleDepart(s, e.depart);
  if (e.ending === 'evaluate') evaluateEnding(s);
  return out;
}

/* ------------------------------------------------------------ pilihan */

export function successChance(s: GameState, check: Check | undefined): number {
  if (!check) return 1;
  let p = check.base;
  for (const [id, b] of Object.entries(check.items ?? {})) if (have(s, id) > 0) p += b;
  for (const [k, b] of Object.entries(check.knowledge ?? {})) if (s.knowledge.includes(k)) p += b;
  for (const [id, b] of Object.entries(check.companions ?? {})) if (isCompanionHere(s, id as AllyId)) p += b;
  for (const [f, b] of Object.entries(check.flags ?? {})) if (s.flags[f]) p += b;
  for (const [id, b] of Object.entries(check.structures ?? {})) if (s.structures[id]) p += b;
  if (check.lowEnergy && s.stats.energi < 25) p += check.lowEnergy;
  if (check.lowMoral && s.stats.moral < 25) p += check.lowMoral;
  p -= weaknessPenalty(s);
  return Math.max(0.05, Math.min(0.97, p));
}

export function riskLabel(p: number): RiskLabel {
  if (p >= 0.8) return 'Aman';
  if (p >= 0.5) return 'Berisiko';
  return 'Berbahaya';
}

export function choiceRisk(s: GameState, c: ChoiceDef): RiskLabel {
  if (c.risk) return c.risk;
  if (c.check) return riskLabel(successChance(s, c.check));
  if (c.success.effects?.damage) return c.success.effects.damage.amount >= 10 ? 'Berbahaya' : 'Berisiko';
  return 'Aman';
}

export function choiceAvailable(s: GameState, c: ChoiceDef): { ok: boolean; reason?: string } {
  if (!checkConditions(s, c.requires)) return { ok: false, reason: c.requireHint ?? L('Syarat belum terpenuhi.', 'Requirements not met.') };
  if (!canPay(s, c.cost)) {
    const miss = Object.entries(c.cost ?? {})
      .filter(([id, n]) => have(s, id) < n)
      .map(([id, n]) => `${n} ${itemName(id)}`);
    return { ok: false, reason: L(`Butuh ${miss.join(', ')}.`, `Needs ${miss.join(', ')}.`) };
  }
  return { ok: true };
}

/* ------------------------------------------------------------ antrean */

export function enqueue(s: GameState, id: string, front = false): void {
  if (!EVENTS[id] && !id.startsWith('enc_')) return;
  if (s.queue.includes(id) || s.active?.id === id) return;
  if (front) s.queue.unshift(id);
  else s.queue.push(id);
}

/** Definisi event yang sedang aktif, termasuk encounter yang dibangun dari data hewan. */
export function eventDef(id: string): EventDef | null {
  if (id.startsWith('enc_')) {
    const a = ANIMALS[id.slice(4)];
    if (!a) return null;
    return {
      id,
      type: 'predator',
      title: a.name,
      trigger: 'action',
      emergency: true,
      vignette: 'predator',
      text: a.desc,
      choices: a.tactics.map((t) => ({
        id: t.id,
        text: t.text,
        hint: t.hint,
        requires: t.requires,
        requireHint: t.requireHint,
        cost: t.cost,
        check: t.base >= 1 ? undefined : { base: t.base, items: t.bonus?.items, companions: t.bonus?.companions, knowledge: t.bonus?.knowledge },
        success: t.success,
        fail: t.fail,
      })),
    };
  }
  return EVENTS[id] ?? null;
}

export function activateNext(s: GameState): void {
  if (s.active || s.dead || s.ending) return;
  while (s.queue.length) {
    const id = s.queue.shift()!;
    const def = eventDef(id);
    if (!def) continue;
    const kind = id.startsWith('enc_') ? 'encounter' : def.lines || def.char ? 'dialog' : 'event';
    const list = id.startsWith('enc_') ? ANIMALS[id.slice(4)].intro : def.pool;
    const introIdx = list?.length ? Math.floor(rand(s) * list.length) : undefined;
    s.active = { id, kind, emergency: !!def.emergency, introIdx };
    s.eventsSeen[id] = s.day;
    if (def.emergency) pushFx(def.type === 'predator' ? 'predator' : 'alarm');
    if (def.char === 'sinyal') pushFx('radio');
    return;
  }
}

/** Pemain memilih salah satu opsi pada event aktif. */
export function resolveChoice(s: GameState, choiceId: string): boolean {
  const act = s.active;
  if (!act || act.result) return false;
  const def = eventDef(act.id);
  const choice = def?.choices.find((c) => c.id === choiceId);
  if (!def || !choice) return false;
  if (!choiceAvailable(s, choice).ok) return false;
  pay(s, choice.cost);
  const p = successChance(s, choice.check);
  const success = !choice.check || rand(s) < p;
  const outcome = success || !choice.fail ? choice.success : choice.fail;
  // Alat yang dipakai dalam pilihan ikut aus.
  for (const id of Object.keys(choice.requires?.items ?? {})) if (ITEMS[id]?.durability) wearTool(s, id, 1);
  if (choice.decision) recordDecision(s, choice.decision);
  s.flags[`seen_${act.id}`] = 1;
  const summary = [...applyEffects(s, def.effects), ...applyEffects(s, outcome.effects)];
  if (s.active === act) {
    act.result = { text: outcome.text, summary, risk: choice.check ? riskLabel(p) : undefined };
    pushFx(success ? 'sukses' : 'gagal');
  }
  addLog(s, `${def.title}: ${firstSentence(outcome.text)}`, success ? 'cerita' : 'buruk');
  return true;
}

function firstSentence(t: string): string {
  const m = t.match(/^[^.!?]*[.!?]/);
  return (m ? m[0] : t).replace(/"/g, '').trim();
}

/** Tutup event aktif setelah hasilnya dibaca. */
export function dismissActive(s: GameState): void {
  if (!s.active) return;
  const def = eventDef(s.active.id);
  // Event tanpa pilihan (hanya teks) tidak pernah dibiarkan menggantung.
  if (!s.active.result && def && def.choices.length === 0) s.active = null;
  else if (s.active.result) s.active = null;
}

/* ----------------------------------------------------- event acak/cerita */

function eligible(s: GameState, e: EventDef): boolean {
  if (e.once && s.eventsSeen[e.id] !== undefined) return false;
  if (e.cooldown && s.eventsSeen[e.id] !== undefined && s.day - s.eventsSeen[e.id] < e.cooldown) return false;
  if (s.queue.includes(e.id) || s.active?.id === e.id) return false;
  return checkConditions(s, e.conditions);
}

/** Event cerita yang syaratnya terpenuhi langsung masuk antrean, prioritas tertinggi dulu. */
export function checkStory(s: GameState): void {
  if (s.dead || s.ending) return;
  const ready = EVENT_LIST.filter((e) => e.trigger === 'story' && eligible(s, e)).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  for (const e of ready) enqueue(s, e.id);
}

const TRIGGER_CHANCE: Partial<Record<EventTrigger, number>> = { action: 0.2, travel: 0.32, phase: 0.2, night: 0.38 };

/** Kemungkinan event acak setelah aksi, perjalanan, atau pergantian fase. Maksimal satu per fase. */
export function triggerRandom(s: GameState, trigger: EventTrigger): void {
  if (s.dead || s.ending || s.randomThisPhase >= 1) return;
  const base = TRIGGER_CHANCE[trigger] ?? 0;
  if (rand(s) >= base) return;
  const w = WEATHER[s.weather];
  const pool = EVENT_LIST.filter((e) => e.trigger === trigger && eligible(s, e)).map((e) => {
    let weight = e.weight ?? 10;
    if (e.type === 'misteri') weight *= w.mystery * (s.candra === 'aktif' ? 1.5 : 1);
    return { value: e, weight };
  });
  const ev = weighted(s, pool);
  if (!ev) return;
  s.randomThisPhase += 1;
  enqueue(s, ev.id);
}

/** Peluang bertemu predator di lokasi ini, dipengaruhi cuaca dan waktu. */
export function maybeEncounter(s: GameState, mult = 1): boolean {
  if (s.dead || s.ending || s.randomThisPhase >= 1 || s.active) return false;
  const loc = LOCATIONS[s.location];
  if (!loc) return false;
  const w = WEATHER[s.weather];
  const options = loc.hazards
    .map((h) => {
      const a = ANIMALS[h.animal];
      const active = a?.phases.includes(s.phase) ? 1 : 0.15;
      return { value: h.animal, weight: h.chance * active * w.animals * mult };
    })
    .filter((o) => o.weight > 0);
  const total = options.reduce((n, o) => n + o.weight, 0);
  if (rand(s) >= total) return false;
  const animal = weighted(s, options);
  if (!animal) return false;
  s.randomThisPhase += 1;
  enqueue(s, `enc_${animal}`, true);
  return true;
}

/* -------------------------------------------------------------- dialog */

export function topicsFor(s: GameState, char: AllyId): EventDef[] {
  if (!present(s, char)) return [];
  return DIALOGUE_LIST.filter(
    (d) => d.char === char && d.trigger === 'talk' && !(d.once && s.eventsSeen[d.id] !== undefined) && checkConditions(s, d.conditions),
  ).sort((a, b) => Number(!!a.pool) - Number(!!b.pool));
}

export function presentAllies(s: GameState): AllyId[] {
  return ALLY_IDS.filter((id) => present(s, id));
}

/** Topik radio terbaik yang tersedia saat ini. */
export function radioTopic(s: GameState): EventDef | null {
  const clear = have(s, 'radio_darurat') > 0;
  const list = DIALOGUE_LIST.filter((d) => d.trigger === 'radio' && !(d.once && s.eventsSeen[d.id] !== undefined) && checkConditions(s, d.conditions)).filter(
    (d) => (d.id === 's_fragmen' ? !clear : clear),
  );
  const repeatable = list.filter((d) => d.pool);
  const fresh = list.filter((d) => !d.pool);
  return fresh[0] ?? repeatable[0] ?? null;
}

export function memoryTopic(s: GameState): EventDef | null {
  return DIALOGUE_LIST.find((d) => d.trigger === 'kenang' && s.eventsSeen[d.id] === undefined && checkConditions(s, d.conditions)) ?? null;
}

/** Event terjadwal yang jatuh tempo pada fase ini. */
export function runScheduled(s: GameState): void {
  const idx = PHASES.indexOf(s.phase);
  const due = s.scheduled.filter((x) => x.day < s.day || (x.day === s.day && PHASES.indexOf(x.phase) <= idx));
  s.scheduled = s.scheduled.filter((x) => !due.includes(x));
  for (const x of due) {
    const def = EVENTS[x.event];
    if (def && checkConditions(s, def.conditions)) enqueue(s, x.event);
  }
}

/** Teks pembuka event aktif dalam bahasa yang sedang dipakai. */
export function introText(act: ActiveEvent): string | undefined {
  if (act.introIdx === undefined) return act.intro;
  const list = act.id.startsWith('enc_') ? ANIMALS[act.id.slice(4)]?.intro : EVENTS[act.id]?.pool;
  return list?.[act.introIdx] ?? act.intro;
}

export function questTitle(id: string): string {
  return QUESTS[id]?.title ?? id;
}

export { chance };
