import { describe, expect, it } from 'vitest';
import { act, fresh } from './helpers';
import { recipeStatus } from '../src/game/systems/crafting';
import { RECIPES } from '../src/game/systems/data';
import { addItem, have } from '../src/game/systems/inventory';

describe('crafting', () => {
  it('menolak resep bila bahan kurang dan menyebut kekurangannya', () => {
    const s = fresh();
    const st = recipeStatus(s, RECIPES.r_kapak);
    expect(st.ok).toBe(false);
    expect(st.missing.join(' ')).toMatch(/Batu/);
  });

  it('membuat alat menghabiskan bahan dan satu aksi', () => {
    const s = fresh();
    addItem(s, 'batu', 2);
    addItem(s, 'kayu', 1);
    addItem(s, 'tali', 1);
    const left = s.actionsLeft;
    const r = act(s, { type: 'craft', recipe: 'r_kapak' });
    expect(r.ok).toBe(true);
    expect(have(s, 'kapak_batu')).toBe(1);
    expect(have(s, 'batu')).toBe(0);
    expect(s.durability.kapak_batu).toBeGreaterThan(0);
    expect(s.actionsLeft === left - 1 || s.phase !== 'pagi').toBe(true);
  });

  it('memasak butuh api yang menyala dan memasak beberapa sekaligus', () => {
    const s = fresh();
    addItem(s, 'ikan', 3);
    expect(recipeStatus(s, RECIPES.r_ikan_bakar).ok).toBe(false);
    s.structures.api_unggun = { durability: 100 };
    s.fire = 3;
    const st = recipeStatus(s, RECIPES.r_ikan_bakar);
    expect(st.ok).toBe(true);
    expect(st.batch).toBe(3);
    act(s, { type: 'craft', recipe: 'r_ikan_bakar' });
    expect(have(s, 'ikan_bakar')).toBe(3);
  });

  it('resep yang butuh pengetahuan terkunci sampai diajari', () => {
    const s = fresh();
    addItem(s, 'tali', 3);
    addItem(s, 'serat', 4);
    expect(recipeStatus(s, RECIPES.r_jaring).ok).toBe(false);
    s.knowledge.push('ilmu_jaring');
    expect(recipeStatus(s, RECIPES.r_jaring).ok).toBe(true);
  });

  it('shelter pertama di lokasi berkemah lain memindahkan basis', () => {
    const s = fresh();
    s.location = 'gua_kupu';
    s.discovered.push('gua_kupu');
    addItem(s, 'kayu', 6);
    addItem(s, 'serat', 4);
    addItem(s, 'kain', 1);
    const r = act(s, { type: 'craft', recipe: 'r_shelter' });
    expect(r.ok).toBe(true);
    expect(s.baseCamp).toBe('gua_kupu');
    expect(s.structures.shelter).toBeTruthy();
  });

  it('alat yang aus menjadi rusak dan bisa diperbaiki', () => {
    const s = fresh();
    addItem(s, 'kail', 1);
    s.durability.kail = 0;
    addItem(s, 'tali', 1);
    addItem(s, 'kayu', 1);
    const r = act(s, { type: 'craft', recipe: 'r_perbaiki_alat' });
    expect(r.ok).toBe(true);
    expect(s.durability.kail).toBeGreaterThan(0);
  });

  it('perbaikan perahu lebih cepat dengan ilmu Pak Mat', () => {
    const a = fresh();
    const b = fresh();
    for (const s of [a, b]) {
      s.flags.perahu_ditemukan = 1;
      s.boat = 10;
      s.location = 'teluk_bulan';
      for (const [id, n] of Object.entries({ kayu: 4, tali: 2, kain: 1, plastik: 1 })) addItem(s, id, n);
    }
    b.knowledge.push('ilmu_perahu');
    act(a, { type: 'craft', recipe: 'r_perbaiki_perahu' });
    act(b, { type: 'craft', recipe: 'r_perbaiki_perahu' });
    expect(b.boat).toBeGreaterThan(a.boat);
  });
});
