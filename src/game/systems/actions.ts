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

export type Command =
  | { type: 'explore' }
  | { type: 'travel'; to: string }
  | { type: 'gather'; item: string }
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
  if (s.dead || s.ending) return fail('Permainan sudah berakhir.');
  if (s.active && !FREE_WHILE_EVENT.has(cmd.type)) return fail('Selesaikan kejadian yang sedang berlangsung dulu.');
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
      if (opt?.ok && opt.risk === 'Berbahaya') recordDecision(s, `Berjalan ke ${opt.name} dalam cuaca ${WEATHER[s.weather].name.toLowerCase()}`);
      if (opt?.ok && s.stats.hidrasi < 20) recordDecision(s, `Berjalan ke ${opt.name} saat tubuh hampir kehabisan cairan`);
      if (opt?.ok && s.stats.kesehatan < 25) recordDecision(s, `Berjalan ke ${opt.name} dengan kesehatan kritis`);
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
    case 'use':
      return useItem(s, cmd.item);
    case 'rest': {
      if (s.phase === 'malam') return fail('Sudah malam. Tidurlah.');
      const roof = LOCATIONS[s.location]?.tags.includes('shelter_alami') || (atBase(s) && !!s.structures.shelter);
      changeStat(s, 'energi', roof ? 16 : 12);
      changeStat(s, 'moral', 2);
      const text = roof ? 'Kamu beristirahat di tempat teduh. Napasmu kembali teratur.' : 'Kamu duduk dan mengatur napas.';
      spend(s, 1);
      afterStep(s, 'action', 0.5);
      return { ok: true, text };
    }
    case 'bathe': {
      const loc = LOCATIONS[s.location];
      const fresh = loc.tags.includes('air') && !loc.tags.includes('kotor');
      const sea = ['pantai', 'selat', 'teluk'].includes(loc.terrain);
      if (!fresh && !sea && !loc.tags.includes('kotor')) return fail('Tidak ada air untuk membersihkan diri di sini.');
      const gain = fresh ? 40 : loc.tags.includes('kotor') ? 12 : 22;
      energyCost(s, 'mandi');
      changeStat(s, 'kebersihan', gain);
      changeStat(s, 'moral', 2);
      if (s.weather !== 'cerah') changeStat(s, 'suhu', -4);
      spend(s, 1);
      afterStep(s, 'action', 0.6);
      return { ok: true, text: fresh ? 'Air tawar yang dingin membasuh lumpur, garam, dan darah kering. Kamu merasa seperti manusia lagi.' : loc.tags.includes('kotor') ? 'Air rawa yang hitam setidaknya menghapus sebagian kotoran.' : 'Air laut menggosok kulitmu dengan garam. Bersih, meski sedikit perih.' };
    }
    case 'sleep': {
      if (s.phase !== 'malam') return fail('Tidur panjang hanya di malam hari. Di siang hari, beristirahatlah.');
      const roofless = !LOCATIONS[s.location]?.tags.includes('shelter_alami') && !(atBase(s) && s.structures.shelter);
      if (roofless && (WEATHER[s.weather].rain > 0 || s.stats.suhu < 35)) recordDecision(s, `Tidur tanpa atap saat ${WEATHER[s.weather].name.toLowerCase()}`);
      const text = sleep(s);
      afterStep(s);
      return { ok: true, text };
    }
    case 'fire':
      return makeFire(s);
    case 'craft': {
      const r = RECIPES[cmd.recipe];
      if (!r) return fail('Resep tidak dikenal.');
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
      if (!atBase(s)) return fail('Simpanan hanya bisa diakses di basis.');
      const moved = cmd.type === 'store' ? storeItem(s, cmd.item, cmd.n) : retrieveItem(s, cmd.item, cmd.n);
      if (moved <= 0) return fail(cmd.type === 'store' ? 'Simpanan basis penuh.' : 'Barang itu tidak ada di simpanan.');
      if (!s.storageUsedPhase) {
        s.storageUsedPhase = true;
        energyCost(s, 'simpan');
        spend(s, 1);
        afterStep(s);
      }
      return { ok: true, text: `${cmd.type === 'store' ? 'Disimpan' : 'Diambil'}: ${moved} ${itemName(cmd.item)}.` };
    }
    case 'drop': {
      if (ITEMS[cmd.item]?.keep) return fail('Barang ini terlalu penting untuk dibuang.');
      const n = takeFromBag(s, cmd.item, cmd.n);
      return n > 0 ? { ok: true, text: `Kamu meninggalkan ${n} ${itemName(cmd.item).toLowerCase()}.` } : fail('Tidak ada yang bisa dibuang.');
    }
    case 'talk':
      return talk(s, cmd.topic);
    case 'radio':
      return radio(s);
    case 'escape':
      return escape(s);
    case 'ration':
      s.ration = cmd.mode;
      return { ok: true, text: 'Aturan jatah basis diubah.' };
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
  if (!def || !use) return fail('Barang ini tidak bisa dipakai langsung.');
  if (have(s, id) <= 0) return fail('Barang itu tidak ada.');
  if (use.verb === 'kenang') {
    if (s.usedToday.includes(id)) return fail('Kamu sudah memandangi foto itu hari ini. Simpan untuk besok.');
    s.usedToday.push(id);
    const topic = memoryTopic(s);
    if (topic) {
      enqueue(s, topic.id, true);
      afterStep(s);
      return { ok: true };
    }
    changeStat(s, 'moral', use.stats?.moral ?? 8);
    afterStep(s);
    return { ok: true, text: 'Kamu memandangi foto itu lama. Nadia tersenyum, seperti biasa. Kamu harus pulang.' };
  }
  if (use.verb === 'baca' || use.verb === 'buka') {
    const next = use.effects?.next;
    if (next && EVENTS[next]?.once && s.eventsSeen[next] !== undefined) {
      return { ok: true, text: `${def.name}: kamu sudah tahu isinya. Kata-katanya tidak berubah.` };
    }
    if (use.oncePerDay) {
      if (s.usedToday.includes(id)) return fail('Kamu sudah membacanya hari ini.');
      s.usedToday.push(id);
    }
    const summary = applyEffects(s, use.effects);
    pushFx('buka');
    afterStep(s);
    return { ok: true, text: next ? undefined : def.desc, summary };
  }
  // Makan, minum, obati.
  if (use.poison && (id === 'air_kotor' || id === 'ikan' || id === 'daging_mentah')) recordDecision(s, `${use.verb === 'minum' ? 'Minum' : 'Makan'} ${def.name.toLowerCase()} tanpa dimasak`);
  const r = consumeItem(s, id);
  if (!r.ok) return fail(r.text);
  spend(s, 1);
  afterStep(s);
  return { ok: true, text: r.text };
}

function makeFire(s: GameState): CmdResult {
  if (!atBase(s)) return fail('Api unggun ada di basis.');
  if (!s.structures.api_unggun) return fail('Bangun api unggun di basis dulu (batu dan kayu).');
  if (have(s, 'kayu') < 2) return fail('Butuh 2 kayu.');
  energyCost(s, 'api');
  if (s.fire > 0) {
    takeItem(s, 'kayu', 2);
    s.fire = Math.min(8, s.fire + 4);
    pushFx('api');
    spend(s, 1);
    afterStep(s);
    return { ok: true, text: 'Kamu menambahkan kayu. Api berkobar lebih tinggi.' };
  }
  let p = WEATHER[s.weather].fire + (s.structures.shelter ? 0.25 : 0);
  let helper = '';
  if (have(s, 'belerang') > 0) {
    takeItem(s, 'belerang', 1);
    p = 1;
    helper = ' Belerang menyala biru dan membakar kayu basah sekalipun.';
  } else if (toolReady(s, 'obor')) {
    wearTool(s, 'obor');
    p = 1;
    helper = ' Kamu menyulutnya dengan obor.';
  } else if (have(s, 'bahan_bakar') > 0 && p < 0.5) {
    p = 1;
    helper = ' Setetes solar membuat api tak bisa menolak.';
  }
  takeItem(s, 'kayu', 2);
  spend(s, 1);
  if (rand(s) < p) {
    s.fire = 4;
    pushFx('api');
    afterStep(s);
    return { ok: true, text: `Api menyala.${helper}` };
  }
  afterStep(s);
  return { ok: false, text: 'Kayu basah hanya berasap. Apinya tidak mau hidup. Coba lagi, atau cari belerang, obor, atau tempat beratap.' };
}

function fish(s: GameState): CmdResult {
  const loc = LOCATIONS[s.location];
  if (!loc.tags.includes('mancing')) return fail('Tidak ada tempat memancing di sini.');
  const tool = ['jaring', 'kail', 'tombak'].find((t) => toolReady(s, t));
  if (!tool) return fail('Butuh kail, jaring, atau tombak.');
  const pool = (s.pools[s.location] ??= {});
  const avail = pool.ikan ?? 0;
  if (avail <= 0) return fail('Ikan di sini sudah habis ditangkap. Beri waktu sehari dua hari.');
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
  return n > 0 ? { ok: true, text: `Kamu menangkap ${n} ikan dengan ${itemName(tool).toLowerCase()}.` } : { ok: false, text: 'Tidak ada yang menggigit. Air terlalu keruh, atau kamu terlalu tidak sabar.' };
}

function hunt(s: GameState): CmdResult {
  const loc = LOCATIONS[s.location];
  if (!loc.tags.includes('berburu')) return fail('Tidak ada hewan buruan di sini.');
  const tool = toolReady(s, 'tombak') ? 'tombak' : toolReady(s, 'pisau') ? 'pisau' : null;
  if (!tool) return fail('Butuh tombak (atau setidaknya pisau) untuk berburu.');
  energyCost(s, 'berburu');
  const w = WEATHER[s.weather];
  let p = 0.42 + (tool === 'tombak' ? 0.15 : -0.1) + (w.hunt - 1) * 0.3;
  if (isCompanionHere(s, 'rendra')) p += 0.12;
  if (s.phase === 'malam') p -= 0.15;
  if (s.stats.energi < 25) p -= 0.15;
  wearTool(s, tool);
  if (s.stats.kesehatan < 35) recordDecision(s, 'Berburu dalam keadaan lemah');
  spend(s, 1);
  if (rand(s) < p) {
    const n = 2 + (chance(s, 0.4) ? 1 : 0);
    addItem(s, 'daging_mentah', n);
    pushFx('sukses');
    afterStep(s, 'action', 0.5);
    return { ok: true, text: `Perburuan berhasil. Kamu membawa pulang ${n} potong daging mentah.` };
  }
  const met = maybeEncounter(s, 6);
  afterStep(s, met ? undefined : 'action');
  return { ok: false, text: met ? 'Buruanmu kabur, dan sesuatu yang lebih besar memperhatikanmu.' : 'Buruanmu kabur ke semak. Kamu pulang dengan tangan kosong.' };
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
  if (!loc.tags.includes('jebakan')) return fail('Tanah di sini tidak cocok untuk jebakan.');
  const t = s.traps.find((x) => x.loc === s.location);
  energyCost(s, 'jebakan');
  if (!t) {
    if (have(s, 'perangkap') <= 0) return fail('Butuh perangkap. Buat dari kayu dan tali.');
    takeItem(s, 'perangkap', 1);
    s.traps.push({ loc: s.location, day: s.day, phase: ['pagi', 'siang', 'sore', 'malam'].indexOf(s.phase) });
    s.flags.jebakan_aktif = s.traps.length;
    spend(s, 1);
    afterStep(s, 'action', 0.5);
    return { ok: true, text: 'Kamu memasang jerat di jalur hewan dan menutupinya dengan daun. Periksa lagi setelah setengah hari.' };
  }
  if (!trapHere(s)?.ready) return fail('Jerat baru dipasang. Hewan butuh waktu untuk lewat. Periksa nanti.');
  spend(s, 1);
  const r = rand(s);
  const bonus = s.knowledge.includes('ilmu_jaring') ? 0.1 : 0;
  let text: string;
  if (r < 0.55 + bonus) {
    const n = randInt(s, 1, 2);
    addItem(s, 'daging_mentah', n);
    t.day = s.day;
    t.phase = ['pagi', 'siang', 'sore', 'malam'].indexOf(s.phase);
    text = `Jebakan berhasil. Kamu mendapat ${n} potong daging mentah dan memasang ulang jeratnya.`;
    if (chance(s, 0.2)) {
      s.traps = s.traps.filter((x) => x !== t);
      text += ' Sayang, jeratnya patah saat dilepas.';
    }
    pushFx('sukses');
  } else if (r < 0.75 + bonus) {
    s.traps = s.traps.filter((x) => x !== t);
    text = 'Jebakan rusak. Talinya putus dan patoknya tercabut. Hewan apa pun yang tertangkap berhasil lolos.';
    pushFx('gagal');
  } else {
    t.day = s.day;
    t.phase = ['pagi', 'siang', 'sore', 'malam'].indexOf(s.phase);
    text = 'Jebakan masih kosong. Kamu memperbaiki kamuflasenya.';
  }
  s.flags.jebakan_aktif = s.traps.length;
  addLog(s, text, 'info');
  afterStep(s, 'action', 0.5);
  return { ok: true, text };
}

function talk(s: GameState, topicId: string): CmdResult {
  const def = EVENTS[topicId];
  if (!def?.char) return fail('Topik tidak dikenal.');
  const who = def.char as AllyId;
  if (!topicsFor(s, who).some((t) => t.id === topicId)) return fail('Topik ini tidak bisa dibicarakan sekarang.');
  changeRelation(s, who, 'bond', 2);
  enqueue(s, topicId, true);
  spend(s, 1);
  afterStep(s);
  return { ok: true };
}

function radio(s: GameState): CmdResult {
  if (have(s, 'radio_darurat') <= 0 && have(s, 'radio_rusak') <= 0) return fail('Kamu tidak punya radio.');
  energyCost(s, 'radio');
  pushFx('radio');
  if (!s.sinyalOn) {
    spend(s, 1);
    afterStep(s);
    return { ok: true, text: 'Radio hanya menangkap desis biasa, dan sesekali siaran nelayan yang sangat jauh. Sinyal sudah tidak ada.' };
  }
  const topic = radioTopic(s);
  spend(s, 1);
  if (topic) {
    enqueue(s, topic.id, true);
    afterStep(s);
    return { ok: true };
  }
  afterStep(s);
  return { ok: true, text: have(s, 'radio_darurat') > 0 ? 'Hanya desis panjang.' : 'Radio rusak ini hanya berdesis. Mungkin butuh suku cadang, atau tempat yang lebih tinggi.' };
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
      title: 'Perahu',
      where: 'Selat Karam',
      steps: [
        { text: 'Temukan perahu di Teluk Bulan', done: !!s.flags.perahu_ditemukan },
        { text: `Perbaiki perahu sampai siap (${s.boat}%)`, done: s.boat >= 100 },
        { text: 'Ketahui jalur Selat Karam (Pak Mat, atau peta dan kompas)', done: isUnlocked(s, 'selat_karam') },
        { text: 'Berangkat saat laut tenang', done: false },
      ],
    },
    {
      id: 'suar',
      title: 'Suar darurat',
      where: 'Tebing Angin',
      steps: [
        { text: 'Rakit radio darurat', done: have(s, 'radio_darurat') > 0 },
        { text: 'Perbaiki menara radio', done: !!s.flags.menara_diperbaiki },
        { text: 'Pasang sinyal darurat', done: !!s.structures.sinyal_darurat },
        { text: 'Pancarkan: hanya tembus bila Candra mati, atau lewat Sinyal', done: !!s.flags.suar_terkirim },
      ],
    },
    {
      id: 'candra',
      title: 'Hentikan Candra',
      where: 'Fasilitas Candra atau Kawah Abadi',
      steps: [
        { text: 'Masuk ke Fasilitas Candra', done: !!s.flags.masuk_candra },
        { text: 'Dapatkan kartu akses', done: have(s, 'kunci_akses') > 0 },
        { text: 'Temukan kode pemutus (arsip Babak III)', done: s.knowledge.includes('kode_seruni') },
        { text: 'Ketahui frekuensi resonansi (sampel Sari) atau hancurkan inti resonator', done: !!s.flags.analisis_sari || !!s.flags.resonator_hancur },
        { text: 'Matikan dari ruang kendali, atau berkorban di inti', done: s.candra === 'mati' },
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
    if (!s.flags.perahu_ditemukan) return fail('Tidak ada perahu. Cari di sekitar Teluk Bulan.');
    if (s.boat < 100) return fail(`Perahu belum siap (${s.boat}%). Perbaiki di Teluk Bulan.`);
    if (['badai', 'gelombang_ekstrem', 'hujan_deras'].includes(s.weather)) return fail(`Laut terlalu ganas saat ${WEATHER[s.weather].name.toLowerCase()}. Tunggu cuaca tenang.`);
    return open('f_selat');
  }
  if (here === 'tebing_angin') {
    if (!s.structures.sinyal_darurat) return fail('Suar belum terpasang. Perbaiki menara, lalu pasang sinyal darurat lewat Membangun.');
    if (s.flags.suar_terkirim && s.rescueDay > 0) return fail(`Suar sudah terkirim. Kapal akan tiba di Teluk Bulan pada hari ${s.rescueDay}.`);
    return open('f_kirim_suar');
  }
  if (here === 'fasilitas_candra') {
    if (!s.flags.ruang_kendali) return fail('Jelajahi fasilitas lebih dalam untuk menemukan ruang kendali.');
    return open('f_kendali');
  }
  if (here === 'kawah_abadi') {
    if (!s.flags.pintu_inti) return fail('Jelajahi kawah untuk menemukan pintu inti.');
    return open('f_inti');
  }
  return fail('Jalan keluar ada di Selat Karam (perahu), Tebing Angin (suar), atau Fasilitas Candra dan Kawah Abadi (menghentikan Candra).');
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
  add('jelajah', true, undefined, lvl < loc.explore.length ? `Masih ada yang tersembunyi (${lvl}/${loc.explore.length})` : 'Sudah disisir habis');
  const travels = travelOptions(s);
  add('pergi', travels.some((t) => t.ok), 'Belum ada jalan yang diketahui. Jelajahi sekitar.');
  const gatherable = loc.resources.some((r) => r.item !== 'ikan' && (pool[r.item] ?? 0) > 0);
  add('kumpulkan', gatherable, 'Bahan di sini sudah habis untuk sementara.');
  const water = Object.keys({ ...s.inventory, ...(base ? s.storage : {}) }).some((id) => (isWater(id) || id === 'kelapa') && have(s, id) > 0);
  add('minum', water, 'Tidak ada air. Cari kelapa, air sungai, atau tadah hujan.');
  const food = Object.keys({ ...s.inventory, ...(base ? s.storage : {}) }).some((id) => isFood(id) && have(s, id) > 0);
  add('makan', food, 'Tidak ada makanan.');
  if (s.phase === 'malam') add('tidur', true, undefined, base ? 'Di basis' : 'Jauh dari basis');
  else add('istirahat', true);
  const canBathe = loc.tags.includes('air') || loc.tags.includes('kotor') || ['pantai', 'selat', 'teluk'].includes(loc.terrain);
  add('mandi', canBathe, 'Tidak ada air untuk membersihkan diri di sini.');
  add('api', base && !!s.structures.api_unggun && have(s, 'kayu') >= 2, !base ? 'Api unggun ada di basis.' : !s.structures.api_unggun ? 'Bangun api unggun dulu.' : 'Butuh 2 kayu.', s.fire > 0 ? `Menyala (${s.fire} fase)` : 'Padam');
  add('masak', base && s.fire > 0, 'Butuh api menyala di basis.');
  const fishTool = ['jaring', 'kail', 'tombak'].some((t) => toolReady(s, t));
  add('mancing', loc.tags.includes('mancing') && fishTool, !loc.tags.includes('mancing') ? 'Tidak ada tempat memancing di sini.' : 'Butuh kail, jaring, atau tombak.');
  const huntTool = toolReady(s, 'tombak') || toolReady(s, 'pisau');
  add('berburu', loc.tags.includes('berburu') && huntTool, !loc.tags.includes('berburu') ? 'Tidak ada hewan buruan di sini.' : 'Butuh tombak atau pisau.');
  const th = trapHere(s);
  add(
    'jebakan',
    loc.tags.includes('jebakan') && (th ? th.ready : have(s, 'perangkap') > 0),
    !loc.tags.includes('jebakan') ? 'Tanah di sini tidak cocok untuk jebakan.' : th ? 'Jerat baru dipasang. Periksa nanti.' : 'Butuh perangkap.',
    th ? (th.ready ? 'Siap diperiksa' : 'Menunggu') : undefined,
  );
  add('bangun', true);
  add('crafting', true);
  add('perbaiki', true);
  add('simpan', base, 'Simpanan ada di basis.');
  add('bicara', presentAllies(s).length > 0, 'Tidak ada siapa pun di sini.');
  add('radio', have(s, 'radio_darurat') > 0 || have(s, 'radio_rusak') > 0, 'Kamu tidak punya radio.');
  add('pelarian', true);
  return out;
}

/** Resep yang bisa dibuat sekarang, untuk tanda di tombol. */
export function craftableCount(s: GameState, kinds: string[]): number {
  return Object.values(RECIPES).filter((r) => kinds.includes(r.kind) && recipeStatus(s, r).ok).length;
}
