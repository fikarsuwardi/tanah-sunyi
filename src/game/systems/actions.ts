/**
 * Semua aksi pemain dalam satu pintu. Setiap aksi memeriksa syarat, menjalankan efek, menghabiskan
 * aksi, lalu memberi kesempatan pada event cerita, event acak, dan predator.
 */
import type { AllyId, GameState } from '../types';
import { ACTIONS, ITEMS, LOCATIONS, RECIPES, WEATHER, itemName } from './data';
import {
  addItem,
  atBase,
  have,
  isFood,
  isWater,
  retrieveItem,
  storeItem,
  takeItem,
  toolReady,
  wearTool,
} from './inventory';
import { consumeItem, changeStat } from './survival';
import { activateNext, applyEffects, checkStory, dismissActive, enqueue, maybeEncounter, memoryTopic, presentAllies, radioTopic, resolveChoice, topicsFor, triggerRandom } from './events';
import type { EventTrigger, RationMode } from '../types';
import { explore, gather, isUnlocked, travel, travelOptions } from './exploration';
import { craft, recipeStatus } from './crafting';
import { changeRelation, isCompanionHere } from './relationship';
import { updateQuests } from './quest';
import { sleep, spend } from './time';
import { chance, rand, randInt } from './rng';
import { addLog, clamp, recordDecision } from './util';
import { pushFx } from './fx';
import { EVENTS } from './data';
import { L } from '../../i18n/lang';

export type Command =
  | { type: 'explore' }
  | { type: 'travel'; to: string }
  | { type: 'gather'; item: string }
  | { type: 'fetch' }
  | { type: 'use'; item: string }
  | { type: 'rest' }
  | { type: 'bathe' }
  | { type: 'sleep' }
  | { type: 'fire' }
  | { type: 'craft'; recipe: string }
  | { type: 'fish' }
  | { type: 'hunt' }
  | { type: 'trap' }
  | { type: 'store'; item: string; n: number }
  | { type: 'retrieve'; item: string; n: number }
  | { type: 'drop'; item: string; n: number }
  | { type: 'talk'; topic: string }
  | { type: 'radio' }
  | { type: 'escape' }
  | { type: 'ration'; mode: RationMode }
  | { type: 'choose'; choice: string }
  | { type: 'dismiss' };

export interface CmdResult {
  ok: boolean;
  text?: string;
  summary?: string[];
}

const FREE_WHILE_EVENT = new Set(['choose', 'dismiss']);

function fail(text: string): CmdResult {
  return { ok: false, text };
}

/** Setelah setiap langkah: quest, cerita, predator, event acak, dan event berikutnya. */
export function afterStep(s: GameState, trigger?: EventTrigger, encounterMul = 0): void {
  if (s.dead || s.ending) return;
  updateQuests(s);
  checkStory(s);
  if (trigger && !s.active && !s.queue.length) {
    const met = encounterMul > 0 && maybeEncounter(s, encounterMul);
    if (!met) triggerRandom(s, trigger);
  }
  activateNext(s);
}

function energyCost(s: GameState, id: string): void {
  const e = ACTIONS[id]?.energy ?? 0;
  if (e > 0) s.stats.energi = clamp(s.stats.energi - e);
}

export function perform(s: GameState, cmd: Command): CmdResult {
  if (s.dead || s.ending) return fail(L('Permainan sudah berakhir.', 'The game is over.'));
  if (s.active && !FREE_WHILE_EVENT.has(cmd.type)) return fail(L('Selesaikan kejadian yang sedang berlangsung dulu.', 'Finish the current event first.'));
  switch (cmd.type) {
    case 'choose': {
      const ok = resolveChoice(s, cmd.choice);
      if (ok) updateQuests(s);
      return { ok };
    }
    case 'dismiss': {
      dismissActive(s);
      afterStep(s);
      return { ok: true };
    }
    case 'explore': {
      const r = explore(s);
      energyCost(s, 'jelajah');
      pushFx('langkah');
      spend(s, 1);
      afterStep(s, 'action', 1);
      return { ok: true, text: r.text, summary: r.summary };
    }
    case 'travel': {
      const opt = travelOptions(s).find((o) => o.to === cmd.to);
      if (opt?.ok && opt.risk === 'Berbahaya') recordDecision(s, L(`Berjalan ke ${opt.name} dalam cuaca ${WEATHER[s.weather].name.toLowerCase()}`, `Walked to ${opt.name} in ${WEATHER[s.weather].name.toLowerCase()} weather`));
      if (opt?.ok && s.stats.hidrasi < 20) recordDecision(s, L(`Berjalan ke ${opt.name} saat tubuh hampir kehabisan cairan`, `Walked to ${opt.name} while almost out of fluids`));
      if (opt?.ok && s.stats.kesehatan < 25) recordDecision(s, L(`Berjalan ke ${opt.name} dengan kesehatan kritis`, `Walked to ${opt.name} in critical health`));
      const r = travel(s, cmd.to);
      if (!r.ok) return fail(r.text);
      pushFx('langkah');
      spend(s, r.cost);
      afterStep(s, 'travel', 1.3);
      return { ok: true, text: r.text };
    }
    case 'gather': {
      const r = gather(s, cmd.item);
      if (!r.ok) return fail(r.text);
      energyCost(s, 'kumpulkan');
      spend(s, 1);
      afterStep(s, 'action', 1);
      return { ok: true, text: r.text };
    }
    case 'fetch': {
      if (!LOCATIONS[s.location].resources.some((r) => r.item === 'air_kotor')) return fail(L('Tidak ada sumber air tawar di sini. Coba Teluk Bulan, Hutan Seruni, Gua Kupu-Kupu, Rawa Hitam, atau Desa Terlantar.', 'There is no fresh water here. Try Moon Bay, Seruni Forest, Butterfly Cave, the Black Swamp, or the Abandoned Village.'));
      const r = gather(s, 'air_kotor');
      if (!r.ok) return fail(r.text);
      energyCost(s, 'ambil_air');
      spend(s, 1);
      afterStep(s, 'action', 0.8);
      return { ok: true, text: `${r.text} ${L('Rebus dulu di api unggun basis lewat Memasak agar aman diminum.', 'Boil it on your base campfire through Cook to make it safe to drink.')}` };
    }
    case 'use':
      return useItem(s, cmd.item);
    case 'rest': {
      if (s.phase === 'malam') return fail(L('Sudah malam. Tidurlah.', 'It is night. Go to sleep.'));
      const roof = LOCATIONS[s.location]?.tags.includes('shelter_alami') || (atBase(s) && !!s.structures.shelter);
      changeStat(s, 'energi', roof ? 20 : 15);
      changeStat(s, 'moral', 2);
      const text = roof ? L('Kamu beristirahat di tempat teduh. Napasmu kembali teratur.', 'You rest in the shade. Your breathing steadies.') : L('Kamu duduk dan mengatur napas.', 'You sit and catch your breath.');
      spend(s, 1);
      afterStep(s, 'action', 0.5);
      return { ok: true, text };
    }
    case 'bathe': {
      const loc = LOCATIONS[s.location];
      const fresh = loc.tags.includes('air') && !loc.tags.includes('kotor');
      const sea = ['pantai', 'selat', 'teluk'].includes(loc.terrain);
      if (!fresh && !sea && !loc.tags.includes('kotor')) return fail(L('Tidak ada air untuk membersihkan diri di sini.', 'There is no water to wash in here.'));
      const gain = fresh ? 40 : loc.tags.includes('kotor') ? 12 : 22;
      energyCost(s, 'mandi');
      changeStat(s, 'kebersihan', gain);
      changeStat(s, 'moral', 2);
      if (s.weather !== 'cerah') changeStat(s, 'suhu', -4);
      spend(s, 1);
      afterStep(s, 'action', 0.6);
      return { ok: true, text: fresh ? L('Air tawar yang dingin membasuh lumpur, garam, dan darah kering. Kamu merasa seperti manusia lagi.', 'Cold fresh water washes away mud, salt, and dried blood. You feel human again.') : loc.tags.includes('kotor') ? L('Air rawa yang hitam setidaknya menghapus sebagian kotoran.', 'The black swamp water at least washes off some of the dirt.') : L('Air laut menggosok kulitmu dengan garam. Bersih, meski sedikit perih.', 'The sea scrubs your skin with salt. Clean, if a little sore.') };
    }
    case 'sleep': {
      if (s.phase !== 'malam') return fail(L('Tidur panjang hanya di malam hari. Di siang hari, beristirahatlah.', 'You can only sleep through the night. During the day, rest instead.'));
      const roofless = !LOCATIONS[s.location]?.tags.includes('shelter_alami') && !(atBase(s) && s.structures.shelter);
      if (roofless && (WEATHER[s.weather].rain > 0 || s.stats.suhu < 35)) recordDecision(s, L(`Tidur tanpa atap saat ${WEATHER[s.weather].name.toLowerCase()}`, `Slept without a roof in ${WEATHER[s.weather].name.toLowerCase()} weather`));
      const text = sleep(s);
      afterStep(s);
      return { ok: true, text };
    }
    case 'fire':
      return makeFire(s);
    case 'craft': {
      const r = RECIPES[cmd.recipe];
      if (!r) return fail(L('Resep tidak dikenal.', 'Unknown recipe.'));
      const res = craft(s, cmd.recipe);
      if (!res.ok) return fail(res.text);
      spend(s, r.actions);
      afterStep(s, 'action', 0.4);
      return { ok: true, text: res.text, summary: res.summary };
    }
    case 'fish':
      return fish(s);
    case 'hunt':
      return hunt(s);
    case 'trap':
      return trap(s);
    case 'store':
    case 'retrieve': {
      if (!atBase(s)) return fail(L('Simpanan hanya bisa diakses di basis.', 'Storage can only be reached at your base.'));
      const moved = cmd.type === 'store' ? storeItem(s, cmd.item, cmd.n) : retrieveItem(s, cmd.item, cmd.n);
      if (moved <= 0) return fail(cmd.type === 'store' ? L('Simpanan basis penuh.', 'Base storage is full.') : L('Barang itu tidak ada di simpanan.', 'That item is not in storage.'));
      if (!s.storageUsedPhase) {
        s.storageUsedPhase = true;
        energyCost(s, 'simpan');
        spend(s, 1);
        afterStep(s);
      }
      return { ok: true, text: L(`${cmd.type === 'store' ? 'Disimpan' : 'Diambil'}: ${moved} ${itemName(cmd.item)}.`, `${cmd.type === 'store' ? 'Stored' : 'Taken'}: ${moved} ${itemName(cmd.item)}.`) };
    }
    case 'drop': {
      if (ITEMS[cmd.item]?.keep) return fail(L('Barang ini terlalu penting untuk dibuang.', 'This is too important to throw away.'));
      const n = takeFromBag(s, cmd.item, cmd.n);
      return n > 0 ? { ok: true, text: L(`Kamu meninggalkan ${n} ${itemName(cmd.item).toLowerCase()}.`, `You leave behind ${n} ${itemName(cmd.item).toLowerCase()}.`) } : fail(L('Tidak ada yang bisa dibuang.', 'Nothing to drop.'));
    }
    case 'talk':
      return talk(s, cmd.topic);
    case 'radio':
      return radio(s);
    case 'escape':
      return escape(s);
    case 'ration':
      s.ration = cmd.mode;
      return { ok: true, text: L('Aturan jatah basis diubah.', 'Base ration rule changed.') };
  }
}

function takeFromBag(s: GameState, id: string, n: number): number {
  const has = s.inventory[id] ?? 0;
  const k = Math.min(has, n);
  if (k <= 0) return 0;
  s.inventory[id] = has - k;
  if (s.inventory[id] <= 0) delete s.inventory[id];
  return k;
}

function useItem(s: GameState, id: string): CmdResult {
  const def = ITEMS[id];
  const use = def?.use;
  if (!def || !use) return fail(L('Barang ini tidak bisa dipakai langsung.', 'This cannot be used directly.'));
  if (have(s, id) <= 0) return fail(L('Barang itu tidak ada.', 'You do not have that.'));
  if (use.verb === 'kenang') {
    if (s.usedToday.includes(id)) return fail(L('Kamu sudah memandangi foto itu hari ini. Simpan untuk besok.', 'You already looked at the photo today. Save it for tomorrow.'));
    s.usedToday.push(id);
    const topic = memoryTopic(s);
    if (topic) {
      enqueue(s, topic.id, true);
      afterStep(s);
      return { ok: true };
    }
    changeStat(s, 'moral', use.stats?.moral ?? 8);
    afterStep(s);
    return { ok: true, text: L('Kamu memandangi foto itu lama. Nadia tersenyum, seperti biasa. Kamu harus pulang.', 'You look at the photo for a long time. Nadia smiles, as always. You have to go home.') };
  }
  if (use.verb === 'baca' || use.verb === 'buka') {
    const next = use.effects?.next;
    if (next && EVENTS[next]?.once && s.eventsSeen[next] !== undefined) {
      return { ok: true, text: L(`${def.name}: kamu sudah tahu isinya. Kata-katanya tidak berubah.`, `${def.name}: you already know what it says. The words have not changed.`) };
    }
    if (use.oncePerDay) {
      if (s.usedToday.includes(id)) return fail(L('Kamu sudah membacanya hari ini.', 'You already read it today.'));
      s.usedToday.push(id);
    }
    const summary = applyEffects(s, use.effects);
    pushFx('buka');
    afterStep(s);
    return { ok: true, text: next ? undefined : def.desc, summary };
  }
  // Makan, minum, obati.
  if (use.poison && (id === 'air_kotor' || id === 'ikan' || id === 'daging_mentah')) recordDecision(s, L(`${use.verb === 'minum' ? 'Minum' : 'Makan'} ${def.name.toLowerCase()} tanpa dimasak`, `${use.verb === 'minum' ? 'Drank' : 'Ate'} ${def.name.toLowerCase()} without cooking it`));
  const r = consumeItem(s, id);
  if (!r.ok) return fail(r.text);
  // Masukan pemain 5 Des 2026: makan dan minum tidak memakai jatah aksi. Mengobati tetap satu aksi.
  if (use.verb === 'obati') spend(s, 1);
  afterStep(s);
  return { ok: true, text: r.text };
}

function makeFire(s: GameState): CmdResult {
  if (!atBase(s)) return fail(L('Api unggun ada di basis.', 'The campfire is at your base.'));
  if (!s.structures.api_unggun) return fail(L('Bangun api unggun di basis dulu (batu dan kayu).', 'Build a campfire at your base first (stone and wood).'));
  if (have(s, 'kayu') < 2) return fail(L('Butuh 2 kayu.', 'Needs 2 wood.'));
  energyCost(s, 'api');
  if (s.fire > 0) {
    takeItem(s, 'kayu', 2);
    s.fire = Math.min(8, s.fire + 4);
    pushFx('api');
    spend(s, 1);
    afterStep(s);
    return { ok: true, text: L('Kamu menambahkan kayu. Api berkobar lebih tinggi.', 'You add wood. The fire flares higher.') };
  }
  let p = WEATHER[s.weather].fire + (s.structures.shelter ? 0.25 : 0);
  let helper = '';
  if (have(s, 'belerang') > 0) {
    takeItem(s, 'belerang', 1);
    p = 1;
    helper = L(' Belerang menyala biru dan membakar kayu basah sekalipun.', ' The sulfur burns blue and lights even wet wood.');
  } else if (toolReady(s, 'obor')) {
    wearTool(s, 'obor');
    p = 1;
    helper = L(' Kamu menyulutnya dengan obor.', ' You light it with the torch.');
  } else if (have(s, 'bahan_bakar') > 0 && p < 0.5) {
    p = 1;
    helper = L(' Setetes solar membuat api tak bisa menolak.', ' A drop of diesel leaves the fire no choice.');
  }
  takeItem(s, 'kayu', 2);
  spend(s, 1);
  if (rand(s) < p) {
    s.fire = 4;
    pushFx('api');
    afterStep(s);
    return { ok: true, text: L(`Api menyala.${helper}`, `The fire catches.${helper}`) };
  }
  afterStep(s);
  return { ok: false, text: L('Kayu basah hanya berasap. Apinya tidak mau hidup. Coba lagi, atau cari belerang, obor, atau tempat beratap.', 'The wet wood only smokes. The fire will not catch. Try again, or find sulfur, a torch, or a roof.') };
}

function fish(s: GameState): CmdResult {
  const loc = LOCATIONS[s.location];
  if (!loc.tags.includes('mancing')) return fail(L('Tidak ada tempat memancing di sini.', 'There is nowhere to fish here.'));
  const tool = ['jaring', 'kail', 'tombak'].find((t) => toolReady(s, t));
  if (!tool) return fail(L('Butuh kail, jaring, atau tombak.', 'Needs a fishhook, net, or spear.'));
  const pool = (s.pools[s.location] ??= {});
  const avail = pool.ikan ?? 0;
  if (avail <= 0) return fail(L('Ikan di sini sudah habis ditangkap. Beri waktu sehari dua hari.', 'The fish here are fished out. Give it a day or two.'));
  energyCost(s, 'mancing');
  const w = WEATHER[s.weather];
  const base = tool === 'jaring' ? 3 : tool === 'kail' ? 1.7 : 0.9;
  const mult = w.fish * (s.knowledge.includes('ilmu_laut') ? 1.3 : 1) * (s.stats.energi < 20 ? 0.7 : 1);
  let n = Math.floor(base * mult + rand(s));
  n = Math.max(0, Math.min(n, avail));
  pool.ikan = avail - n;
  wearTool(s, tool);
  if (n > 0) addItem(s, 'ikan', n);
  pushFx(n > 0 ? 'air' : 'gagal');
  spend(s, 1);
  afterStep(s, 'action', 0.6);
  return n > 0 ? { ok: true, text: L(`Kamu menangkap ${n} ikan dengan ${itemName(tool).toLowerCase()}.`, `You catch ${n} fish with the ${itemName(tool).toLowerCase()}.`) } : { ok: false, text: L('Tidak ada yang menggigit. Air terlalu keruh, atau kamu terlalu tidak sabar.', 'Nothing bites. The water is too murky, or you are too impatient.') };
}

function hunt(s: GameState): CmdResult {
  const loc = LOCATIONS[s.location];
  if (!loc.tags.includes('berburu')) return fail(L('Tidak ada hewan buruan di sini.', 'There is no game to hunt here.'));
  const tool = toolReady(s, 'tombak') ? 'tombak' : toolReady(s, 'pisau') ? 'pisau' : null;
  if (!tool) return fail(L('Butuh tombak (atau setidaknya pisau) untuk berburu.', 'You need a spear (or at least a knife) to hunt.'));
  energyCost(s, 'berburu');
  const w = WEATHER[s.weather];
  let p = 0.42 + (tool === 'tombak' ? 0.15 : -0.1) + (w.hunt - 1) * 0.3;
  if (isCompanionHere(s, 'rendra')) p += 0.12;
  if (s.phase === 'malam') p -= 0.15;
  if (s.stats.energi < 25) p -= 0.15;
  wearTool(s, tool);
  if (s.stats.kesehatan < 35) recordDecision(s, L('Berburu dalam keadaan lemah', 'Went hunting while weak'));
  spend(s, 1);
  if (rand(s) < p) {
    const n = 2 + (chance(s, 0.4) ? 1 : 0);
    addItem(s, 'daging_mentah', n);
    pushFx('sukses');
    afterStep(s, 'action', 0.5);
    return { ok: true, text: L(`Perburuan berhasil. Kamu membawa pulang ${n} potong daging mentah.`, `The hunt succeeds. You bring back ${n} pieces of raw meat.`) };
  }
  const met = maybeEncounter(s, 6);
  afterStep(s, met ? undefined : 'action');
  return { ok: false, text: met ? L('Buruanmu kabur, dan sesuatu yang lebih besar memperhatikanmu.', 'Your prey escapes, and something bigger is watching you.') : L('Buruanmu kabur ke semak. Kamu pulang dengan tangan kosong.', 'Your prey bolts into the brush. You come back empty-handed.') };
}

function trapKey(s: GameState): number {
  return s.day * 4 + ['pagi', 'siang', 'sore', 'malam'].indexOf(s.phase);
}

export function trapHere(s: GameState): { ready: boolean } | null {
  const t = s.traps.find((x) => x.loc === s.location);
  if (!t) return null;
  return { ready: trapKey(s) - (t.day * 4 + t.phase) >= 2 };
}

function trap(s: GameState): CmdResult {
  const loc = LOCATIONS[s.location];
  if (!loc.tags.includes('jebakan')) return fail(L('Tanah di sini tidak cocok untuk jebakan.', 'The ground here is no good for traps.'));
  const t = s.traps.find((x) => x.loc === s.location);
  energyCost(s, 'jebakan');
  if (!t) {
    if (have(s, 'perangkap') <= 0) return fail(L('Butuh perangkap. Buat dari kayu dan tali.', 'Needs a trap. Make one from wood and rope.'));
    takeItem(s, 'perangkap', 1);
    s.traps.push({ loc: s.location, day: s.day, phase: ['pagi', 'siang', 'sore', 'malam'].indexOf(s.phase) });
    s.flags.jebakan_aktif = s.traps.length;
    spend(s, 1);
    afterStep(s, 'action', 0.5);
    return { ok: true, text: L('Kamu memasang jerat di jalur hewan dan menutupinya dengan daun. Periksa lagi setelah setengah hari.', 'You set the snare on an animal trail and hide it with leaves. Check it again after half a day.') };
  }
  if (!trapHere(s)?.ready) return fail(L('Jerat baru dipasang. Hewan butuh waktu untuk lewat. Periksa nanti.', 'The snare was just set. Animals need time to pass. Check later.'));
  spend(s, 1);
  const r = rand(s);
  const bonus = s.knowledge.includes('ilmu_jaring') ? 0.1 : 0;
  let text: string;
  if (r < 0.55 + bonus) {
    const n = randInt(s, 1, 2);
    addItem(s, 'daging_mentah', n);
    t.day = s.day;
    t.phase = ['pagi', 'siang', 'sore', 'malam'].indexOf(s.phase);
    text = L(`Jebakan berhasil. Kamu mendapat ${n} potong daging mentah dan memasang ulang jeratnya.`, `The trap worked. You get ${n} pieces of raw meat and reset the snare.`);
    if (chance(s, 0.2)) {
      s.traps = s.traps.filter((x) => x !== t);
      text += L(' Sayang, jeratnya patah saat dilepas.', ' Sadly, the snare breaks as you free it.');
    }
    pushFx('sukses');
  } else if (r < 0.75 + bonus) {
    s.traps = s.traps.filter((x) => x !== t);
    text = L('Jebakan rusak. Talinya putus dan patoknya tercabut. Hewan apa pun yang tertangkap berhasil lolos.', 'The trap is wrecked. The rope snapped and the stake was torn out. Whatever was caught got away.');
    pushFx('gagal');
  } else {
    t.day = s.day;
    t.phase = ['pagi', 'siang', 'sore', 'malam'].indexOf(s.phase);
    text = L('Jebakan masih kosong. Kamu memperbaiki kamuflasenya.', 'The trap is still empty. You fix its camouflage.');
  }
  s.flags.jebakan_aktif = s.traps.length;
  addLog(s, text, 'info');
  afterStep(s, 'action', 0.5);
  return { ok: true, text };
}

function talk(s: GameState, topicId: string): CmdResult {
  const def = EVENTS[topicId];
  if (!def?.char) return fail(L('Topik tidak dikenal.', 'Unknown topic.'));
  const who = def.char as AllyId;
  if (!topicsFor(s, who).some((t) => t.id === topicId)) return fail(L('Topik ini tidak bisa dibicarakan sekarang.', 'You cannot talk about that now.'));
  changeRelation(s, who, 'bond', 2);
  enqueue(s, topicId, true);
  spend(s, 1);
  afterStep(s);
  return { ok: true };
}

function radio(s: GameState): CmdResult {
  if (have(s, 'radio_darurat') <= 0 && have(s, 'radio_rusak') <= 0) return fail(L('Kamu tidak punya radio.', 'You have no radio.'));
  energyCost(s, 'radio');
  pushFx('radio');
  if (!s.sinyalOn) {
    spend(s, 1);
    afterStep(s);
    return { ok: true, text: L('Radio hanya menangkap desis biasa, dan sesekali siaran nelayan yang sangat jauh. Sinyal sudah tidak ada.', `The radio only catches ordinary static, and now and then a very distant fishermen\'s channel. The Signal is gone.`) };
  }
  const topic = radioTopic(s);
  spend(s, 1);
  if (topic) {
    enqueue(s, topic.id, true);
    afterStep(s);
    return { ok: true };
  }
  afterStep(s);
  return { ok: true, text: have(s, 'radio_darurat') > 0 ? L('Hanya desis panjang.', 'Only a long hiss.') : L('Radio rusak ini hanya berdesis. Mungkin butuh suku cadang, atau tempat yang lebih tinggi.', 'This broken radio only hisses. It may need spare parts, or higher ground.') };
}

export interface EscapeRoute {
  id: 'perahu' | 'suar' | 'candra';
  title: string;
  where: string;
  steps: { text: string; done: boolean }[];
}

/** Daftar periksa tiga jalan keluar, untuk panel Tujuan. */
export function escapeRoutes(s: GameState): EscapeRoute[] {
  return [
    {
      id: 'perahu',
      title: L('Perahu', 'Boat'),
      where: LOCATIONS.selat_karam.name,
      steps: [
        { text: L('Temukan perahu di Teluk Bulan', 'Find the boat at Moon Bay'), done: !!s.flags.perahu_ditemukan },
        { text: L(`Perbaiki perahu sampai siap (${s.boat}%)`, `Repair the boat until it is ready (${s.boat}%)`), done: s.boat >= 100 },
        { text: L('Ketahui jalur Selat Karam (Pak Mat, atau peta dan kompas)', 'Learn the route through Wreck Strait (Pak Mat, or a map and compass)'), done: isUnlocked(s, 'selat_karam') },
        { text: L('Berangkat saat laut tenang', 'Set out when the sea is calm'), done: false },
      ],
    },
    {
      id: 'suar',
      title: L('Suar darurat', 'Emergency beacon'),
      where: LOCATIONS.tebing_angin.name,
      steps: [
        { text: L('Rakit radio darurat', 'Build the emergency radio'), done: have(s, 'radio_darurat') > 0 },
        { text: L('Perbaiki menara radio', 'Repair the radio tower'), done: !!s.flags.menara_diperbaiki },
        { text: L('Pasang sinyal darurat', 'Install the emergency beacon'), done: !!s.structures.sinyal_darurat },
        { text: L('Pancarkan: hanya tembus bila Candra mati, atau lewat Sinyal', 'Transmit: it only gets through if Candra is dead, or through the Signal'), done: !!s.flags.suar_terkirim },
      ],
    },
    {
      id: 'candra',
      title: L('Hentikan Candra', 'Stop Candra'),
      where: L('Fasilitas Candra atau Kawah Abadi', 'Candra Facility or Eternal Crater'),
      steps: [
        { text: L('Masuk ke Fasilitas Candra', 'Get into the Candra Facility'), done: !!s.flags.masuk_candra },
        { text: L('Dapatkan kartu akses', 'Get an access card'), done: have(s, 'kunci_akses') > 0 },
        { text: L('Temukan kode pemutus (arsip Babak III)', 'Find the shutdown code (an Act III archive)'), done: s.knowledge.includes('kode_seruni') },
        { text: L('Ketahui frekuensi resonansi (sampel Sari) atau hancurkan inti resonator', `Learn the resonance frequency (Sari's sample) or destroy the resonator core`), done: !!s.flags.analisis_sari || !!s.flags.resonator_hancur },
        { text: L('Matikan dari ruang kendali, atau berkorban di inti', 'Shut it down from the control room, or sacrifice yourself at the core'), done: s.candra === 'mati' },
      ],
    },
  ];
}

function escape(s: GameState): CmdResult {
  const here = s.location;
  const open = (id: string): CmdResult => {
    energyCost(s, 'pelarian');
    enqueue(s, id, true);
    spend(s, 1);
    afterStep(s);
    return { ok: true };
  };
  if (here === 'selat_karam' || (here === 'teluk_bulan' && isUnlocked(s, 'selat_karam') && s.boat >= 100)) {
    if (!s.flags.perahu_ditemukan) return fail(L('Tidak ada perahu. Cari di sekitar Teluk Bulan.', 'There is no boat. Search around Moon Bay.'));
    if (s.boat < 100) return fail(L(`Perahu belum siap (${s.boat}%). Perbaiki di Teluk Bulan.`, `The boat is not ready (${s.boat}%). Repair it at Moon Bay.`));
    if (['badai', 'gelombang_ekstrem', 'hujan_deras'].includes(s.weather)) return fail(L(`Laut terlalu ganas saat ${WEATHER[s.weather].name.toLowerCase()}. Tunggu cuaca tenang.`, `The sea is too rough in ${WEATHER[s.weather].name.toLowerCase()} weather. Wait for calm.`));
    return open('f_selat');
  }
  if (here === 'tebing_angin') {
    if (!s.structures.sinyal_darurat) return fail(L('Suar belum terpasang. Perbaiki menara, lalu pasang sinyal darurat lewat Membangun.', 'The beacon is not installed. Repair the tower, then install the emergency beacon with Build.'));
    if (s.flags.suar_terkirim && s.rescueDay > 0) return fail(L(`Suar sudah terkirim. Kapal akan tiba di Teluk Bulan pada hari ${s.rescueDay}.`, `The beacon has been sent. A ship will reach Moon Bay on day ${s.rescueDay}.`));
    return open('f_kirim_suar');
  }
  if (here === 'fasilitas_candra') {
    if (!s.flags.ruang_kendali) return fail(L('Jelajahi fasilitas lebih dalam untuk menemukan ruang kendali.', 'Explore deeper into the facility to find the control room.'));
    return open('f_kendali');
  }
  if (here === 'kawah_abadi') {
    if (!s.flags.pintu_inti) return fail(L('Jelajahi kawah untuk menemukan pintu inti.', 'Explore the crater to find the core door.'));
    return open('f_inti');
  }
  return fail(L('Jalan keluar ada di Selat Karam (perahu), Tebing Angin (suar), atau Fasilitas Candra dan Kawah Abadi (menghentikan Candra).', 'The ways out are at Wreck Strait (boat), Wind Cliff (beacon), or the Candra Facility and Eternal Crater (stopping Candra).'));
}

/* -------------------------------------------------- status aksi untuk UI */

export interface ActionState {
  id: string;
  enabled: boolean;
  reason?: string;
  note?: string;
}

export function actionStates(s: GameState): ActionState[] {
  const loc = LOCATIONS[s.location];
  const base = atBase(s);
  const pool = s.pools[s.location] ?? {};
  const out: ActionState[] = [];
  const add = (id: string, enabled: boolean, reason?: string, note?: string): void => {
    out.push({ id, enabled, reason: enabled ? undefined : reason, note });
  };
  const lvl = s.explored[s.location] ?? 0;
  add('jelajah', true, undefined, lvl < loc.explore.length ? L(`Masih ada yang tersembunyi (${lvl}/${loc.explore.length})`, `Still more to find (${lvl}/${loc.explore.length})`) : L('Sudah disisir habis', 'Fully searched'));
  const travels = travelOptions(s);
  add('pergi', travels.some((t) => t.ok), L('Belum ada jalan yang diketahui. Jelajahi sekitar.', 'No known paths yet. Explore around.'));
  const gatherable = loc.resources.some((r) => r.item !== 'ikan' && (pool[r.item] ?? 0) > 0);
  add('kumpulkan', gatherable, L('Bahan di sini sudah habis untuk sementara.', 'Resources here have run out for now.'));
  const water = Object.keys({ ...s.inventory, ...(base ? s.storage : {}) }).some((id) => (isWater(id) || id === 'kelapa') && have(s, id) > 0);
  add('minum', water, L('Tidak ada air. Cari kelapa, pakai Ambil air di sungai, atau tadah hujan.', 'No water. Find coconuts, use Fetch water at a stream, or catch rain.'));
  const waterHere = loc.resources.some((r) => r.item === 'air_kotor');
  add(
    'ambil_air',
    waterHere && (pool.air_kotor ?? 0) > 0,
    waterHere ? L('Sumber air di sini sedang kering. Coba lagi besok.', 'The water source here has run dry. Try again tomorrow.') : L('Tidak ada sumber air tawar di sini.', 'There is no fresh water here.'),
    toolReady(s, 'ember') ? L('Ember: 4 air sekaligus', 'Bucket: 4 water at once') : undefined,
  );
  const food = Object.keys({ ...s.inventory, ...(base ? s.storage : {}) }).some((id) => isFood(id) && have(s, id) > 0);
  add('makan', food, L('Tidak ada makanan.', 'No food.'));
  if (s.phase === 'malam') add('tidur', true, undefined, base ? L('Di basis', 'At base') : L('Jauh dari basis', 'Away from base'));
  else add('istirahat', true);
  const canBathe = loc.tags.includes('air') || loc.tags.includes('kotor') || ['pantai', 'selat', 'teluk'].includes(loc.terrain);
  add('mandi', canBathe, L('Tidak ada air untuk membersihkan diri di sini.', 'There is no water to wash in here.'));
  add('api', base && !!s.structures.api_unggun && have(s, 'kayu') >= 2, !base ? L('Api unggun ada di basis.', 'The campfire is at your base.') : !s.structures.api_unggun ? L('Bangun api unggun dulu.', 'Build a campfire first.') : L('Butuh 2 kayu.', 'Needs 2 wood.'), s.fire > 0 ? L(`Menyala (${s.fire} fase)`, `Burning (${s.fire} phases)`) : L('Padam', 'Out'));
  add('masak', base && s.fire > 0, L('Butuh api menyala di basis. Di sini juga tempat merebus air.', 'Needs a lit fire at your base. This is also where you boil water.'), L('Masak makanan, rebus air', 'Cook food, boil water'));
  const fishTool = ['jaring', 'kail', 'tombak'].some((t) => toolReady(s, t));
  add('mancing', loc.tags.includes('mancing') && fishTool, !loc.tags.includes('mancing') ? L('Tidak ada tempat memancing di sini.', 'There is nowhere to fish here.') : L('Butuh kail, jaring, atau tombak.', 'Needs a fishhook, net, or spear.'));
  const huntTool = toolReady(s, 'tombak') || toolReady(s, 'pisau');
  add('berburu', loc.tags.includes('berburu') && huntTool, !loc.tags.includes('berburu') ? L('Tidak ada hewan buruan di sini.', 'There is no game to hunt here.') : L('Butuh tombak atau pisau.', 'Needs a spear or knife.'));
  const th = trapHere(s);
  add(
    'jebakan',
    loc.tags.includes('jebakan') && (th ? th.ready : have(s, 'perangkap') > 0),
    !loc.tags.includes('jebakan') ? L('Tanah di sini tidak cocok untuk jebakan.', 'The ground here is no good for traps.') : th ? L('Jerat baru dipasang. Periksa nanti.', 'The snare was just set. Check later.') : L('Butuh perangkap.', 'Needs a trap.'),
    th ? (th.ready ? L('Siap diperiksa', 'Ready to check') : L('Menunggu', 'Waiting')) : undefined,
  );
  add('bangun', true);
  add('crafting', true);
  add('perbaiki', true);
  add('simpan', base, L('Simpanan ada di basis.', 'Storage is at your base.'));
  add('bicara', presentAllies(s).length > 0, L('Tidak ada siapa pun di sini.', 'There is no one here.'));
  add('radio', have(s, 'radio_darurat') > 0 || have(s, 'radio_rusak') > 0, L('Kamu tidak punya radio.', 'You have no radio.'));
  add('pelarian', true);
  return out;
}

/** Resep yang bisa dibuat sekarang, untuk tanda di tombol. */
export function craftableCount(s: GameState, kinds: string[]): number {
  return Object.values(RECIPES).filter((r) => kinds.includes(r.kind) && recipeStatus(s, r).ok).length;
}
