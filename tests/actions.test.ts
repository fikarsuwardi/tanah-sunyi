import { describe, expect, it } from 'vitest';
import { act, fresh, settle } from './helpers';
import { perform } from '../src/game/systems/actions';
import { activateNext, enqueue, resolveChoice } from '../src/game/systems/events';
import { getWarnings } from '../src/game/systems/warnings';
import { addItem, have } from '../src/game/systems/inventory';
import { ACTIONS, LOCATION_LIST, LOCATIONS } from '../src/game/systems/data';
import { isUnlocked, travelOptions } from '../src/game/systems/exploration';
import { checkConditions } from '../src/game/systems/events';
import type { GameState } from '../src/game/types';

function at(s: GameState, loc: string): void {
  s.location = loc;
  if (!s.discovered.includes(loc)) s.discovered.push(loc);
}

describe('aksi', () => {
  it('memancing dengan kail menghasilkan ikan dan mengurangi stok teluk', () => {
    let caught = 0;
    for (let i = 0; i < 10; i++) {
      const s = fresh(200 + i);
      at(s, 'teluk_bulan');
      s.weather = 'berawan';
      addItem(s, 'kail', 1);
      const before = s.pools.teluk_bulan.ikan;
      act(s, { type: 'fish' });
      caught += have(s, 'ikan');
      expect(s.pools.teluk_bulan.ikan).toBeLessThanOrEqual(before);
    }
    expect(caught).toBeGreaterThan(5);
  });

  it('berburu butuh tombak atau pisau, dan kadang berhasil', () => {
    const s = fresh();
    at(s, 'hutan_seruni');
    expect(act(s, { type: 'hunt' }).ok).toBe(false);
    let meat = 0;
    for (let i = 0; i < 12; i++) {
      const t = fresh(300 + i);
      at(t, 'hutan_seruni');
      t.weather = 'berawan';
      addItem(t, 'tombak', 1);
      act(t, { type: 'hunt' });
      meat += have(t, 'daging_mentah');
    }
    expect(meat).toBeGreaterThan(0);
  });

  it('jebakan dipasang lalu bisa diperiksa setelah setengah hari', () => {
    const s = fresh();
    at(s, 'hutan_seruni');
    addItem(s, 'perangkap', 1);
    expect(act(s, { type: 'trap' }).ok).toBe(true);
    expect(s.traps.length).toBe(1);
    expect(act(s, { type: 'trap' }).ok).toBe(false);
    s.traps[0].day -= 1;
    expect(act(s, { type: 'trap' }).ok).toBe(true);
  });

  it('api gagal di hujan deras tanpa bantuan, selalu menyala dengan belerang', () => {
    const s = fresh();
    s.structures.api_unggun = { durability: 100 };
    s.weather = 'hujan_deras';
    addItem(s, 'kayu', 2);
    addItem(s, 'belerang', 1);
    act(s, { type: 'fire' });
    expect(s.fire).toBeGreaterThan(0);
  });

  it('membersihkan diri di air tawar menaikkan kebersihan', () => {
    const s = fresh();
    at(s, 'teluk_bulan');
    s.stats.kebersihan = 20;
    act(s, { type: 'bathe' });
    expect(s.stats.kebersihan).toBeGreaterThan(50);
  });

  it('kesepuluh lokasi bisa dijangkau dengan syarat yang tersedia di pulau', () => {
    const s = fresh();
    s.knowledge.push('ilmu_jalur', 'jalur_air');
    s.flags.lorong_terbuka = 1;
    addItem(s, 'tali', 1);
    addItem(s, 'obor', 1);
    const seen = new Set<string>(['pantai_karam']);
    const queue = ['pantai_karam'];
    while (queue.length) {
      const id = queue.shift()!;
      for (const c of LOCATIONS[id].connections) {
        if (seen.has(c.to)) continue;
        if (c.requires && !checkConditions(s, c.requires)) continue;
        if (!isUnlocked(s, c.to)) continue;
        seen.add(c.to);
        queue.push(c.to);
      }
    }
    expect([...seen].sort()).toEqual(LOCATION_LIST.map((l) => l.id).sort());
  });
});

describe('masukan pemain 2 Des 2026', () => {
  it('Ambil air memberi air kotor, empat sekaligus dengan ember', () => {
    const s = fresh();
    at(s, 'teluk_bulan');
    expect(act(s, { type: 'fetch' }).ok).toBe(true);
    expect(have(s, 'air_kotor')).toBe(2);
    addItem(s, 'ember', 1);
    act(s, { type: 'fetch' });
    expect(have(s, 'air_kotor')).toBe(6);
    const p = fresh();
    expect(act(p, { type: 'fetch' }).ok).toBe(false);
  });

  it('Rebus air memakai ember untuk empat sekaligus', () => {
    const s = fresh();
    s.structures.api_unggun = { durability: 100 };
    s.fire = 3;
    addItem(s, 'air_kotor', 4);
    addItem(s, 'ember', 1);
    act(s, { type: 'craft', recipe: 'r_air_matang' });
    expect(have(s, 'air_matang')).toBeGreaterThanOrEqual(4);
  });

  it('gempa memberi tanda, letusan menutup jalan kawah, lalu abu reda', () => {
    const s = fresh();
    s.day = 12;
    s.location = 'fasilitas_candra';
    s.discovered.push('fasilitas_candra', 'kawah_abadi');
    s.unlocked.push('fasilitas_candra', 'kawah_abadi');
    enqueue(s, 'h_gempa', true);
    activateNext(s);
    resolveChoice(s, 'catat');
    expect(s.flags.gempa_kawah).toBe(1);
    expect(getWarnings(s).some((w) => w.id === 'letusan')).toBe(true);
    expect(s.scheduled.some((x) => x.event === 'e_letusan')).toBe(true);
    perform(s, { type: 'dismiss' });
    settle(s);
    enqueue(s, 'e_letusan', true);
    activateNext(s);
    expect(resolveChoice(s, 'lari')).toBe(true);
    expect(s.flags.kawah_tertutup).toBe(1);
    expect(travelOptions(s).find((o) => o.to === 'kawah_abadi')!.ok).toBe(false);
    perform(s, { type: 'dismiss' });
    settle(s);
    enqueue(s, 'e_abu_reda', true);
    activateNext(s);
    resolveChoice(s, 'ok');
    expect(s.flags.kawah_tertutup).toBeUndefined();
  });

  it('komodo dan monyet muncul sebagai encounter yang bisa diselesaikan', () => {
    for (const animal of ['komodo', 'monyet']) {
      const s = fresh();
      enqueue(s, `enc_${animal}`, true);
      activateNext(s);
      expect(s.active?.kind).toBe('encounter');
      expect(resolveChoice(s, animal === 'komodo' ? 'sembunyi' : 'lindungi')).toBe(true);
    }
  });

  it('aksi dasar lebih hemat energi', () => {
    expect(ACTIONS.kumpulkan.energy).toBeLessThanOrEqual(4);
    expect(ACTIONS.jelajah.energy).toBeLessThanOrEqual(5);
    expect(ACTIONS.ambil_air.energy).toBeLessThanOrEqual(3);
    expect(ACTIONS.istirahat.energy).toBeLessThanOrEqual(-15);
    const s = fresh();
    at(s, 'hutan_seruni');
    s.stats.energi = 50;
    s.actionsLeft = 3;
    s.randomThisPhase = 1; // tanpa event acak atau predator
    perform(s, { type: 'gather', item: 'kayu' });
    expect(s.stats.energi).toBe(46);
  });
});

describe('masukan pemain 5 Des 2026', () => {
  it('makan dan minum tidak memakai jatah aksi dan tidak memajukan waktu', () => {
    const s = fresh();
    addItem(s, 'air_matang', 4);
    addItem(s, 'ransum', 3);
    // Minum pertama memancing event cerita pembuka; selesaikan dulu agar tidak menghalangi.
    perform(s, { type: 'use', item: 'air_matang' });
    settle(s);
    s.actionsLeft = 1;
    const phase = s.phase;
    const day = s.day;
    for (let i = 0; i < 3; i++) {
      expect(perform(s, { type: 'use', item: 'air_matang' }).ok).toBe(true);
      expect(s.active).toBeNull();
      expect(perform(s, { type: 'use', item: 'ransum' }).ok).toBe(true);
    }
    expect(s.actionsLeft).toBe(1);
    expect(s.phase).toBe(phase);
    expect(s.day).toBe(day);
    expect(ACTIONS.minum.cost).toBe(0);
    expect(ACTIONS.makan.cost).toBe(0);
  });

  it('mengobati tetap memakai satu aksi', () => {
    const s = fresh();
    s.actionsLeft = 3;
    addItem(s, 'obat', 1);
    perform(s, { type: 'use', item: 'obat' });
    expect(s.actionsLeft).toBe(2);
  });
});
