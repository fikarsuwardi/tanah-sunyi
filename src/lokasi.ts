/**
 * Lokasi kasar pemain (permintaan pemilik 8 Des 2026). Setelah pemain mulai main, kartu kecil
 * bertanya apakah game boleh tahu kira-kira lokasinya, hanya untuk statistik pemain di laporan
 * pribadi pemilik (https://laporan-game.pages.dev, proyek tersendiri). Izin lokasi browser baru
 * diminta setelah pemain menekan Boleh. Posisi dipotong ke 2 desimal (sekitar 1 km) sebelum
 * keluar dari perangkat dan dikirim sekali. Jawaban apa pun disimpan, jadi kartu tidak muncul
 * lagi. Tidak pernah di itch.io; game tidak menunggu dan semua kegagalan diabaikan.
 *
 * Modul ini tanpa DOM: isi kiriman, kapan kartu tampil, dan jawaban tersimpan. Kartunya ada di
 * `src/ui/components/KartuLokasi.ts`.
 */
import { HOST_ITCH, HOST_LIVE, ID_GAME } from './kunjungan';

export const ALAMAT_LOKASI = 'https://laporan-game.pages.dev/api/lokasi';
/** Jawaban pemain atas kartu: `boleh` atau `tidak`. */
export const KUNCI_LOKASI = 'ts:lokasi';
/** Jeda setelah pemain masuk permainan, supaya awal cerita tidak terganggu. */
export const JEDA_KARTU_MS = 15000;
/** Posisi kasar cukup; posisi sampai sehari yang lalu pun boleh. */
export const OPSI_GEO: PositionOptions = { enableHighAccuracy: false, timeout: 15000, maximumAge: 24 * 60 * 60 * 1000 };

export type JawabanLokasi = 'boleh' | 'tidak';

/** Bentuk yang diterima `POST /api/lokasi` laporan-game. */
export interface IsiLokasi {
  game: string;
  device: string;
  lat: number;
  lon: number;
  akurasi: number;
}

/** 2 desimal, sekitar 1 km. */
export function bulatkanKoordinat(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Isi kiriman untuk satu posisi, atau null bila browser memberi angka yang tidak masuk akal. */
export function isiLokasi(perangkat: string, c: Pick<GeolocationCoordinates, 'latitude' | 'longitude' | 'accuracy'>): IsiLokasi | null {
  const { latitude, longitude, accuracy } = c;
  if (![latitude, longitude, accuracy].every(Number.isFinite)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0) return null;
  return { game: ID_GAME, device: perangkat, lat: bulatkanKoordinat(latitude), lon: bulatkanKoordinat(longitude), akurasi: Math.round(accuracy) };
}

/** Kartu hanya tampil bila browser bisa mencari lokasi, tidak di itch.io, dan selama belum dijawab. */
export function bolehTanya(host: string, adaGeolokasi: boolean, jawaban: JawabanLokasi | null): boolean {
  return host !== HOST_ITCH && adaGeolokasi && jawaban === null;
}

/** Hanya situs live yang mengirim (sama dengan catatan kunjungan); di tempat lain tidak ada yang keluar. */
export function bolehKirimLokasi(host: string, debug: boolean, dev: boolean): boolean {
  return host === HOST_LIVE && !debug && !dev;
}

type Penyimpanan = Pick<Storage, 'getItem' | 'setItem'>;

function gudangBrowser(): Penyimpanan | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Jawaban perangkat ini, atau null (belum ada, rusak, atau penyimpanan ditolak). */
export function bacaJawaban(g: Penyimpanan | null = gudangBrowser()): JawabanLokasi | null {
  try {
    const v = g?.getItem(KUNCI_LOKASI);
    return v === 'boleh' || v === 'tidak' ? v : null;
  } catch {
    return null;
  }
}

/** Menyimpan jawaban. False bila perangkat menolak (kartu tetap hilang). */
export function simpanJawaban(j: JawabanLokasi, g: Penyimpanan | null = gudangBrowser()): boolean {
  try {
    if (!g) return false;
    g.setItem(KUNCI_LOKASI, j);
    return true;
  } catch {
    return false;
  }
}

type Ambil = (url: string, init: RequestInit) => Promise<unknown>;

/** Mengirim posisi sekali. Tidak pernah melempar galat; jawaban server tidak dibaca. */
export async function kirimLokasi(isi: IsiLokasi, ambil: Ambil = (url, init) => fetch(url, init)): Promise<void> {
  try {
    // String JSON sebagai text/plain menjaganya sebagai permintaan sederhana: tanpa preflight.
    await ambil(ALAMAT_LOKASI, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(isi),
      keepalive: true,
    });
  } catch {
    // Lokasi ini opsional.
  }
}
