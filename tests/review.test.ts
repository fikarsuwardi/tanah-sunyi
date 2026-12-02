import { describe, expect, it, vi } from 'vitest';
import pkg from '../package.json';
import { ID_GAME } from '../src/kunjungan';
import {
  ALAMAT_REVIEW,
  KUNCI_REVIEW,
  NAMA_MAKS,
  TEKS_MAKS,
  bacaReview,
  bolehReview,
  draftDari,
  hasilDariStatus,
  isiReview,
  kirimReview,
  simpanReview,
  skorSah,
  type DraftReview,
} from '../src/review';

const PERANGKAT = 'abcdefghij0123456789';

function draft(p: Partial<DraftReview> = {}): DraftReview {
  return { score: 8, text: 'Seru.', name: 'Budi', anonymous: false, ...p };
}

function gudang(): { data: Map<string, string>; getItem(k: string): string | null; setItem(k: string, v: string): void } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('review pemain', () => {
  it('isi kiriman sesuai kontrak laporan-game', () => {
    const isi = isiReview(draft(), PERANGKAT, '');
    expect(isi).toEqual({
      game: ID_GAME,
      device: PERANGKAT,
      score: 8,
      text: 'Seru.',
      name: 'Budi',
      anonymous: false,
      version: pkg.version,
      lang: 'id',
      website: '',
    });
    expect(ALAMAT_REVIEW).toBe('https://laporan-game.pages.dev/api/review');
    expect(KUNCI_REVIEW).toBe('ts:review');
  });

  it('teks dan nama dirapikan dan dipotong', () => {
    const isi = isiReview(draft({ text: '  halo\r\ndunia  ', name: '  Budi   Santoso ' }), PERANGKAT, '')!;
    expect(isi.text).toBe('halo\ndunia');
    expect(isi.name).toBe('Budi Santoso');
    expect(isiReview(draft({ text: 'x'.repeat(1500) }), PERANGKAT, '')!.text).toHaveLength(TEKS_MAKS);
    expect(isiReview(draft({ name: 'n'.repeat(50) }), PERANGKAT, '')!.name).toHaveLength(NAMA_MAKS);
    // Emoji di batas potong tidak dibelah menjadi separuh pasangan surrogate.
    const emoji = isiReview(draft({ text: 'a'.repeat(TEKS_MAKS - 1) + '\u{1F600}' }), PERANGKAT, '')!.text;
    expect(emoji).toBe('a'.repeat(TEKS_MAKS - 1));
    expect(isiReview(draft({ text: '   ' }), PERANGKAT, '')!.text).toBe('');
  });

  it('anonim membuang nama, nama kosong dikirim sebagai anonim', () => {
    expect(isiReview(draft({ anonymous: true, name: 'Budi' }), PERANGKAT, '')).toMatchObject({ name: '', anonymous: true });
    expect(isiReview(draft({ name: '   ' }), PERANGKAT, '')).toMatchObject({ name: '', anonymous: true });
    expect(isiReview(draft({ name: 'Sari' }), PERANGKAT, '')).toMatchObject({ name: 'Sari', anonymous: false });
  });

  it('kolom jebakan diteruskan apa adanya', () => {
    expect(isiReview(draft(), PERANGKAT, 'http://spam.example')!.website).toBe('http://spam.example');
  });

  it('skor wajib bilangan bulat 1 sampai 10', () => {
    for (const n of [1, 5, 10]) expect(skorSah(n)).toBe(true);
    for (const n of [null, 0, 11, 5.5, NaN, '7']) expect(skorSah(n)).toBe(false);
    expect(isiReview(draft({ score: null }), PERANGKAT, '')).toBeNull();
    expect(isiReview(draft({ score: 0 }), PERANGKAT, '')).toBeNull();
    expect(isiReview(draft({ score: 11 }), PERANGKAT, '')).toBeNull();
  });

  it('kode jawaban dipetakan ke hasil', () => {
    expect(hasilDariStatus(204)).toBe('ok');
    expect(hasilDariStatus(429)).toBe('sibuk');
    for (const code of [200, 400, 403, 413, 500]) expect(hasilDariStatus(code)).toBe('gagal');
  });

  it('dikirim sebagai teks JSON lewat fetch cors, tanpa preflight', async () => {
    const isi = isiReview(draft(), PERANGKAT, '')!;
    const ambil = vi.fn(async () => ({ status: 204 }));
    expect(await kirimReview(isi, true, ambil)).toBe('ok');
    expect(ambil).toHaveBeenCalledTimes(1);
    const [url, init] = ambil.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ALAMAT_REVIEW);
    expect(init).toMatchObject({ method: 'POST', mode: 'cors', headers: { 'Content-Type': 'text/plain' } });
    expect(JSON.parse(init.body as string)).toEqual(isi);
    expect(await kirimReview(isi, true, async () => ({ status: 429 }))).toBe('sibuk');
    expect(await kirimReview(isi, true, async () => ({ status: 403 }))).toBe('gagal');
  });

  it('tidak tersambung atau offline', async () => {
    const isi = isiReview(draft(), PERANGKAT, '')!;
    expect(await kirimReview(isi, true, async () => Promise.reject(new TypeError('Failed to fetch')))).toBe('gagal');
    const ambil = vi.fn(async () => ({ status: 204 }));
    expect(await kirimReview(isi, false, ambil)).toBe('offline');
    expect(ambil).not.toHaveBeenCalled();
  });

  it('review terakhir yang terkirim disimpan dan mengisi ulang formulir', () => {
    const g = gudang();
    expect(bacaReview(g)).toBeNull();
    expect(draftDari(null)).toEqual({ score: null, text: '', name: '', anonymous: false });
    const isi = isiReview(draft({ score: 9, text: 'Bagus', name: 'Sari' }), PERANGKAT, '')!;
    simpanReview(isi, '2026-12-02T10:00:00.000Z', g);
    expect(JSON.parse(g.data.get(KUNCI_REVIEW)!)).toEqual({ score: 9, text: 'Bagus', name: 'Sari', anonymous: false, sentAt: '2026-12-02T10:00:00.000Z' });
    expect(draftDari(bacaReview(g))).toEqual({ score: 9, text: 'Bagus', name: 'Sari', anonymous: false });
  });

  it('penyimpanan rusak atau diblokir tidak membuat galat', () => {
    const g = gudang();
    g.data.set(KUNCI_REVIEW, '{bukan json');
    expect(bacaReview(g)).toBeNull();
    g.data.set(KUNCI_REVIEW, JSON.stringify({ score: 12, text: 'x' }));
    expect(bacaReview(g)).toBeNull();
    const blokir = {
      getItem(): string | null {
        throw new Error('SecurityError');
      },
      setItem(): void {
        throw new Error('QuotaExceededError');
      },
    };
    expect(bacaReview(blokir)).toBeNull();
    expect(() => simpanReview(isiReview(draft(), PERANGKAT, '')!, 'x', blokir)).not.toThrow();
    expect(bacaReview(null)).toBeNull();
  });

  it('bagian Review hanya muncul setelah pernah main', () => {
    const awal = { runs: 0, adaPermainan: false, adaSave: false, adaReview: false };
    expect(bolehReview(awal)).toBe(false);
    expect(bolehReview({ ...awal, runs: 1 })).toBe(true);
    expect(bolehReview({ ...awal, adaPermainan: true })).toBe(true);
    expect(bolehReview({ ...awal, adaSave: true })).toBe(true);
    expect(bolehReview({ ...awal, adaReview: true })).toBe(true);
  });
});
