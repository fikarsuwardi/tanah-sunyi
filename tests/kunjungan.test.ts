import { describe, expect, it } from 'vitest';
import pkg from '../package.json';
import { ALAMAT_KIRIM, HOST_ITCH, HOST_LIVE, ID_GAME, bolehKirim, idAcak, isiKunjungan } from '../src/kunjungan';

describe('catatan kunjungan', () => {
  it('hanya dikirim dari situs live, saat online, di luar debug dan server pengembangan', () => {
    expect(bolehKirim(HOST_LIVE, true, false, false)).toBe(true);
    expect(bolehKirim('localhost', true, false, false)).toBe(false);
    expect(bolehKirim(`abc123.${HOST_LIVE}`, true, false, false)).toBe(false);
    expect(bolehKirim(HOST_LIVE, false, false, false)).toBe(false);
    expect(bolehKirim(HOST_LIVE, true, true, false)).toBe(false);
    expect(bolehKirim(HOST_LIVE, true, false, true)).toBe(false);
  });

  it('juga mengirim dari salinan itch.io, tidak dari host itch lain', () => {
    expect(HOST_ITCH).toBe('html-classic.itch.zone');
    expect(bolehKirim(HOST_ITCH, true, false, false)).toBe(true);
    expect(bolehKirim(HOST_ITCH, true, true, false)).toBe(false);
    expect(bolehKirim('img.itch.zone', true, false, false)).toBe(false);
  });

  it('dikirim ke laporan pemilik lewat https', () => {
    expect(ALAMAT_KIRIM).toBe('https://laporan-game.pages.dev/api/visit');
  });

  it('id perangkat sesuai yang diterima laporan', () => {
    expect(idAcak()).toMatch(/^[a-z0-9]{20}$/);
    expect(idAcak(() => 0)).toBe('a'.repeat(20));
  });

  it('isi catatan tanpa data pribadi selain perangkat', () => {
    const isi = isiKunjungan(
      {
        navigator: { userAgent: 'UA', platform: 'Linux armv81', language: 'id-ID', maxTouchPoints: 5 },
        screen: { width: 412, height: 915 },
        window: { innerWidth: 412, innerHeight: 800 },
        timeZone: 'Asia/Jakarta',
      },
      'abcdefghij0123456789',
      { model: 'SM-A556E', platformVersion: '14.0.0' },
    );
    expect(isi).toMatchObject({
      game: ID_GAME,
      device: 'abcdefghij0123456789',
      version: pkg.version,
      model: 'SM-A556E',
      osVersion: '14.0.0',
      touch: 5,
      cores: null,
    });
    expect(Object.keys(isi)).not.toContain('ip');
    expect(JSON.stringify(isi).length).toBeLessThan(4096);
  });
});
