import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Conditions, Effects, EventDef } from '../src/game/types';
import { ACTIONS, ANIMALS, CHARACTERS, DEATHS, ENDING_LIST, EVENTS, ITEMS, KNOWLEDGE, LOCATIONS, LOCATION_LIST, QUESTS, RECIPE_LIST, WEATHER_LIST } from '../src/game/systems/data';

const SPECIAL = new Set(['_makanan', '_air']);
const problems: string[] = [];

function itemOk(id: string, where: string): void {
  if (!ITEMS[id] && !SPECIAL.has(id)) problems.push(`${where}: item ${id} tidak ada`);
}
function locOk(id: string, where: string): void {
  if (!LOCATIONS[id]) problems.push(`${where}: lokasi ${id} tidak ada`);
}
function condOk(c: Conditions | undefined, where: string): void {
  if (!c) return;
  for (const id of Object.keys(c.items ?? {})) itemOk(id, where);
  for (const id of c.noItems ?? []) itemOk(id, where);
  for (const id of c.locations ?? []) locOk(id, where);
  for (const q of Object.keys(c.quests ?? {})) if (!QUESTS[q]) problems.push(`${where}: quest ${q} tidak ada`);
  for (const k of c.knowledge ?? []) if (!KNOWLEDGE[k]) problems.push(`${where}: pengetahuan ${k} tidak ada`);
  for (const sub of c.any ?? []) condOk(sub, where);
}
function effOk(e: Effects | undefined, where: string): void {
  if (!e) return;
  for (const id of Object.keys(e.items ?? {})) itemOk(id, where);
  for (const id of Object.keys(e.storage ?? {})) itemOk(id, where);
  for (const id of e.discover ?? []) locOk(id, where);
  for (const k of e.knowledge ?? []) if (!KNOWLEDGE[k]) problems.push(`${where}: pengetahuan ${k} tidak ada`);
  for (const q of Object.keys(e.quest ?? {})) if (!QUESTS[q]) problems.push(`${where}: quest ${q} tidak ada`);
  for (const sc of e.schedule ?? []) if (!EVENTS[sc.event]) problems.push(`${where}: event terjadwal ${sc.event} tidak ada`);
  if (e.next && !EVENTS[e.next]) problems.push(`${where}: event lanjutan ${e.next} tidak ada`);
  for (const p of e.pool ?? []) {
    locOk(p.loc, where);
    itemOk(p.item, where);
  }
}

describe('data permainan', () => {
  it('punya isi minimum sesuai spesifikasi', () => {
    expect(LOCATION_LIST.length).toBeGreaterThanOrEqual(10);
    expect(WEATHER_LIST.length).toBe(7);
    expect(Object.keys(ANIMALS).length).toBeGreaterThanOrEqual(5);
    expect(ENDING_LIST.length).toBeGreaterThanOrEqual(6);
    expect(RECIPE_LIST.length).toBeGreaterThanOrEqual(17);
    for (const c of ['sari', 'pakmat', 'rendra', 'sinyal', 'nadia', 'arun']) expect(CHARACTERS[c]).toBeTruthy();
    for (const id of ['jelajah', 'kumpulkan', 'minum', 'makan', 'tidur', 'api', 'masak', 'mancing', 'berburu', 'jebakan', 'bangun', 'crafting', 'perbaiki', 'simpan', 'bicara', 'radio', 'pelarian']) expect(ACTIONS[id]).toBeTruthy();
    for (const c of ['dehidrasi', 'kelaparan', 'hipotermia', 'infeksi', 'predator', 'anomali']) expect(DEATHS[c]).toBeTruthy();
  });

  it('semua referensi antar data valid', () => {
    for (const r of RECIPE_LIST) {
      for (const id of Object.keys(r.inputs)) itemOk(id, `resep ${r.id}`);
      for (const t of r.tools ?? []) itemOk(t, `resep ${r.id}`);
      if (r.output.item) itemOk(r.output.item, `resep ${r.id}`);
      if (r.output.structure) itemOk(r.output.structure, `resep ${r.id}`);
      if (!['mana_saja', 'api', 'basis'].includes(r.station)) locOk(r.station, `resep ${r.id}`);
      if (r.knowledge && !KNOWLEDGE[r.knowledge]) problems.push(`resep ${r.id}: pengetahuan ${r.knowledge}`);
      condOk(r.requires, `resep ${r.id}`);
      effOk(r.effects, `resep ${r.id}`);
    }
    for (const l of LOCATION_LIST) {
      for (const c of l.connections) {
        locOk(c.to, `lokasi ${l.id}`);
        condOk(c.requires, `jalur ${l.id}`);
        expect(LOCATIONS[c.to].connections.some((b) => b.to === l.id), `${c.to} harus kembali ke ${l.id}`).toBe(true);
      }
      for (const r of l.resources) itemOk(r.item, `lokasi ${l.id}`);
      for (const h of l.hazards) if (!ANIMALS[h.animal]) problems.push(`lokasi ${l.id}: hewan ${h.animal}`);
      for (const e of l.explore) effOk(e.effects, `jelajah ${l.id}`);
      condOk(l.unlock, `kunci ${l.id}`);
    }
    for (const e of Object.values(EVENTS) as EventDef[]) {
      condOk(e.conditions, `event ${e.id}`);
      effOk(e.effects, `event ${e.id}`);
      expect(e.choices.length, `event ${e.id} butuh pilihan`).toBeGreaterThan(0);
      for (const c of e.choices) {
        condOk(c.requires, `pilihan ${e.id}.${c.id}`);
        for (const id of Object.keys(c.cost ?? {})) itemOk(id, `biaya ${e.id}.${c.id}`);
        effOk(c.success.effects, `hasil ${e.id}.${c.id}`);
        effOk(c.fail?.effects, `gagal ${e.id}.${c.id}`);
        if (c.check) expect(c.fail, `${e.id}.${c.id} punya peluang tapi tanpa hasil gagal`).toBeTruthy();
      }
    }
    for (const it of Object.values(ITEMS)) effOk(it.use?.effects, `item ${it.id}`);
    for (const a of Object.values(ANIMALS)) for (const t of a.tactics) for (const id of Object.keys(t.cost ?? {})) itemOk(id, `hewan ${a.id}`);
    for (const q of Object.values(QUESTS)) for (const st of q.steps) {
      condOk(st.complete, `quest ${q.id}`);
      effOk(st.effects, `quest ${q.id}`);
    }
    expect(problems).toEqual([]);
  });

  it('setiap item dipakai di suatu tempat', () => {
    const all = [readdirSync(join(__dirname, '../src/data')).filter((f) => f.endsWith('.json')).map((f) => readFileSync(join(__dirname, '../src/data', f), 'utf8')).join('\n'), readFileSync(join(__dirname, '../src/game/systems/actions.ts'), 'utf8'), readFileSync(join(__dirname, '../src/game/systems/crafting.ts'), 'utf8')].join('\n');
    for (const id of Object.keys(ITEMS)) {
      const uses = all.split(`"${id}"`).length - 1 + (all.split(`'${id}'`).length - 1);
      expect(uses, `item ${id} tidak pernah dipakai`).toBeGreaterThan(1);
    }
  });

  it('tanpa em dash, en dash, atau TODO di seluruh teks dan kode', () => {
    const roots = [join(__dirname, '../src'), join(__dirname, '../tests')];
    const bad: string[] = [];
    const walk = (dir: string): void => {
      for (const f of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, f.name);
        if (f.isDirectory()) walk(p);
        else if (/\.(ts|json|css|html)$/.test(f.name)) {
          const t = readFileSync(p, 'utf8');
          if (new RegExp(String.fromCharCode(0x2013) + '|' + String.fromCharCode(0x2014)).test(t)) bad.push(`${p}: dash`);
          if (/\bTODO\b|\bFIXME\b|lorem ipsum/i.test(t) && !p.endsWith('data.test.ts')) bad.push(`${p}: TODO`);
        }
      }
    };
    roots.forEach(walk);
    expect(bad).toEqual([]);
  });
});
