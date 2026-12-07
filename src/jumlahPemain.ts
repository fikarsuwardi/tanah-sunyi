/**
 * Jumlah pemain di layar judul (permintaan pemilik 2 Des 2026): "Sudah dimainkan 400+ orang", dan
 * sejak 1.6.2 (7 Des 2026) juga berapa kali dimainkan: "Dimainkan 500+ orang, 900+ kali".
 * Angkanya bulat (100+, 200+ ... 900+, 1.000+, 2.000+ ...) dan dibaca dari laporan pribadi pemilik
 * (`GET https://laporan-game.pages.dev/api/pemain`, proyek tersendiri `../laporan-game`), yang
 * menghitung perangkat unik (`tonggak`) dan kunjungan (`main`). Tiap angka baru tampil mulai 100;
 * bila keduanya belum, barisnya tersembunyi. Angka terakhir disimpan di perangkat (`ts:pemain`,
 * `ts:main`) supaya langsung tampil, juga saat offline, dan tidak pernah turun.
 * Permintaan ini hanya membaca: tidak ada data perangkat yang dikirim.
 */
import { ID_GAME } from './kunjungan';
import { L, lang } from './i18n/lang';

export const ALAMAT_PEMAIN = `https://laporan-game.pages.dev/api/pemain?game=${ID_GAME}`;
export const KUNCI_PEMAIN = 'ts:pemain';
export const KUNCI_MAIN = 'ts:main';
/** Angka pertama yang ditampilkan. */
export const MULAI = 100;

/** Angka bulat dari jawaban server atau simpanan, atau 0 bila tidak sah atau belum `MULAI`. */
export function bacaTonggak(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= MULAI ? n : 0;
}

/** Kalimat di layar judul, atau kosong bila kedua angka belum `MULAI`. */
export function teksPemain(tonggak: number, main = 0): string {
  const format = (n: number) => n.toLocaleString(lang() === 'en' ? 'en-US' : 'id-ID');
  const orang = tonggak >= MULAI ? format(tonggak) : '';
  const kali = main >= MULAI ? format(main) : '';
  if (orang && kali) return L(`Dimainkan ${orang}+ orang, ${kali}+ kali`, `Played by ${orang}+ people, ${kali}+ times`);
  if (orang) return L(`Sudah dimainkan ${orang}+ orang`, `Played by ${orang}+ people`);
  if (kali) return L(`Sudah dimainkan ${kali}+ kali`, `Played ${kali}+ times`);
  return '';
}

function tersimpan(kunci: string): number {
  try {
    return bacaTonggak(localStorage.getItem(kunci));
  } catch {
    return 0;
  }
}

export function tonggakTersimpan(): number {
  return tersimpan(KUNCI_PEMAIN);
}

export function mainTersimpan(): number {
  return tersimpan(KUNCI_MAIN);
}

/** Baris untuk layar judul; tersembunyi sampai ada angka. */
export function barisPemain(): string {
  const teks = teksPemain(tonggakTersimpan(), mainTersimpan());
  return `<p class="title-pemain"${teks ? '' : ' hidden'}>${teks}</p>`;
}

/** Simpan angka baru bila lebih besar; mengembalikan angka yang berlaku. */
function simpan(kunci: string, baru: number): number {
  const lama = tersimpan(kunci);
  if (baru <= lama) return lama;
  try {
    localStorage.setItem(kunci, String(baru));
  } catch {
    // Tanpa penyimpanan, angka tetap tampil sampai halaman ditutup.
  }
  return baru;
}

let diminta = false;

/**
 * Sekali per halaman: ambil angka terbaru. Bila ada yang lebih besar dari yang tersimpan, simpan
 * dan perbarui baris di layar judul yang sedang tampil. Tidak pernah melempar galat.
 */
export function ambilJumlahPemain(): void {
  if (diminta || navigator.onLine === false) return;
  diminta = true;
  void (async () => {
    try {
      const res = await fetch(ALAMAT_PEMAIN);
      if (!res.ok) return;
      const data = (await res.json()) as { tonggak?: unknown; main?: unknown } | null;
      const pemainLama = tonggakTersimpan();
      const mainLama = mainTersimpan();
      const pemain = simpan(KUNCI_PEMAIN, bacaTonggak(data?.tonggak));
      const main = simpan(KUNCI_MAIN, bacaTonggak(data?.main));
      if (pemain === pemainLama && main === mainLama) return;
      const teks = teksPemain(pemain, main);
      for (const el of document.querySelectorAll<HTMLElement>('.title-pemain')) {
        el.textContent = teks;
        el.hidden = !teks;
      }
    } catch {
      // Angka ini hiasan: gagal berarti barisnya tetap seperti semula.
    }
  })();
}
