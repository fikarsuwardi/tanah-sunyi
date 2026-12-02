/** Layar ending: teks ending, nasib setiap karakter, dan galeri ending yang sudah terbuka. */
import type { GameState } from '../../game/types';
import { ENDING_LIST } from '../../game/systems/data';
import { endingNotes, endingText } from '../../game/systems/ending';
import { jejakName } from '../../game/systems/events';
import { L } from '../../i18n/lang';
import { dominantJejak } from '../../game/systems/relationship';
import type { Meta } from '../../game/systems/save';
import { esc } from '../dom';

export function endingGallery(meta: Meta): string {
  return `<div class="gallery">${ENDING_LIST.map((e) => {
    const open = meta.endings.includes(e.id);
    return `<div class="g-item ${open ? 'open' : ''}"><b>${open ? esc(e.title) : '???'}</b><span class="muted small">${open ? esc(e.tone) : esc(e.howTo)}</span></div>`;
  }).join('')}</div>`;
}

export function renderVictory(s: GameState, meta: Meta): string {
  const t = endingText(s)!;
  const j = dominantJejak(s);
  return `<div class="screen win">
    <div class="screen-card">
      <div class="eyebrow">Ending ${ENDING_LIST.findIndex((e) => e.id === s.ending!.id) + 1} ${L('dari', 'of')} ${ENDING_LIST.length} · ${esc(t.tone)}</div>
      <h1>${esc(t.title)}</h1>
      ${t.paragraphs.map((p) => `<p class="lead">${esc(p)}</p>`).join('')}
      <h4>${L('Setelahnya', 'Afterwards')}</h4>
      <ul>${endingNotes(s).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
      <p class="muted">${L(`Hari ke-${s.ending!.day}. Kebenaran yang terungkap: ${s.truth} potong.`, `Day ${s.ending!.day}. Truth uncovered: ${s.truth} pieces.`)} ${j ? `${L('Jejak terkuat', 'Strongest Mark')}: ${jejakName(j)}.` : ''}</p>
      <h4>${L('Ending yang sudah kamu temukan', 'Endings you have found')} (${meta.endings.length}/${ENDING_LIST.length})</h4>
      ${endingGallery(meta)}
      <div class="screen-btns">
        <button class="btn btn-accent" data-ui="new-game">${L('Main lagi', 'Play again')}</button>
        <button class="btn" data-ui="new-game-plus" title="${L('Mulai lagi dengan peta pulau yang sudah kamu kenal', 'Start again with the island map you already know')}">New Game+</button>
        <button class="btn btn-ghost" data-ui="title">${L('Kembali ke judul', 'Back to title')}</button>
      </div>
    </div>
  </div>`;
}
