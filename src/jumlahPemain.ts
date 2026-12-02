/**
 * Jumlah pemain di layar judul (permintaan pemilik 2 Des 2026): "Sudah dimainkan 400+ orang".
 * Angkanya bulat (100+, 200+ ... 900+, 1.000+, 2.000+ ...) dan dibaca dari laporan pribadi pemilik
 * (`GET https://laporan-game.pages.dev/api/pemain`, proyek tersendiri `../laporan-game`), yang
 * menghitung perangkat unik. Di bawah 100 pemain barisnya tersembunyi. Angka terakhir disimpan di
 * perangkat (`ts:pemain`) supaya langsung tampil, juga saat offline, dan tidak pernah turun.
 * Permintaan ini hanya membaca: tidak ada data perangkat yang dikirim.
 */
import { ID_GAME } from './kunjungan';
import { L, lang } from './i18n/lang';

export const ALAMAT_PEMAIN = `https://laporan-game.pages.dev/api/pemain?game=${ID_GAME}`;
export const KUNCI_PEMAIN = 'ts:pemain';
/** Angka pertama yang ditampilkan. */
export const MULAI = 100;

/** Angka bulat dari jawaban server atau simpanan, atau 0 bila tidak sah atau belum `MULAI`. */
export function bacaTonggak(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= MULAI ? n : 0;
}

/** Kalimat di layar judul, atau kosong bila belum `MULAI`. */
export function teksPemain(tonggak: number): string {
  if (tonggak < MULAI) return '';
  const angka = tonggak.toLocaleString(lang() === 'en' ? 'en-US' : 'id-ID');
  return L(`Sudah dimainkan ${angka}+ orang`, `Played by ${angka}+ people`);
}

export function tonggakTersimpan(): number {
  try {
    return bacaTonggak(localStorage.getItem(KUNCI_PEMAIN));
  } catch {
    return 0;
  }
}

/** Baris untuk layar judul; tersembunyi sampai ada angka. */
export function barisPemain(): string {
  const teks = teksPemain(tonggakTersimpan());
  return `<p class="title-pemain"${teks ? '' : ' hidden'}>${teks}</p>`;
}

let diminta = false;

/**
 * Sekali per halaman: ambil angka terbaru. Bila lebih besar dari yang tersimpan, simpan dan
 * perbarui baris di layar judul yang sedang tampil. Tidak pernah melempar galat.
 */
export function ambilJumlahPemain(): void {
  if (diminta || navigator.onLine === false) return;
  diminta = true;
  void (async () => {
    try {
      const res = await fetch(ALAMAT_PEMAIN);
      if (!res.ok) return;
      const n = bacaTonggak(((await res.json()) as { tonggak?: unknown } | null)?.tonggak);
      if (n <= tonggakTersimpan()) return;
      try {
        localStorage.setItem(KUNCI_PEMAIN, String(n));
      } catch {
        // Tanpa penyimpanan, angka tetap tampil sampai halaman ditutup.
      }
      for (const el of document.querySelectorAll<HTMLElement>('.title-pemain')) {
        el.textContent = teksPemain(n);
        el.hidden = false;
      }
    } catch {
      // Angka ini hiasan: gagal berarti barisnya tetap seperti semula.
    }
  })();
}
