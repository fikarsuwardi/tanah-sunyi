import { describe, expect, it, vi } from 'vitest';
import { HOST_ITCH, HOST_LIVE, ID_GAME } from '../src/kunjungan';
import {
  ALAMAT_LOKASI,
  KUNCI_LOKASI,
  OPSI_GEO,
  bacaJawaban,
  bolehKirimLokasi,
  bolehTanya,
  bulatkanKoordinat,
  isiLokasi,
  kirimLokasi,
  simpanJawaban,
} from '../src/lokasi';

const PERANGKAT = 'abcdefghij0123456789';

function gudang(): { data: Map<string, string>; getItem(k: string): string | null; setItem(k: string, v: string): void } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const ditolak = {
  getItem: (): string | null => {
    throw new Error('ditolak');
  },
  setItem: (): void => {
    throw new Error('ditolak');
  },
};

describe('isi kiriman lokasi', () => {
  it('memotong posisi ke 2 desimal dan membulatkan akurasi', () => {
    expect(isiLokasi(PERANGKAT, { latitude: -7.98123, longitude: 112.63049, accuracy: 35.6 })).toEqual({
      game: ID_GAME,
      device: PERANGKAT,
      lat: -7.98,
      lon: 112.63,
      akurasi: 36,
    });
    expect(bulatkanKoordinat(106.8456)).toBe(106.85);
  });

  it('menolak posisi yang tidak mungkin', () => {
    expect(isiLokasi(PERANGKAT, { latitude: Number.NaN, longitude: 1, accuracy: 1 })).toBeNull();
    expect(isiLokasi(PERANGKAT, { latitude: 91, longitude: 1, accuracy: 1 })).toBeNull();
    expect(isiLokasi(PERANGKAT, { latitude: 1, longitude: -181, accuracy: 1 })).toBeNull();
    expect(isiLokasi(PERANGKAT, { latitude: 1, longitude: 1, accuracy: Number.POSITIVE_INFINITY })).toBeNull();
    expect(isiLokasi(PERANGKAT, { latitude: 1, longitude: 1, accuracy: -1 })).toBeNull();
  });

  it('meminta posisi kasar, paling lama sehari', () => {
    expect(OPSI_GEO).toEqual({ enableHighAccuracy: false, timeout: 15000, maximumAge: 86400000 });
  });
});

describe('kapan kartu tampil dan posisi dikirim', () => {
  it('tampil sampai dijawab, tidak di itch.io atau tanpa geolokasi', () => {
    expect(bolehTanya(HOST_LIVE, true, null)).toBe(true);
    expect(bolehTanya('localhost', true, null)).toBe(true);
    expect(bolehTanya(HOST_ITCH, true, null)).toBe(false);
    expect(bolehTanya(HOST_LIVE, false, null)).toBe(false);
    expect(bolehTanya(HOST_LIVE, true, 'boleh')).toBe(false);
    expect(bolehTanya(HOST_LIVE, true, 'tidak')).toBe(false);
  });

  it('hanya situs live yang mengirim', () => {
    expect(bolehKirimLokasi(HOST_LIVE, false, false)).toBe(true);
    expect(bolehKirimLokasi(HOST_LIVE, true, false)).toBe(false);
    expect(bolehKirimLokasi(HOST_LIVE, false, true)).toBe(false);
    expect(bolehKirimLokasi('localhost', false, false)).toBe(false);
    expect(bolehKirimLokasi(HOST_ITCH, false, false)).toBe(false);
  });
});

describe('jawaban', () => {
  it('disimpan dan dibaca lagi', () => {
    const g = gudang();
    expect(bacaJawaban(g)).toBeNull();
    expect(simpanJawaban('tidak', g)).toBe(true);
    expect(g.data.get(KUNCI_LOKASI)).toBe('tidak');
    expect(bacaJawaban(g)).toBe('tidak');
    simpanJawaban('boleh', g);
    expect(bacaJawaban(g)).toBe('boleh');
  });

  it('mengabaikan isi lain dan tahan penyimpanan yang ditolak', () => {
    const g = gudang();
    g.data.set(KUNCI_LOKASI, 'mungkin');
    expect(bacaJawaban(g)).toBeNull();
    expect(bacaJawaban(ditolak)).toBeNull();
    expect(simpanJawaban('boleh', ditolak)).toBe(false);
    expect(simpanJawaban('boleh', null)).toBe(false);
  });
});

describe('mengirim', () => {
  it('sekali, JSON sebagai teks tanpa preflight', async () => {
    const ambil = vi.fn(async () => ({ status: 204 }));
    const isi = { game: ID_GAME, device: PERANGKAT, lat: -7.98, lon: 112.63, akurasi: 36 };
    await kirimLokasi(isi, ambil);
    expect(ambil).toHaveBeenCalledTimes(1);
    const [url, init] = ambil.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ALAMAT_LOKASI);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'text/plain' });
    expect(JSON.parse(init.body as string)).toEqual(isi);
  });

  it('tidak pernah melempar galat', async () => {
    const ambil = vi.fn(async () => {
      throw new Error('offline');
    });
    await expect(kirimLokasi({ game: ID_GAME, device: PERANGKAT, lat: 0, lon: 0, akurasi: 1 }, ambil)).resolves.toBeUndefined();
  });
});
