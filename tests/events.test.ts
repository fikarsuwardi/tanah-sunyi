import { describe, expect, it } from 'vitest';
import { act, fresh, settle } from './helpers';
import { applyEffects, checkConditions, choiceAvailable, enqueue, activateNext, eventDef, resolveChoice, riskLabel, successChance } from '../src/game/systems/events';
import { newGame } from '../src/game/systems/state';
import { afterStep, perform } from '../src/game/systems/actions';
import { EVENTS } from '../src/game/systems/data';
import { addItem, have } from '../src/game/systems/inventory';

describe('event engine', () => {
  it('permainan baru dimulai dengan event pembuka', () => {
    const s = newGame(1);
    afterStep(s);
    expect(s.active?.id).toBe('e_bangun');
  });

  it('memeriksa syarat gabungan: any, flags, items, relasi', () => {
    const s = fresh();
    expect(checkConditions(s, { any: [{ flags: ['x'] }, { day: [1, 3] }] })).toBe(true);
    expect(checkConditions(s, { items: { obat: 5 } })).toBe(false);
    s.relations.sari.trust = 40;
    expect(checkConditions(s, { relation: { sari: { trust: [30, 100] } } })).toBe(true);
  });

  it('efek mengubah item, relasi, Jejak, dan memberi ringkasan', () => {
    const s = fresh();
    const out = applyEffects(s, { items: { kayu: 3 }, relation: { sari: { trust: 10 } }, jejak: { manusiawi: 2 }, discover: ['rawa_hitam'] });
    expect(have(s, 'kayu')).toBe(3);
    expect(s.relations.sari.trust).toBeGreaterThan(0);
    expect(s.jejak.manusiawi).toBe(2);
    expect(s.discovered).toContain('rawa_hitam');
    expect(out.length).toBeGreaterThanOrEqual(4);
  });

  it('pilihan dengan biaya terkunci sampai bahan ada, lalu biaya dibayar', () => {
    const s = fresh();
    s.day = 5;
    s.location = 'hutan_seruni';
    enqueue(s, 'e_temu_sari');
    activateNext(s);
    const def = eventDef('e_temu_sari')!;
    const obat = def.choices.find((c) => c.id === 'obat')!;
    s.inventory = {};
    expect(choiceAvailable(s, obat).ok).toBe(false);
    addItem(s, 'obat', 1);
    addItem(s, 'air_matang', 1);
    expect(choiceAvailable(s, obat).ok).toBe(true);
    resolveChoice(s, 'obat');
    expect(have(s, 'obat')).toBe(0);
    expect(s.allies.sari.companion).toBe(true);
    expect(s.relations.sari.trust).toBeGreaterThan(20);
  });

  it('peluang diubah menjadi label risiko manusiawi', () => {
    expect(riskLabel(0.9)).toBe('Aman');
    expect(riskLabel(0.6)).toBe('Berisiko');
    expect(riskLabel(0.3)).toBe('Berbahaya');
    const s = fresh();
    const base = successChance(s, { base: 0.5, items: { tombak: 0.2 } });
    addItem(s, 'tombak', 1);
    expect(successChance(s, { base: 0.5, items: { tombak: 0.2 } })).toBeGreaterThan(base);
  });

  it('encounter predator dibangun dari data hewan dan bisa diselesaikan', () => {
    const s = fresh();
    enqueue(s, 'enc_babi_hutan', true);
    activateNext(s);
    expect(s.active?.kind).toBe('encounter');
    expect(s.active?.emergency).toBe(true);
    const ok = resolveChoice(s, 'terima');
    expect(ok).toBe(true);
    expect(s.active?.result?.text).toBeTruthy();
    perform(s, { type: 'dismiss' });
    expect(s.active?.id).not.toBe('enc_babi_hutan');
  });

  it('event terjadwal muncul pada hari yang ditentukan', () => {
    const s = fresh();
    applyEffects(s, { schedule: [{ event: 'e_rekaman_kedua', days: 0 }] });
    expect(s.scheduled.length).toBe(1);
    const def = EVENTS.e_sari_kembali;
    expect(def.trigger).toBe('scheduled');
  });

  it('badai besar hari ke-15 mengubah peta', () => {
    const s = fresh();
    s.day = 15;
    s.phase = 'sore';
    afterStep(s);
    settle(s);
    expect(s.flags.badai_besar_lewat).toBe(1);
    expect(s.flags.lorong_terbuka).toBe(1);
    expect(s.flags['conn_hutan_seruni_tebing_angin']).toBe(2);
  });

  it('bicara dengan sekutu membuka pengetahuan', () => {
    const s = fresh();
    s.allies.sari.met = true;
    s.allies.sari.companion = true;
    s.relations.sari.trust = 30;
    const r = act(s, { type: 'talk', topic: 'd_sari_tanaman' });
    expect(r.ok).toBe(true);
    expect(s.knowledge).toContain('ilmu_herbal');
  });
});
