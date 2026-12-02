/** Modal dialog: baris demi baris dengan potret pembicara, lalu pilihan. */
import type { GameState } from '../../game/types';
import { CHARACTERS } from '../../game/systems/data';
import { eventDef, introText } from '../../game/systems/events';
import { choiceButtons, resultBlock } from './EventModal';
import { esc } from '../dom';
import { L } from '../../i18n/lang';

function line(speaker: string, text: string): string {
  if (speaker === 'narasi') return `<div class="line narasi">${esc(text)}</div>`;
  const c = CHARACTERS[speaker];
  return `<div class="line"><span class="avatar" style="--c:${c?.color ?? '#888'}">${esc((c?.name ?? '?')[0])}</span><div><b class="small">${esc(c?.name ?? speaker)}</b><div>${esc(text)}</div></div></div>`;
}

/** `shown`: berapa baris yang sudah tampil. */
export function renderDialogue(s: GameState, shown: number): { html: string; total: number } {
  const act = s.active!;
  const def = eventDef(act.id)!;
  const lines = def.lines ?? [];
  const introLine = introText(act);
  const intro = introLine ? `<div class="line narasi">${esc(introLine)}</div>` : '';
  const total = lines.length;
  const visible = lines.slice(0, Math.max(1, Math.min(shown, total)));
  const done = shown >= total || act.result;
  const who = def.char ? CHARACTERS[def.char] : null;
  const html = `<div class="modal-card dialog vig-${esc(def.vignette ?? def.char ?? 'dialog')}">
    <div class="modal-badges"><span class="pill">${def.trigger === 'radio' ? L('Radio', 'Radio') : def.trigger === 'kenang' ? L('Kenangan', 'Memory') : L('Percakapan', 'Conversation')}</span>${who ? `<span class="pill" style="border-color:${who.color}">${esc(who.name)}</span>` : ''}</div>
    <h2>${esc(def.title)}</h2>
    <div class="lines">${intro}${total ? visible.map((l) => line(l.speaker, l.text)).join('') : ''}${def.text && !total ? `<div class="line narasi">${esc(def.text)}</div>` : ''}</div>
    ${act.result ? resultBlock(s) : done ? `<div class="choices">${choiceButtons(s, def)}</div>` : `<button class="btn btn-wide" data-ui="line-next">${L('Lanjut', 'Continue')} ▸</button>`}
  </div>`;
  return { html, total };
}
