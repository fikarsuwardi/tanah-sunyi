import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/game/types';
import { act, fresh, settle } from './helpers';
import { perform } from '../src/game/systems/actions';
import { addItem } from '../src/game/systems/inventory';
import { endingText, deathReport } from '../src/game/systems/ending';
import { ENDING_LIST } from '../src/game/systems/data';

function ally(s: GameState, id: 'sari' | 'pakmat' | 'rendra', trust = 60, bond = 50): void {
  s.allies[id].met = true;
  s.allies[id].companion = true;
  s.relations[id].trust = trust;
  s.relations[id].bond = bond;
}

function atSelat(s: GameState): void {
  s.day = 24;
  s.flags.act3 = 1;
  s.flags.act2 = 1;
  s.flags.perahu_ditemukan = 1;
  s.boat = 100;
  s.knowledge.push('ilmu_jalur');
  s.discovered.push('selat_karam');
  s.location = 'selat_karam';
  s.weather = 'berawan';
  s.flags.badai_besar_lewat = 1;
  s.flags.setelah_badai = 1;
}

function depart(s: GameState, choice: string, data?: string): string | undefined {
  const r = perform(s, { type: 'escape' });
  expect(r.ok, r.text).toBe(true);
  settle(s, [choice, ...(data ? [data] : [])]);
  return s.ending?.id;
}

describe('ending', () => {
  it('Pulang Bersama: berangkat dengan dua sekutu', () => {
    const s = fresh();
    atSelat(s);
    ally(s, 'sari');
    ally(s, 'rendra');
    s.truth = 4;
    expect(depart(s, 'semua')).toBe('pulang_bersama');
    expect(s.ending!.allies.length).toBe(2);
    expect(endingText(s)!.paragraphs.join(' ')).toMatch(/Sari/);
  });

  it('Pulang Sendiri: pergi meninggalkan sekutu setelah tahu kebenaran', () => {
    const s = fresh();
    atSelat(s);
    ally(s, 'sari');
    s.truth = 4;
    expect(depart(s, 'sendiri')).toBe('pulang_sendiri');
    expect(s.ending!.variant).toBe('ditinggal');
  });

  it('Korban Berikutnya: pergi tanpa membongkar kebenaran, Candra aktif', () => {
    const s = fresh();
    atSelat(s);
    s.truth = 1;
    expect(depart(s, 'sendiri')).toBe('korban_berikutnya');
  });

  it('Kebenaran Terbuka: membawa dan mempublikasikan data inti', () => {
    const s = fresh();
    atSelat(s);
    s.truth = 5;
    addItem(s, 'data_inti', 1);
    expect(depart(s, 'sendiri', 'publikasi')).toBe('kebenaran_terbuka');
  });

  it('Pulau yang Dilindungi: Candra mati, Sari dan Pak Mat memilih tinggal', () => {
    const s = fresh();
    atSelat(s);
    ally(s, 'sari');
    ally(s, 'pakmat');
    s.candra = 'mati';
    s.flags.sari_ingin_tinggal = 1;
    s.flags.pakmat_ingin_tinggal = 1;
    expect(depart(s, 'tinggal')).toBe('pulau_dilindungi');
    expect(s.ending!.variant).toBe('arun_tinggal');
  });

  it('Sinyal Terakhir: berkorban di inti Candra', () => {
    const s = fresh();
    s.day = 25;
    s.flags.act3 = 1;
    s.flags.act2 = 1;
    s.candra = 'aktif';
    s.flags.pintu_inti = 1;
    s.flags.lihat_aktif = 1;
    s.flags.badai_besar_lewat = 1;
    s.flags.setelah_badai = 1;
    s.discovered.push('kawah_abadi');
    s.location = 'kawah_abadi';
    addItem(s, 'kunci_akses', 1);
    perform(s, { type: 'escape' });
    settle(s, ['korban']);
    expect(s.ending?.id).toBe('sinyal_terakhir');
  });

  it('Dua Orang di Laut: berangkat dengan tepat satu sekutu', () => {
    const s = fresh();
    atSelat(s);
    ally(s, 'pakmat');
    s.truth = 3;
    expect(depart(s, 'semua')).toBe('berdua');
  });

  it('mematikan Candra dari ruang kendali, lalu suar langsung memanggil penyelamat', () => {
    const s = fresh();
    s.day = 24;
    s.flags.act3 = 1;
    s.flags.act2 = 1;
    s.candra = 'aktif';
    s.flags.ruang_kendali = 1;
    s.flags.masuk_candra = 1;
    s.flags.lihat_aktif = 1;
    s.flags.arsip_ditemukan = 1;
    s.flags.analisis_sari = 1;
    s.flags.badai_besar_lewat = 1;
    s.flags.setelah_badai = 1;
    s.knowledge.push('kode_seruni');
    s.location = 'fasilitas_candra';
    s.unlocked.push('fasilitas_candra');
    addItem(s, 'kunci_akses', 1);
    perform(s, { type: 'escape' });
    settle(s, ['matikan']);
    expect(s.candra).toBe('mati');
    expect(s.sinyalOn).toBe(false);
    s.location = 'tebing_angin';
    s.structures.sinyal_darurat = { durability: 100 };
    perform(s, { type: 'escape' });
    settle(s, ['langsung']);
    expect(s.rescueDay).toBe(s.day + 2);
  });

  it('badai anomali di akhir hari ke-30 membunuh bila Candra masih menyala', () => {
    const s = fresh();
    s.day = 30;
    s.phase = 'malam';
    s.flags.act3 = 1;
    s.flags.act2 = 1;
    s.flags.badai_besar_lewat = 1;
    s.flags.setelah_badai = 1;
    s.candra = 'aktif';
    act(s, { type: 'sleep' });
    expect(s.dead?.cause).toBe('anomali');
    const rep = deathReport(s)!;
    expect(rep.title).toBeTruthy();
    expect(rep.tip.length).toBeGreaterThan(20);
    expect(rep.hints.length).toBeGreaterThan(0);
  });

  it('setiap ending di data punya teks dan cara mencapainya', () => {
    for (const e of ENDING_LIST) {
      expect(e.text.length).toBeGreaterThanOrEqual(3);
      expect(e.howTo.length).toBeGreaterThan(10);
    }
  });
});
