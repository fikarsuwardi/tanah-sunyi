/**
 * Formulir review pemain (permintaan pemilik 2 Des 2026), dibuka dari bagian Review di Menu.
 * Logika kiriman ada di `src/review.ts`; di sini hanya tampilan dan pembacaan isi formulir.
 */
import { NAMA_MAKS, TEKS_MAKS, type DraftReview, type HasilKirim } from '../../review';
import { esc } from '../dom';
import { L } from '../../i18n/lang';

/** Pesan di bawah formulir: galat skor atau hasil kiriman yang gagal. */
export type PesanReview = 'skor' | Exclude<HasilKirim, 'ok'>;

function pesanText(p: PesanReview): string {
  switch (p) {
    case 'skor':
      return L('Pilih skor 1 sampai 10.', 'Pick a score from 1 to 10.');
    case 'offline':
      return L('Kamu sedang offline. Sambungkan internet lalu coba lagi.', 'You are offline. Connect to the internet and try again.');
    case 'gagal':
      return L('Review gagal dikirim. Coba lagi nanti.', 'The review could not be sent. Try again later.');
    default:
      return L('Sedang terlalu banyak review. Coba lagi nanti.', 'Too many reviews right now. Try again later.');
  }
}

export function pesanTerkirim(): string {
  return L('Terima kasih! Review kamu sudah terkirim.', 'Thank you! Your review has been sent.');
}

export function pesanReview(p: PesanReview): string {
  return pesanText(p);
}

function kepala(): string {
  return `<div class="sub-head"><h2 id="review-title">${L('Review kamu', 'Your review')}</h2><button class="icon-btn" data-ui="review-cancel" aria-label="${L('Tutup', 'Close')}">✕</button></div>`;
}

export function renderReviewForm(d: DraftReview, sending: boolean, pesan: PesanReview | null): string {
  const skor = Array.from({ length: 10 }, (_, i) => i + 1)
    .map((n) => `<label class="score"><input type="radio" name="review-score" value="${n}" aria-label="${L('Skor', 'Score')} ${n}" ${d.score === n ? 'checked' : ''} required><span aria-hidden="true">${n}</span></label>`)
    .join('');
  // Baris baru pertama setelah <textarea> dibuang parser, jadi baris baru di awal review tetap utuh.
  return `<div class="modal-card menu review-card" role="dialog" aria-modal="true" aria-labelledby="review-title" tabindex="-1">
    ${kepala()}
    <div class="review-form" ${sending ? 'aria-busy="true"' : ''}>
      <fieldset class="score-set ${pesan === 'skor' ? 'invalid' : ''}" role="radiogroup" aria-labelledby="review-score-label" aria-required="true">
        <legend id="review-score-label">${L('Skor (1 sampai 10)', 'Score (1 to 10)')}</legend>
        <div class="score-grid">${skor}</div>
      </fieldset>
      <label class="field" for="review-text">${L('Review (boleh kosong)', 'Review (optional)')}</label>
      <textarea id="review-text" maxlength="${TEKS_MAKS}" rows="5" placeholder="${L('Apa yang kamu suka? Apa yang bisa lebih baik?', 'What did you like? What could be better?')}">
${esc(d.text)}</textarea>
      <label class="field" for="review-name">${L('Nama', 'Name')}</label>
      <input id="review-name" type="text" maxlength="${NAMA_MAKS}" autocomplete="nickname" placeholder="${L('Namamu', 'Your name')}" value="${esc(d.name)}" ${d.anonymous ? 'disabled' : ''}>
      <label class="toggle"><input id="review-anon" type="checkbox" ${d.anonymous ? 'checked' : ''}> ${L('Kirim sebagai anonim', 'Send anonymously')}</label>
      <div class="review-trap" aria-hidden="true"><input type="text" id="review-website" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"></div>
      <p class="muted small">${L('Review hanya dibaca pembuat game dan tidak ditampilkan ke publik. Kalau dikirim lagi, review lamamu diganti.', 'Only the game maker reads reviews and they are never shown publicly. Sending again replaces your old review.')}</p>
      <p id="review-msg" class="review-msg ${pesan ? 'bad' : ''}" role="status" aria-live="polite">${pesan ? esc(pesanText(pesan)) : ''}</p>
      <div class="btn-row">
        <button class="btn btn-accent" id="review-send" data-ui="review-send" ${sending ? 'disabled' : ''}>${L('Kirim review', 'Send review')}</button>
        <button class="btn btn-ghost" data-ui="review-cancel">${L('Batal', 'Cancel')}</button>
      </div>
    </div>
  </div>`;
}

export function renderReviewDone(): string {
  return `<div class="modal-card menu review-card" role="dialog" aria-modal="true" aria-labelledby="review-title" tabindex="-1">
    ${kepala()}
    <p id="review-msg" class="review-msg ok" role="status">${pesanTerkirim()}</p>
    <button class="btn btn-wide btn-accent" data-ui="review-cancel">${L('Tutup', 'Close')}</button>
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
    msg.textContent = pesan ? pesanText(pesan) : '';
    msg.classList.toggle('bad', !!pesan);
  }
}
