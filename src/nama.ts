/**
 * Nama panggilan pemain (permintaan pemilik 8 Des 2026: "tambahkan kolom nama panggilan yg wajib,
 * tapi pastikan tidak merusak progress yg lagi main"). Sebelum masuk permainan (Permainan baru,
 * New Game+, Lanjutkan, Muat save manual, Impor save) game meminta nama panggilan 2 sampai 20
 * karakter sekali per perangkat (kartunya `src/ui/components/KartuNama.ts`); bisa diubah di Menu.
 * Ini bukan akun: tanpa kata sandi, tanpa login. Nama dikirim ke laporan pribadi pemilik
 * (https://laporan-game.pages.dev, proyek sendiri) dengan id perangkat yang sama dengan catatan
 * kunjungan (`ts:perangkat`), dan hanya pemilik yang membacanya.
 *
 * Nama disimpan di kuncinya sendiri (`ts:nama`). Save (`tanah-sunyi:auto`, `tanah-sunyi:manual`),
 * meta dan pengaturan tidak disentuh sama sekali, jadi save dari sebelum ada nama tetap jalan
 * persis seperti sebelumnya.
 *
 * Murni: tanpa DOM. Kiriman lewat `ambil` yang diberikan dan penyimpanan lewat `Penyimpanan`,
 * jadi tes bisa memakai miliknya sendiri.
 */
import { ID_GAME } from './kunjungan';

export const ALAMAT_NAMA = 'https://laporan-game.pages.dev/api/nama';
/** `{ v, name, sent }`: nama panggilan dan apakah laporan sudah menerimanya. */
export const KUNCI_NAMA = 'ts:nama';
export const VERSI_NAMA = 1;
/** Panjang dalam karakter (emoji dihitung satu), sama dengan batas di laporan. */
export const NAMA_MIN = 2;
export const NAMA_MAKS = 20;
/** Kiriman yang belum dijawab sampai sini dianggap gagal; dicoba lagi saat halaman dibuka lagi. */
export const BATAS_WAKTU_MS = 15000;

export interface NamaTersimpan {
  name: string;
  /** True setelah laporan menjawab 204 untuk nama ini. */
  sent: boolean;
}

/** Isi yang diharapkan `POST /api/nama` di laporan-game. */
export interface IsiNama {
  game: string;
  device: string;
  name: string;
}

export type HasilNama = 'ok' | 'sibuk' | 'gagal' | 'offline';

/**
 * Ketikan pemain dirapikan seperti laporan merapikannya: karakter kendali dibuang, spasi beruntun
 * jadi satu, dipangkas, lalu dipotong `NAMA_MAKS` karakter.
 */
export function rapikanNamaPanggilan(s: string): string {
  const rapi = s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return [...rapi].slice(0, NAMA_MAKS).join('').trim();
}

/** True untuk nama yang sudah dirapikan dan diterima laporan. */
export function namaSah(nama: string): boolean {
  const panjang = [...nama].length;
  return panjang >= NAMA_MIN && panjang <= NAMA_MAKS && rapikanNamaPanggilan(nama) === nama;
}

export function isiNama(perangkat: string, nama: string): IsiNama {
  return { game: ID_GAME, device: perangkat, name: nama };
}

type Penyimpanan = Pick<Storage, 'getItem' | 'setItem'>;

function gudangBrowser(): Penyimpanan | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Nama di perangkat ini, atau null (belum ada, rusak, atau penyimpanan ditolak). */
export function bacaNama(g: Penyimpanan | null = gudangBrowser()): NamaTersimpan | null {
  try {
    const raw = g?.getItem(KUNCI_NAMA);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<Record<keyof NamaTersimpan | 'v', unknown>> | null;
    if (!d || typeof d !== 'object' || d.v !== VERSI_NAMA) return null;
    if (typeof d.name !== 'string' || !namaSah(d.name)) return null;
    return { name: d.name, sent: d.sent === true };
  } catch {
    return null;
  }
}

function tulis(n: NamaTersimpan, g: Penyimpanan | null): boolean {
  try {
    if (!g) return false;
    g.setItem(KUNCI_NAMA, JSON.stringify({ v: VERSI_NAMA, ...n }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Menyimpan nama baru atau yang diganti, belum terkirim. Nama yang sama lagi tetap terkirim.
 * False bila perangkat menolak (permainan tetap jalan; halaman berikutnya bertanya lagi).
 */
export function simpanNama(nama: string, g: Penyimpanan | null = gudangBrowser()): boolean {
  const lama = bacaNama(g);
  return tulis({ name: nama, sent: lama?.name === nama && lama.sent }, g);
}

/** Menandai `nama` terkirim, kecuali pemain sudah menggantinya selagi dikirim. */
export function tandaiTerkirim(nama: string, g: Penyimpanan | null = gudangBrowser()): boolean {
  const kini = bacaNama(g);
  if (!kini || kini.name !== nama) return false;
  return kini.sent || tulis({ name: nama, sent: true }, g);
}

export function hasilNamaDariStatus(status: number): HasilNama {
  if (status === 204) return 'ok';
  if (status === 429) return 'sibuk';
  return 'gagal';
}

type Ambil = (url: string, init: RequestInit) => Promise<Pick<Response, 'status'>>;

/**
 * Mengirim nama. Teks JSON dengan Content-Type text/plain adalah permintaan sederhana: tanpa
 * preflight. Tidak pernah melempar galat; offline tidak mencoba sama sekali.
 */
export async function kirimNama(isi: IsiNama, online: boolean, ambil: Ambil = (url, init) => fetch(url, init), batas = BATAS_WAKTU_MS): Promise<HasilNama> {
  if (!online) return 'offline';
  const henti = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => henti?.abort(), batas);
  try {
    const res = await ambil(ALAMAT_NAMA, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(isi),
      signal: henti?.signal,
    });
    return hasilNamaDariStatus(res.status);
  } catch {
    return 'gagal';
  } finally {
    clearTimeout(timer);
  }
}
