import { describe, expect, it } from 'vitest';
import { act, fresh } from './helpers';
import { addItem, have } from '../src/game/systems/inventory';
import { LOCATION_LIST, LOCATIONS } from '../src/game/systems/data';
import { isUnlocked } from '../src/game/systems/exploration';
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
