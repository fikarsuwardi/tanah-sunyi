import { describe, expect, it } from 'vitest';
import { fresh } from './helpers';
import { KEY_AUTO, loadFrom, saveTo, serialize, validate } from '../src/game/systems/save';

function memoryStore(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

describe('save', () => {
  it('ekspor lalu impor menghasilkan state yang sama', () => {
    const s = fresh();
    s.inventory.kayu = 7;
    s.flags.uji = 1;
    s.relations.sari.bond = 33;
    const r = validate(serialize(s));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.inventory.kayu).toBe(7);
      expect(r.state.flags.uji).toBe(1);
      expect(r.state.relations.sari.bond).toBe(33);
      expect(r.state.day).toBe(s.day);
    }
  });

  it('menolak file yang bukan save, versi asing, atau rusak', () => {
    expect(validate('bukan json').ok).toBe(false);
    expect(validate(JSON.stringify({ game: 'lain' })).ok).toBe(false);
    const s = fresh();
    const f = JSON.parse(serialize(s));
    f.version = 99;
    expect(validate(JSON.stringify(f)).ok).toBe(false);
    const g = JSON.parse(serialize(s));
    g.state.location = 'antah_berantah';
    expect(validate(JSON.stringify(g)).ok).toBe(false);
    const h = JSON.parse(serialize(s));
    delete h.state.stats.hidrasi;
    expect(validate(JSON.stringify(h)).ok).toBe(false);
  });

  it('membersihkan item yang tidak dikenal dan melengkapi field yang hilang', () => {
    const s = fresh();
    const f = JSON.parse(serialize(s));
    f.state.inventory.barang_aneh = 3;
    delete f.state.traps;
    const r = validate(JSON.stringify(f));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.inventory.barang_aneh).toBeUndefined();
      expect(Array.isArray(r.state.traps)).toBe(true);
    }
  });

  it('menyimpan dan memuat dari localStorage', () => {
    const store = memoryStore();
    const s = fresh();
    s.day = 9;
    expect(saveTo(KEY_AUTO, s, store)).toBe(true);
    const r = loadFrom(KEY_AUTO, store);
    expect(r.ok && r.state.day).toBe(9);
  });
});
