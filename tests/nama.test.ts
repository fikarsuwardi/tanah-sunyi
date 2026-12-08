import { describe, expect, it, vi } from 'vitest';
import save170 from './fixtures/save-1.7.0.json';
import { ID_GAME } from '../src/kunjungan';
import { KEY_AUTO, KEY_MANUAL, KEY_META, loadFrom, loadMeta } from '../src/game/systems/save';
import {
  ALAMAT_NAMA,
  KUNCI_NAMA,
  NAMA_MAKS,
  bacaNama,
  hasilNamaDariStatus,
  isiNama,
  kirimNama,
  namaSah,
  rapikanNamaPanggilan,
  simpanNama,
  tandaiTerkirim,
} from '../src/nama';

const PERANGKAT = 'abcdefghij0123456789';

function gudang(awal: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(awal));
  return {
    data,
    getItem: (k: string): string | null => data.get(k) ?? null,
    setItem: (k: string, v: string): void => void data.set(k, v),
    removeItem: (k: string): void => void data.delete(k),
  };
}

const ditolak = {
  getItem: (): string | null => {
    throw new Error('ditolak');
  },
  setItem: (): void => {
    throw new Error('ditolak');
  },
};

describe('rapikanNamaPanggilan dan namaSah', () => {
  it('memangkas, merapikan spasi, dan membuang karakter kendali seperti laporan', () => {
    expect(rapikanNamaPanggilan('  Arun   Seruni  ')).toBe('Arun Seruni');
    expect(rapikanNamaPanggilan('Ab\ncd\t\u0007e')).toBe('Ab cd e');
  });

  it('memotong di 20 karakter, emoji dihitung satu', () => {
    expect(rapikanNamaPanggilan('a'.repeat(25))).toBe('a'.repeat(NAMA_MAKS));
    expect([...rapikanNamaPanggilan('😀'.repeat(22))].length).toBe(NAMA_MAKS);
  });

  it('butuh 2 sampai 20 karakter setelah dirapikan', () => {
    expect(namaSah(rapikanNamaPanggilan(''))).toBe(false);
    expect(namaSah(rapikanNamaPanggilan('  a  '))).toBe(false);
    expect(namaSah(rapikanNamaPanggilan('Al'))).toBe(true);
    expect(namaSah(rapikanNamaPanggilan('😀😀'))).toBe(true);
    expect(namaSah('a'.repeat(21))).toBe(false);
    expect(namaSah(' berspasi ')).toBe(false);
  });
});

describe('nama tersimpan', () => {
  it('nama baru tersimpan belum terkirim, lalu ditandai terkirim', () => {
    const g = gudang();
    expect(bacaNama(g)).toBeNull();
    expect(simpanNama('Rani', g)).toBe(true);
    expect(bacaNama(g)).toEqual({ name: 'Rani', sent: false });
    expect(tandaiTerkirim('Rani', g)).toBe(true);
    expect(bacaNama(g)).toEqual({ name: 'Rani', sent: true });
    expect(JSON.parse(g.data.get(KUNCI_NAMA)!)).toEqual({ v: 1, name: 'Rani', sent: true });
  });

  it('nama yang sama tetap terkirim, nama baru harus dikirim lagi', () => {
    const g = gudang();
    simpanNama('Rani', g);
    tandaiTerkirim('Rani', g);
    simpanNama('Rani', g);
    expect(bacaNama(g)?.sent).toBe(true);
    simpanNama('Dewi', g);
    expect(bacaNama(g)).toEqual({ name: 'Dewi', sent: false });
  });

  it('tidak menandai nama yang diganti selagi dikirim', () => {
    const g = gudang();
    simpanNama('Rani', g);
    simpanNama('Dewi', g);
    expect(tandaiTerkirim('Rani', g)).toBe(false);
    expect(bacaNama(g)).toEqual({ name: 'Dewi', sent: false });
  });

  it('mengabaikan data rusak, versi lain, atau nama tidak sah, dan tahan penyimpanan ditolak', () => {
    expect(bacaNama(gudang({ [KUNCI_NAMA]: '{rusak' }))).toBeNull();
    expect(bacaNama(gudang({ [KUNCI_NAMA]: JSON.stringify({ v: 2, name: 'Rani', sent: true }) }))).toBeNull();
    expect(bacaNama(gudang({ [KUNCI_NAMA]: JSON.stringify({ v: 1, name: 'R', sent: true }) }))).toBeNull();
    expect(bacaNama(gudang({ [KUNCI_NAMA]: JSON.stringify({ v: 1, name: 'Rani', sent: 'ya' }) }))).toEqual({ name: 'Rani', sent: false });
    expect(bacaNama(ditolak)).toBeNull();
    expect(simpanNama('Rani', ditolak)).toBe(false);
    expect(tandaiTerkirim('Rani', ditolak)).toBe(false);
    expect(bacaNama(null)).toBeNull();
    expect(simpanNama('Rani', null)).toBe(false);
  });
});

describe('save dari 1.7.0 (direkam dari build 1.7.0 di localhost)', () => {
  const fixture = save170 as Record<string, string>;

  it('tetap jalan persis seperti sebelumnya setelah nama diisi dan terkirim', () => {
    const g = gudang(fixture);
    const auto = loadFrom(KEY_AUTO, g);
    const manual = loadFrom(KEY_MANUAL, g);
    const meta = loadMeta(g);
    expect(auto.ok && auto.state.day).toBe(2);
    expect(manual.ok && manual.state.phase).toBe('siang');
    expect(meta.runs).toBe(1);

    // Belum ada nama: kartu akan bertanya sekali.
    expect(bacaNama(g)).toBeNull();
    simpanNama('Pemain Lama', g);
    tandaiTerkirim('Pemain Lama', g);

    // Setiap kunci yang ditulis 1.7.0 sama persis; satu-satunya kunci baru adalah nama.
    for (const [k, v] of Object.entries(fixture)) expect(g.data.get(k)).toBe(v);
    expect([...g.data.keys()].filter((k) => !(k in fixture))).toEqual([KUNCI_NAMA]);
    expect(loadFrom(KEY_AUTO, g)).toEqual(auto);
    expect(loadFrom(KEY_MANUAL, g)).toEqual(manual);
    expect(loadMeta(g)).toEqual(meta);
    expect(g.data.get(KEY_META)).toBe(fixture[KEY_META]);
  });
});

describe('kirimNama', () => {
  it('mengirim teks JSON ke laporan, jadi tanpa preflight', async () => {
    const ambil = vi.fn(async () => ({ status: 204 }));
    const isi = isiNama(PERANGKAT, 'Rani');
    expect(isi).toEqual({ game: ID_GAME, device: PERANGKAT, name: 'Rani' });
    await expect(kirimNama(isi, true, ambil)).resolves.toBe('ok');
    expect(ambil).toHaveBeenCalledTimes(1);
    const [url, init] = ambil.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ALAMAT_NAMA);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'text/plain' });
    expect(JSON.parse(String(init.body))).toEqual({ game: 'tanah-sunyi', device: PERANGKAT, name: 'Rani' });
  });

  it('tidak mencoba saat offline dan tidak pernah melempar galat', async () => {
    const jangan = vi.fn(async () => ({ status: 204 }));
    await expect(kirimNama(isiNama(PERANGKAT, 'Rani'), false, jangan)).resolves.toBe('offline');
    expect(jangan).not.toHaveBeenCalled();
    await expect(kirimNama(isiNama(PERANGKAT, 'Rani'), true, async () => ({ status: 429 }))).resolves.toBe('sibuk');
    await expect(kirimNama(isiNama(PERANGKAT, 'Rani'), true, async () => ({ status: 500 }))).resolves.toBe('gagal');
    await expect(
      kirimNama(isiNama(PERANGKAT, 'Rani'), true, async () => {
        throw new TypeError('jaringan');
      }),
    ).resolves.toBe('gagal');
  });

  it('menyerah setelah batas waktu', async () => {
    const macet = (_url: string, init: RequestInit) =>
      new Promise<{ status: number }>((_ok, gagal) => {
        init.signal?.addEventListener('abort', () => gagal(new Error('dihentikan')));
      });
    await expect(kirimNama(isiNama(PERANGKAT, 'Rani'), true, macet, 10)).resolves.toBe('gagal');
  });

  it('hanya 204 yang dihitung terkirim', () => {
    expect(hasilNamaDariStatus(204)).toBe('ok');
    expect(hasilNamaDariStatus(200)).toBe('gagal');
    expect(hasilNamaDariStatus(400)).toBe('gagal');
    expect(hasilNamaDariStatus(429)).toBe('sibuk');
  });
});
