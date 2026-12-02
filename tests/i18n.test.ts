import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { extractText, missingText } from '../src/i18n/overlay';
import { applyLanguage, EVENTS, ITEMS, LOCATIONS, SCENARIO, ENDINGS, EPILOG, KNOWLEDGE, ACTIONS } from '../src/game/systems/data';
import { detectLang, lang } from '../src/i18n/lang';
import { newGame } from '../src/game/systems/state';
import { afterStep, perform } from '../src/game/systems/actions';
import { getWarnings } from '../src/game/systems/warnings';
import { eventDef } from '../src/game/systems/events';
import { fresh } from './helpers';

const DATA = join(__dirname, '../src/data');
const SOURCE_FILES = readdirSync(DATA).filter((f) => f.endsWith('.json'));

/** Kata yang hampir pasti menandakan teks Indonesia yang lupa diterjemahkan. */
const ID_WORDS = /\b(yang|dengan|tidak|kamu|untuk|sudah|akan|bisa|tapi|dari|ini|itu)\b/i;

function strings(x: unknown, out: string[] = []): string[] {
  if (typeof x === 'string') out.push(x);
  else if (Array.isArray(x)) x.forEach((v) => strings(v, out));
  else if (x && typeof x === 'object') Object.values(x).forEach((v) => strings(v, out));
  return out;
}

describe('dua bahasa', () => {
  afterEach(() => applyLanguage('id'));

  it('setiap teks di data punya terjemahan Inggris', () => {
    for (const f of SOURCE_FILES) {
      const src = JSON.parse(readFileSync(join(DATA, f), 'utf8'));
      const en = JSON.parse(readFileSync(join(DATA, 'en', f), 'utf8'));
      const skeleton = extractText(src, f === 'knowledge.json');
      expect(missingText(skeleton, en), f).toEqual([]);
    }
  });

  it('terjemahan Inggris tidak menyisakan kalimat Indonesia', () => {
    const left: string[] = [];
    for (const f of SOURCE_FILES) {
      const en = JSON.parse(readFileSync(join(DATA, 'en', f), 'utf8'));
      for (const t of strings(en)) {
        const hits = t.match(new RegExp(ID_WORDS.source, 'gi')) ?? [];
        if (hits.length >= 2) left.push(`${f}: ${t.slice(0, 80)}`);
      }
    }
    expect(left).toEqual([]);
  });

  it('ganti bahasa mengubah isi game di tempat dan bisa kembali', () => {
    const before = ITEMS.kayu.name;
    const ev = EVENTS.e_bangun;
    applyLanguage('en');
    expect(lang()).toBe('en');
    expect(ITEMS.kayu.name).toBe('Wood');
    expect(LOCATIONS.pantai_karam.name).toBe('Wreck Beach');
    expect(EVENTS.e_bangun).toBe(ev);
    expect(ev.title).not.toBe('Pasir Hitam');
    expect(SCENARIO.tagline).toMatch(/No one survives alone/);
    expect(ENDINGS.pulang_bersama.title).toBe('Going Home Together');
    expect(EPILOG.sari_ikut).toMatch(/Sari/);
    expect(KNOWLEDGE.kode_seruni).toMatch(/SERUNI-0/);
    expect(ACTIONS.jelajah.name).toBe('Explore');
    applyLanguage('id');
    expect(ITEMS.kayu.name).toBe(before);
    expect(ev.title).toBe('Pasir Hitam');
  });

  it('logika permainan tidak berubah karena bahasa', () => {
    applyLanguage('en');
    const id = EVENTS.e_kotak_darurat.choices.map((c) => c.success.effects?.items);
    applyLanguage('id');
    expect(EVENTS.e_kotak_darurat.choices.map((c) => c.success.effects?.items)).toEqual(id);
    expect(EVENTS.e_badai_besar.effects?.pool?.[0].loc).toBe('pantai_karam');
  });

  it('permainan berjalan penuh dalam bahasa Inggris tanpa teks Indonesia di peringatan', () => {
    applyLanguage('en');
    const s = newGame(5);
    afterStep(s);
    expect(eventDef(s.active!.id)!.title).toBe(EVENTS.e_bangun.title);
    for (let i = 0; i < 400 && !s.dead && !s.ending; i++) {
      if (s.active) perform(s, s.active.result ? { type: 'dismiss' } : { type: 'choose', choice: eventDef(s.active.id)!.choices[0].id });
      else perform(s, i % 5 === 0 ? { type: 'explore' } : s.phase === 'malam' ? { type: 'sleep' } : { type: 'rest' });
      for (const w of getWarnings(s)) expect(w.text, w.text).not.toMatch(ID_WORDS);
    }
    const recent = s.log.slice(-40).map((l) => l.text).filter((t) => ID_WORDS.test(t));
    expect(recent).toEqual([]);
  });

  it('bahasa kunjungan pertama mengikuti browser', () => {
    expect(detectLang('id-ID')).toBe('id');
    expect(detectLang('in')).toBe('id');
    expect(detectLang('en-US')).toBe('en');
    expect(detectLang(undefined)).toBe('en');
  });

  it('pesan aksi gagal ikut berbahasa Inggris', () => {
    applyLanguage('en');
    const s = fresh();
    const r = perform(s, { type: 'hunt' });
    expect(r.ok).toBe(false);
    expect(r.text).not.toMatch(ID_WORDS);
  });
});
