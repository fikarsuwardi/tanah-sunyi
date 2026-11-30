import { describe, expect, it } from 'vitest';
import { fresh } from './helpers';
import { consumeItem, damage, phaseTick, actionsForEnergy, ambientTemp } from '../src/game/systems/survival';
import { getWarnings } from '../src/game/systems/warnings';
import { addItem } from '../src/game/systems/inventory';

describe('survival', () => {
  it('setiap fase menguras kenyang, hidrasi, dan kebersihan', () => {
    const s = fresh();
    const before = { ...s.stats };
    phaseTick(s);
    expect(s.stats.kenyang).toBeLessThan(before.kenyang);
    expect(s.stats.hidrasi).toBeLessThan(before.hidrasi);
    expect(s.stats.kebersihan).toBeLessThan(before.kebersihan);
  });

  it('hidrasi nol merusak kesehatan dan tercatat sebagai dehidrasi', () => {
    const s = fresh();
    s.stats.hidrasi = 0;
    const h = s.stats.kesehatan;
    phaseTick(s);
    expect(s.stats.kesehatan).toBeLessThan(h - 10);
    expect(s.damageThisPhase.dehidrasi).toBeGreaterThan(0);
  });

  it('kerusakan mematikan dari keadaan belum kritis ditahan sekali dengan peringatan', () => {
    const s = fresh();
    s.stats.kesehatan = 20;
    damage(s, 50, 'predator');
    expect(s.dead).toBeNull();
    expect(s.stats.kesehatan).toBeGreaterThan(0);
    expect(s.warnedCritical).toBe(true);
    expect(getWarnings(s).some((w) => w.id === 'sehat' && w.level === 'bahaya')).toBe(true);
    damage(s, 50, 'predator');
    expect(s.dead?.cause).toBe('predator');
  });

  it('shelter dan api membuat malam lebih hangat', () => {
    const s = fresh();
    s.phase = 'malam';
    s.weather = 'hujan_deras';
    const cold = ambientTemp(s);
    s.structures.shelter = { durability: 100 };
    s.structures.api_unggun = { durability: 100 };
    s.fire = 3;
    expect(ambientTemp(s)).toBeGreaterThan(cold + 20);
  });

  it('suhu tubuh sangat rendah menyebabkan hipotermia', () => {
    const s = fresh();
    s.stats.suhu = 15;
    s.weather = 'badai';
    s.phase = 'malam';
    phaseTick(s);
    expect(s.damageThisPhase.hipotermia).toBeGreaterThan(0);
  });

  it('energi rendah mengurangi aksi per fase', () => {
    expect(actionsForEnergy(80)).toBe(3);
    expect(actionsForEnergy(20)).toBe(2);
    expect(actionsForEnergy(5)).toBe(1);
  });

  it('pengetahuan herbal membuat beri aman', () => {
    let poisoned = 0;
    for (let i = 0; i < 40; i++) {
      const s = fresh(100 + i);
      s.knowledge.push('ilmu_herbal');
      addItem(s, 'beri', 1);
      consumeItem(s, 'beri');
      if (s.conditions.keracunan) poisoned++;
    }
    expect(poisoned).toBe(0);
  });

  it('obat menyembuhkan infeksi', () => {
    const s = fresh();
    s.conditions.infeksi = 1;
    addItem(s, 'obat', 1);
    consumeItem(s, 'obat');
    expect(s.conditions.infeksi).toBeUndefined();
  });

  it('infeksi tanpa pengobatan terus menguras kesehatan', () => {
    const s = fresh();
    s.conditions.infeksi = 1;
    const h = s.stats.kesehatan;
    phaseTick(s);
    phaseTick(s);
    expect(s.stats.kesehatan).toBeLessThan(h - 6);
  });
});
