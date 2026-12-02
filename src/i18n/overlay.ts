/**
 * Lapisan terjemahan untuk data JSON. File di src/data/en/ punya bentuk yang sama dengan sumbernya,
 * tetapi hanya berisi teks yang diterjemahkan. Larik objek ber-`id` ditulis sebagai objek dengan
 * kunci id supaya urutan tidak penting. `extractText` membuat kerangka itu dari sumber (dipakai alat
 * dan test), `applyText` menimpa teks sumber dengan terjemahan.
 */

/** Kunci yang nilainya teks untuk pemain. */
const TEXT_KEYS = new Set([
  'name',
  'short',
  'desc',
  'descNight',
  'title',
  'text',
  'hint',
  'requireHint',
  'lockedText',
  'knowledgeHint',
  'requiresHint',
  'risk',
  'topic',
  'tagline',
  'premise',
  'intro',
  'help',
  'tone',
  'howTo',
  'tip',
  'values',
  'allyBenefit',
  'role',
  'skills',
  'log',
  'decision',
  'pool',
]);

/** Wadah yang semua isinya teks (peta kata). */
const TEXT_MAPS = new Set(['variants', 'epilog']);

/** Label risiko dipakai logika, diterjemahkan saat tampil saja. */
const RISK_LABELS = new Set(['Aman', 'Berisiko', 'Berbahaya']);

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

function isObj(v: unknown): v is Record<string, Json> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function hasIds(arr: Json[]): boolean {
  return arr.length > 0 && arr.every((x) => isObj(x) && typeof x.id === 'string');
}

/** Ambil semua teks pemain dari data sumber, dengan bentuk yang sama. `allText` untuk peta teks (knowledge). */
export function extractText(src: Json, allText = false, key = ''): Json | undefined {
  if (typeof src === 'string') {
    if (!allText) return undefined;
    if (key === 'risk' && RISK_LABELS.has(src)) return undefined;
    return src;
  }
  if (Array.isArray(src)) {
    if (hasIds(src)) {
      const out: Record<string, Json> = {};
      for (const el of src as Record<string, Json>[]) {
        const t = extractText(el, false);
        if (t !== undefined) out[el.id as string] = t;
      }
      return Object.keys(out).length ? out : undefined;
    }
    const out = src.map((el) => extractText(el, allText, key) ?? null);
    return out.some((x) => x !== null) ? out : undefined;
  }
  if (isObj(src)) {
    const out: Record<string, Json> = {};
    for (const [k, v] of Object.entries(src)) {
      if (k === 'id') continue;
      // `pool` di efek berisi id lokasi dan item, bukan teks.
      const textKey = TEXT_KEYS.has(k) && !(k === 'pool' && Array.isArray(v) && v.some((x) => typeof x !== 'string'));
      const t = extractText(v, allText || textKey || TEXT_MAPS.has(k), k);
      if (t !== undefined) out[k] = t;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return undefined;
}

/** Salinan sumber dengan teks diganti terjemahan bila ada. Data non-teks tidak pernah diubah. */
export function applyText<T>(src: T, tr: unknown): T {
  if (tr === undefined || tr === null) return src;
  if (typeof src === 'string') return (typeof tr === 'string' && tr ? tr : src) as T;
  if (Array.isArray(src)) {
    if (hasIds(src as Json[]) && isObj(tr)) return src.map((el) => applyText(el, (tr as Record<string, unknown>)[(el as { id: string }).id])) as T;
    if (Array.isArray(tr)) return src.map((el, i) => applyText(el, tr[i])) as T;
    return src;
  }
  if (isObj(src) && isObj(tr)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(src)) out[k] = k === 'id' ? v : applyText(v, tr[k]);
    return out as T;
  }
  return src;
}

/** Daftar jalur teks yang belum diterjemahkan (untuk test kelengkapan). */
export function missingText(skeleton: Json | undefined, tr: unknown, path = ''): string[] {
  if (skeleton === undefined || skeleton === null) return [];
  if (typeof skeleton === 'string') return typeof tr === 'string' && tr.trim() ? [] : [path];
  if (Array.isArray(skeleton)) return skeleton.flatMap((el, i) => missingText(el, Array.isArray(tr) ? tr[i] : undefined, `${path}[${i}]`));
  if (isObj(skeleton)) return Object.entries(skeleton).flatMap(([k, v]) => missingText(v, isObj(tr) ? tr[k] : undefined, path ? `${path}.${k}` : k));
  return [];
}
