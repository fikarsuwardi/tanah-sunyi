import { afterEach, describe, expect, it } from 'vitest';
import { setCurrentLang } from '../src/i18n/lang';
import { ALAMAT_PEMAIN, KUNCI_MAIN, KUNCI_PEMAIN, bacaTonggak, teksPemain } from '../src/jumlahPemain';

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

  it('dengan berapa kali dimainkan: tiap angka hanya tampil mulai 100', () => {
    expect(teksPemain(500, 2000)).toBe('Dimainkan 500+ orang, 2.000+ kali');
    expect(teksPemain(500, 99)).toBe('Sudah dimainkan 500+ orang');
    expect(teksPemain(0, 900)).toBe('Sudah dimainkan 900+ kali');
    expect(teksPemain(99, 99)).toBe('');
    setCurrentLang('en');
    expect(teksPemain(500, 2000)).toBe('Played by 500+ people, 2,000+ times');
    expect(teksPemain(500, 0)).toBe('Played by 500+ people');
    expect(teksPemain(0, 900)).toBe('Played 900+ times');
  });

  it('kunci simpanan terpisah untuk pemain dan kali dimainkan', () => {
    expect(KUNCI_PEMAIN).toBe('ts:pemain');
    expect(KUNCI_MAIN).toBe('ts:main');
  });
});
