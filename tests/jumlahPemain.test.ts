import { afterEach, describe, expect, it } from 'vitest';
import { setCurrentLang } from '../src/i18n/lang';
import { ALAMAT_PEMAIN, bacaTonggak, teksPemain } from '../src/jumlahPemain';

afterEach(() => setCurrentLang('id'));

describe('jumlah pemain di layar judul', () => {
  it('membaca angka dari laporan pemilik lewat https', () => {
    expect(ALAMAT_PEMAIN).toBe('https://laporan-game.pages.dev/api/pemain?game=tanah-sunyi');
  });

  it('hanya angka bulat yang sah, mulai 100', () => {
    expect(bacaTonggak(400)).toBe(400);
    expect(bacaTonggak('1000')).toBe(1000);
    expect(bacaTonggak(0)).toBe(0);
    expect(bacaTonggak(99)).toBe(0);
    expect(bacaTonggak(null)).toBe(0);
    expect(bacaTonggak('')).toBe(0);
    expect(bacaTonggak('abc')).toBe(0);
    expect(bacaTonggak(450.5)).toBe(0);
  });

  it('kalimat dua bahasa dengan pemisah ribuan masing-masing', () => {
    expect(teksPemain(0)).toBe('');
    expect(teksPemain(400)).toBe('Sudah dimainkan 400+ orang');
    expect(teksPemain(2000)).toBe('Sudah dimainkan 2.000+ orang');
    setCurrentLang('en');
    expect(teksPemain(400)).toBe('Played by 400+ people');
    expect(teksPemain(2000)).toBe('Played by 2,000+ people');
  });
});
