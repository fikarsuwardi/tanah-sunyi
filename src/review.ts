/**
 * Review pemain (permintaan pemilik 2 Des 2026). Pemain yang pernah main bisa memberi skor 1
 * sampai 10, teks (boleh kosong), dan nama atau anonim. Review dikirim ke laporan pribadi pemilik
 * (https://laporan-game.pages.dev, proyek tersendiri) dan hanya dibaca pemilik, tidak pernah
 * ditampilkan ke publik. Satu review per perangkat: kiriman berikutnya mengganti yang lama.
 * Alamat IP tidak disimpan.
 *
 * Modul ini tanpa DOM: isi kiriman, pemetaan kode jawaban, dan review tersimpan. Formulirnya ada
 * di `src/ui/components/ReviewModal.ts`.
 */
import { version } from '../package.json';
import { ID_GAME } from './kunjungan';
import { lang, type Lang } from './i18n/lang';

export const ALAMAT_REVIEW = 'https://laporan-game.pages.dev/api/review';
/** Review terakhir yang berhasil terkirim, untuk mengisi ulang formulir. */
export const KUNCI_REVIEW = 'ts:review';
export const TEKS_MAKS = 1000;
export const NAMA_MAKS = 30;
/** Kiriman yang menggantung lebih lama dianggap gagal, supaya tombol kirim tidak terkunci. */
const BATAS_WAKTU_MS = 15000;

/** Isi formulir. `score` null berarti belum dipilih. */
export interface DraftReview {
  score: number | null;
  text: string;
  name: string;
  anonymous: boolean;
}

/** Bentuk yang diterima `POST /api/review` laporan-game. */
export interface IsiReview {
  game: string;
  device: string;
  score: number;
  text: string;
  name: string;
  anonymous: boolean;
  version: string;
  lang: Lang;
  website: string;
}

/** Yang disimpan di perangkat setelah review berhasil terkirim. */
export interface ReviewTersimpan {
  score: number;
  text: string;
  name: string;
  anonymous: boolean;
  sentAt: string;
}

/** ok: tersimpan (204). sibuk: terlalu banyak review (429). offline: tidak dikirim. gagal: sisanya. */
export type HasilKirim = 'ok' | 'sibuk' | 'gagal' | 'offline';

export function skorSah(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 10;
}

/** Potong ke `maks` satuan UTF-16 (sama dengan maxlength) tanpa membelah emoji. */
function potong(s: string, maks: number): string {
  if (s.length <= maks) return s;
  const hasil = s.slice(0, maks);
  return /[\ud800-\udbff]$/.test(hasil) ? hasil.slice(0, -1) : hasil;
}

export function rapikanTeks(s: string): string {
  return potong(s.replace(/\r\n?/g, '\n').trim(), TEKS_MAKS).trim();
}

export function rapikanNama(s: string): string {
  return potong(s.replace(/\s+/g, ' ').trim(), NAMA_MAKS).trim();
}

/**
 * Isi kiriman dari formulir, atau null bila skor belum sah. Anonim membuang nama; nama kosong
 * juga dikirim sebagai anonim. `website` adalah isi kolom jebakan bot, diteruskan apa adanya.
 */
export function isiReview(d: DraftReview, device: string, website: string): IsiReview | null {
  if (!skorSah(d.score)) return null;
  const name = d.anonymous ? '' : rapikanNama(d.name);
  return {
    game: ID_GAME,
    device,
    score: d.score,
    text: rapikanTeks(d.text),
    name,
    anonymous: d.anonymous || name === '',
    version,
    lang: lang(),
    website,
  };
}

export function hasilDariStatus(status: number): HasilKirim {
  if (status === 204) return 'ok';
  if (status === 429) return 'sibuk';
  return 'gagal';
}

type Ambil = (url: string, init: RequestInit) => Promise<Pick<Response, 'status'>>;

/**
 * Mengirim review. Teks JSON dengan Content-Type text/plain adalah permintaan sederhana: tanpa
 * preflight. Service worker tidak mencegatnya (ia hanya menangani GET ke situs sendiri).
 */
export async function kirimReview(isi: IsiReview, online: boolean, ambil: Ambil = (url, init) => fetch(url, init)): Promise<HasilKirim> {
  if (!online) return 'offline';
  const henti = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => henti?.abort(), BATAS_WAKTU_MS);
  try {
    const res = await ambil(ALAMAT_REVIEW, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(isi),
      signal: henti?.signal,
    });
    return hasilDariStatus(res.status);
  } catch {
    return 'gagal';
  } finally {
    clearTimeout(timer);
  }
}

/** Bagian Review di Menu hanya muncul setelah pemain pernah mulai main. */
export function bolehReview(p: { runs: number; adaPermainan: boolean; adaSave: boolean; adaReview: boolean }): boolean {
  return p.runs > 0 || p.adaPermainan || p.adaSave || p.adaReview;
}

type Penyimpanan = Pick<Storage, 'getItem' | 'setItem'>;

function penyimpanan(): Penyimpanan | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function reviewTersimpan(isi: IsiReview, sentAt: string): ReviewTersimpan {
  return { score: isi.score, text: isi.text, name: isi.name, anonymous: isi.anonymous, sentAt };
}

export function simpanReview(isi: IsiReview, sentAt: string, store: Penyimpanan | null = penyimpanan()): void {
  try {
    store?.setItem(KUNCI_REVIEW, JSON.stringify(reviewTersimpan(isi, sentAt)));
  } catch {
    /* penyimpanan penuh atau diblokir: abaikan */
  }
}

export function bacaReview(store: Penyimpanan | null = penyimpanan()): ReviewTersimpan | null {
  try {
    const raw = store?.getItem(KUNCI_REVIEW);
    if (!raw) return null;
    const r = JSON.parse(raw) as Partial<ReviewTersimpan> | null;
    if (!r || typeof r !== 'object' || !skorSah(r.score)) return null;
    return {
      score: r.score,
      text: typeof r.text === 'string' ? r.text : '',
      name: typeof r.name === 'string' ? r.name : '',
      anonymous: r.anonymous === true,
      sentAt: typeof r.sentAt === 'string' ? r.sentAt : '',
    };
  } catch {
    return null;
  }
}

/** Isi awal formulir: review terakhir yang terkirim, atau kosong. */
export function draftDari(r: ReviewTersimpan | null): DraftReview {
  return { score: r?.score ?? null, text: r?.text ?? '', name: r?.name ?? '', anonymous: r?.anonymous ?? false };
}
