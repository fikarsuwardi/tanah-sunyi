/**
 * Bahasa permainan. Bahasa Indonesia adalah sumber; bahasa Inggris adalah lapisan terjemahan
 * (src/data/en/*.json untuk isi game, `L()` untuk teks di kode). Modul ini tanpa DOM.
 */
export type Lang = 'id' | 'en';

export const LANGS: readonly Lang[] = ['id', 'en'];
export const LANG_NAMES: Record<Lang, string> = { id: 'Bahasa Indonesia', en: 'English' };
export const LANG_SHORT: Record<Lang, string> = { id: 'ID', en: 'EN' };

let current: Lang = 'id';

export function lang(): Lang {
  return current;
}

export function setCurrentLang(l: Lang): void {
  current = l;
}

export function isLang(v: unknown): v is Lang {
  return v === 'id' || v === 'en';
}

/** Kunjungan pertama: bahasa browser Indonesia ("id", "id-ID", atau kode lama "in") main dalam Bahasa Indonesia, selain itu Inggris. */
export function detectLang(language: string | undefined | null): Lang {
  const code = (language ?? '').toLowerCase().split(/[-_]/)[0];
  return code === 'id' || code === 'in' ? 'id' : 'en';
}

/** Teks di kode dalam dua bahasa: L('Hari', 'Day'). */
export function L(id: string, en: string): string {
  return current === 'en' ? en : id;
}
