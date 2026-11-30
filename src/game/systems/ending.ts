/**
 * Ending dan laporan kematian. Ending ditentukan dari keputusan akhir, siapa yang ikut, status
 * Candra, kebenaran yang terungkap, dan Jejak. Urutan prioritas membuat setiap ending punya jalur
 * yang logis dan tidak saling menimpa.
 */
import type { AllyId, EndingResult, GameState } from '../types';
import { ALLY_IDS } from '../types';
import { DEATHS, ENDINGS, EPILOG, SCENARIO, charName } from './data';
import { have } from './inventory';
import { chance } from './rng';
import { damage } from './survival';
import { addLog, setFlag } from './util';
import { pushFx } from './fx';
import { enqueue } from './events';

const BOAT_SEATS = 2;

/** Sekutu yang mau dan bisa ikut pergi. */
export function willingAllies(s: GameState): AllyId[] {
  return ALLY_IDS.filter((id) => {
    const a = s.allies[id];
    const r = s.relations[id];
    if (!a.alive || !a.met || s.flags[`${id}_pergi`]) return false;
    return r.trust >= 35 && r.doubt < 65;
  });
}

export function handleDepart(s: GameState, mode: 'semua' | 'sendiri' | 'tinggal'): void {
  const byBoat = s.active?.id === 'f_selat';
  if (byBoat && s.weather === 'kabut_anomali') {
    const nav = s.knowledge.includes('ilmu_jalur') || (have(s, 'kompas') > 0 && have(s, 'peta_rusak') > 0);
    if (!nav && !chance(s, 0.55)) {
      damage(s, 28, 'tenggelam');
      s.boat = Math.max(0, s.boat - 40);
      addLog(s, 'Kabut menelan celah karang. Perahu menghantam batu dan kamu terseret kembali ke pantai, setengah tenggelam.', 'buruk');
      return;
    }
  }
  const stayWish = s.candra === 'mati' || s.active?.id === 'f_akhir_aman';
  let party: AllyId[] = [];
  if (mode === 'tinggal') {
    setFlag(s, 'arun_tinggal');
    setFlag(s, 'sari_tinggal');
    setFlag(s, 'pakmat_tinggal');
  } else if (mode === 'semua') {
    for (const id of willingAllies(s)) {
      if (stayWish && id === 'sari' && s.flags.sari_ingin_tinggal) setFlag(s, 'sari_tinggal');
      else if (stayWish && id === 'pakmat' && s.flags.pakmat_ingin_tinggal) setFlag(s, 'pakmat_tinggal');
      else party.push(id);
    }
    if (byBoat && party.length > BOAT_SEATS) {
      if (party.includes('pakmat')) {
        party = party.filter((id) => id !== 'pakmat');
        setFlag(s, 'pakmat_tinggal');
        addLog(s, 'Pak Mat menepuk lambung perahu. "Perahu ini milik anakku, tapi laut milikku. Aku tinggal. Pergilah."', 'cerita');
      } else party = party.slice(0, BOAT_SEATS);
    }
  }
  for (const id of party) setFlag(s, `party_${id}`);
  setFlag(s, 'pergi');
  if (mode !== 'tinggal' && have(s, 'data_inti') > 0) {
    enqueue(s, 'f_data', true);
    return;
  }
  evaluateEnding(s);
}

function names(list: AllyId[]): string {
  const n = list.map((id) => charName(id).replace('Kapten ', 'Kapten '));
  if (n.length <= 1) return n[0] ?? '';
  return `${n.slice(0, -1).join(', ')} dan ${n[n.length - 1]}`;
}

export function evaluateEnding(s: GameState): EndingResult | null {
  if (s.ending || s.dead) return s.ending;
  const party = ALLY_IDS.filter((id) => s.flags[`party_${id}`] && s.allies[id].alive);
  const candraDead = s.candra === 'mati';
  let id: string;
  let variant: string | undefined;
  if (s.flags.korban_arun) {
    id = 'sinyal_terakhir';
    variant = ALLY_IDS.some((a) => s.allies[a].alive && s.allies[a].met) ? 'ada_sekutu' : 'sendiri';
  } else if (s.flags.arun_tinggal) {
    id = 'pulau_dilindungi';
    variant = 'arun_tinggal';
  } else if (s.flags.sari_tinggal && s.flags.pakmat_tinggal && s.allies.sari.alive && s.allies.pakmat.alive) {
    id = 'pulau_dilindungi';
    variant = 'arun_pergi';
  } else if (s.flags.publikasi) {
    id = 'kebenaran_terbuka';
    variant = party.includes('rendra') ? 'rendra_bersaksi' : 'rendra_tidak';
  } else if (!candraDead && s.truth < SCENARIO.truthNeeded) {
    id = 'korban_berikutnya';
    variant = s.flags.sinyal_dipakai ? 'sinyal_dipakai' : 'biasa';
  } else if (party.length >= 2) {
    id = 'pulang_bersama';
    variant = candraDead ? 'candra_mati' : 'candra_aktif';
  } else if (party.length === 1) {
    id = 'berdua';
    variant = candraDead ? 'candra_mati' : 'candra_aktif';
  } else {
    id = 'pulang_sendiri';
    const left = ALLY_IDS.some((a) => s.allies[a].alive && s.allies[a].met);
    const lost = ALLY_IDS.some((a) => s.allies[a].met && !s.allies[a].alive);
    variant = left ? 'ditinggal' : lost ? 'semua_mati' : 'tak_bertemu';
  }
  const notes: string[] = [];
  for (const a of ALLY_IDS) {
    const st = s.allies[a];
    let key: string;
    if (!st.met) key = `${a}_tak_bertemu`;
    else if (!st.alive) key = `${a}_mati`;
    else if (id === 'sinyal_terakhir' || party.includes(a)) key = `${a}_ikut`;
    else if (s.flags[`${a}_tinggal`]) key = `${a}_tinggal`;
    else if (s.flags.arun_tinggal) key = `${a}_ikut`;
    else key = `${a}_ditinggal`;
    if (EPILOG[key]) notes.push(EPILOG[key]);
  }
  notes.push(EPILOG[s.flags.arsip_dibaca ? 'nadia_tahu' : 'nadia_tidak']);
  if (id !== 'sinyal_terakhir') notes.push(EPILOG[candraDead ? 'sinyal_mati' : 'sinyal_aktif']);
  s.ending = { id, variant, day: s.day, allies: party, notes };
  s.active = null;
  s.queue = [];
  pushFx('akhir');
  return s.ending;
}

/** Teks ending dengan nama sekutu yang ikut. */
export function endingText(s: GameState): { title: string; tone: string; paragraphs: string[] } | null {
  if (!s.ending) return null;
  const def = ENDINGS[s.ending.id];
  const who = names(s.ending.allies);
  const paragraphs = def.text.map((p) => p.replace(/\{sekutu\}/g, who || 'mereka'));
  if (s.ending.variant && def.variants?.[s.ending.variant]) paragraphs.push(def.variants[s.ending.variant].replace(/\{sekutu\}/g, who));
  return { title: def.title, tone: def.tone, paragraphs };
}

export interface DeathReport {
  title: string;
  text: string;
  tip: string;
  day: number;
  phase: string;
  decisions: string[];
  hints: string[];
}

export function deathReport(s: GameState): DeathReport | null {
  if (!s.dead) return null;
  const def = DEATHS[s.dead.cause];
  const hints: string[] = [];
  const c = s.dead.cause;
  if (c === 'dehidrasi' && !s.structures.penampung_hujan) hints.push('Kamu tidak pernah membangun penampung hujan di basis.');
  if (c === 'dehidrasi' && !s.structures.api_unggun) hints.push('Tanpa api unggun, air sungai tidak bisa direbus menjadi aman.');
  if (c === 'hipotermia' && !s.structures.shelter) hints.push('Kamu tidak punya shelter saat malam dingin datang.');
  if (c === 'hipotermia' && s.clothing < 40) hints.push('Pakaianmu robek. Tambal dengan kain dan serat.');
  if (c === 'kelaparan' && !s.inventory.kail && !s.inventory.jaring) hints.push('Kail dari logam dan serat membuka sumber makanan paling stabil di pulau ini.');
  if ((c === 'infeksi' || c === 'luka') && !s.knowledge.includes('ilmu_herbal')) hints.push('Sari bisa mengajarimu ramuan herbal untuk melawan infeksi.');
  if (c === 'predator' && !s.inventory.obor) hints.push('Obor adalah pilihan paling aman menghadapi hampir semua predator.');
  if (c === 'anomali') hints.push(`Kamu bertahan sampai hari ke-${SCENARIO.deadlineDay}. Jalan keluar ada tiga: perahu di Teluk Bulan, suar di Tebing Angin, atau mematikan Candra.`);
  if (s.day <= 3) hints.push('Tiga hari pertama paling berbahaya. Kelapa di pantai memberi air dan makanan sekaligus.');
  return {
    title: def?.title ?? 'Mati',
    text: def?.text ?? '',
    tip: def?.tip ?? '',
    day: s.dead.day,
    phase: s.dead.phase,
    decisions: s.dead.decisions,
    hints,
  };
}
