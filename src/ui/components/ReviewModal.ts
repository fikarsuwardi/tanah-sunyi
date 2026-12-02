/**
 * Formulir review pemain (permintaan pemilik 2 Des 2026), dibuka dari bagian Review di Menu.
 * Logika kiriman ada di `src/review.ts`; di sini hanya tampilan dan pembacaan isi formulir.
 */
import { NAMA_MAKS, TEKS_MAKS, type DraftReview, type HasilKirim } from '../../review';
import { esc } from '../dom';

/** Pesan di bawah formulir: galat skor atau hasil kiriman yang gagal. */
export type PesanReview = 'skor' | Exclude<HasilKirim, 'ok'>;

const PESAN: Record<PesanReview, string> = {
  skor: 'Pilih skor 1 sampai 10.',
  offline: 'Kamu sedang offline. Sambungkan internet lalu coba lagi.',
  gagal: 'Review gagal dikirim. Coba lagi nanti.',
  sibuk: 'Sedang terlalu banyak review. Coba lagi nanti.',
};

export const PESAN_TERKIRIM = 'Terima kasih! Review kamu sudah terkirim.';

export function pesanReview(p: PesanReview): string {
  return PESAN[p];
}

function kepala(): string {
  return `<div class="sub-head"><h2 id="review-title">Review kamu</h2><button class="icon-btn" data-ui="review-cancel" aria-label="Tutup">✕</button></div>`;
}

export function renderReviewForm(d: DraftReview, sending: boolean, pesan: PesanReview | null): string {
  const skor = Array.from({ length: 10 }, (_, i) => i + 1)
    .map((n) => `<label class="score"><input type="radio" name="review-score" value="${n}" aria-label="Skor ${n}" ${d.score === n ? 'checked' : ''} required><span aria-hidden="true">${n}</span></label>`)
    .join('');
  // Baris baru pertama setelah <textarea> dibuang parser, jadi baris baru di awal review tetap utuh.
  return `<div class="modal-card menu review-card" role="dialog" aria-modal="true" aria-labelledby="review-title" tabindex="-1">
    ${kepala()}
    <div class="review-form" ${sending ? 'aria-busy="true"' : ''}>
      <fieldset class="score-set ${pesan === 'skor' ? 'invalid' : ''}" role="radiogroup" aria-labelledby="review-score-label" aria-required="true">
        <legend id="review-score-label">Skor (1 sampai 10)</legend>
        <div class="score-grid">${skor}</div>
      </fieldset>
      <label class="field" for="review-text">Review (boleh kosong)</label>
      <textarea id="review-text" maxlength="${TEKS_MAKS}" rows="5" placeholder="Apa yang kamu suka? Apa yang bisa lebih baik?">
${esc(d.text)}</textarea>
      <label class="field" for="review-name">Nama</label>
      <input id="review-name" type="text" maxlength="${NAMA_MAKS}" autocomplete="nickname" placeholder="Namamu" value="${esc(d.name)}" ${d.anonymous ? 'disabled' : ''}>
      <label class="toggle"><input id="review-anon" type="checkbox" ${d.anonymous ? 'checked' : ''}> Kirim sebagai anonim</label>
      <div class="review-trap" aria-hidden="true"><input type="text" id="review-website" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"></div>
      <p class="muted small">Review hanya dibaca pembuat game dan tidak ditampilkan ke publik. Kalau dikirim lagi, review lamamu diganti.</p>
      <p id="review-msg" class="review-msg ${pesan ? 'bad' : ''}" role="status" aria-live="polite">${pesan ? esc(PESAN[pesan]) : ''}</p>
      <div class="btn-row">
        <button class="btn btn-accent" id="review-send" data-ui="review-send" ${sending ? 'disabled' : ''}>Kirim review</button>
        <button class="btn btn-ghost" data-ui="review-cancel">Batal</button>
      </div>
    </div>
  </div>`;
}

export function renderReviewDone(): string {
  return `<div class="modal-card menu review-card" role="dialog" aria-modal="true" aria-labelledby="review-title" tabindex="-1">
    ${kepala()}
    <p id="review-msg" class="review-msg ok" role="status">${PESAN_TERKIRIM}</p>
    <button class="btn btn-wide btn-accent" data-ui="review-cancel">Tutup</button>
  </div>`;
}

/**
 * Isi formulir yang sedang terbuka, plus kolom jebakan bot. Null bila formulir tidak ada. Sekalian
 * menonaktifkan kolom nama saat anonim dicentang dan menghapus tanda galat skor setelah skor dipilih.
 */
export function readReviewForm(root: ParentNode): { draft: DraftReview; website: string } | null {
  const form = root.querySelector<HTMLElement>('#modal .review-form');
  if (!form) return null;
  const skor = form.querySelector<HTMLInputElement>('input[name="review-score"]:checked');
  const nama = form.querySelector<HTMLInputElement>('#review-name');
  const anon = !!form.querySelector<HTMLInputElement>('#review-anon')?.checked;
  if (nama) nama.disabled = anon;
  if (skor) form.querySelector('.score-set')?.classList.remove('invalid');
  return {
    draft: {
      score: skor ? Number(skor.value) : null,
      text: form.querySelector<HTMLTextAreaElement>('#review-text')?.value ?? '',
      name: nama?.value ?? '',
      anonymous: anon,
    },
    website: form.querySelector<HTMLInputElement>('#review-website')?.value ?? '',
  };
}

/** Memperbarui status kirim dan pesan tanpa menggambar ulang, supaya ketikan dan fokus tetap. */
export function syncReviewForm(root: ParentNode, sending: boolean, pesan: PesanReview | null): void {
  const form = root.querySelector<HTMLElement>('#modal .review-form');
  if (!form) return;
  if (sending) form.setAttribute('aria-busy', 'true');
  else form.removeAttribute('aria-busy');
  const tombol = form.querySelector<HTMLButtonElement>('#review-send');
  if (tombol) tombol.disabled = sending;
  form.querySelector('.score-set')?.classList.toggle('invalid', pesan === 'skor');
  const msg = form.querySelector<HTMLElement>('#review-msg');
  if (msg) {
    msg.textContent = pesan ? PESAN[pesan] : '';
    msg.classList.toggle('bad', !!pesan);
  }
}
