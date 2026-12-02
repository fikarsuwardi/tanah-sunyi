/** Modal event: narasi, pilihan dengan risiko dan konsekuensi, lalu hasilnya. */
import type { ChoiceDef, EventDef, GameState } from '../../game/types';
import { choiceAvailable, choiceRisk, eventDef, introText } from '../../game/systems/events';
import { itemName } from '../../game/systems/data';
import { esc, paras, riskPill } from '../dom';
import { L } from '../../i18n/lang';

function typeLabel(t: string): string {
  const m: Record<string, [string, string]> = {
    lingkungan: ['Lingkungan', 'Environment'],
    resource: ['Temuan', 'Find'],
    predator: ['Predator', 'Predator'],
    naratif: ['Cerita', 'Story'],
    relasi: ['Relasi', 'Relationship'],
    moral: ['Pilihan moral', 'Moral choice'],
    krisis: ['Krisis', 'Crisis'],
    misteri: ['Misteri', 'Mystery'],
    dialog: ['Percakapan', 'Conversation'],
    akhir: ['Keputusan akhir', 'Final decision'],
  };
  return m[t] ? L(m[t][0], m[t][1]) : t;
}

export function choiceButtons(s: GameState, def: EventDef): string {
  return def.choices
    .map((c: ChoiceDef) => {
      const av = choiceAvailable(s, c);
      const risk = choiceRisk(s, c);
      const cost = Object.entries(c.cost ?? {})
        .map(([id, n]) => `<span class="chip">-${n} ${esc(itemName(id))}</span>`)
        .join('');
      const confirm = av.ok && risk === 'Berbahaya' && c.risk === 'Berbahaya' ? `data-confirm="${esc(`${c.text}. ${c.hint ?? ''} ${L('Kamu yakin?', 'Are you sure?')}`)}"` : '';
      return `<button class="choice ${av.ok ? '' : 'disabled'}" ${av.ok ? `data-cmd="choose" data-arg="${c.id}"` : `data-ui="why" data-why="${esc(av.reason ?? '')}"`} ${confirm} aria-disabled="${!av.ok}">
        <span class="choice-top"><span class="choice-text">${esc(c.text)}</span>${av.ok ? riskPill(risk) : `<span class="pill">${L('Terkunci', 'Locked')}</span>`}</span>
        ${c.hint ? `<span class="choice-hint">${esc(c.hint)}</span>` : ''}
        ${cost ? `<span class="chips">${cost}</span>` : ''}
        ${av.ok ? '' : `<span class="choice-hint danger-text">${esc(av.reason ?? '')}</span>`}
      </button>`;
    })
    .join('');
}

export function resultBlock(s: GameState): string {
  const r = s.active!.result!;
  const chips = r.summary.map((x) => `<span class="chip ${/-|turun|rusak|hilang|Kondisi/.test(x) ? 'lack' : 'has'}">${esc(x)}</span>`).join('');
  return `<div class="result">${paras(r.text)}${chips ? `<div class="chips">${chips}</div>` : ''}</div>
    <button class="btn btn-wide btn-accent" data-cmd="dismiss">${L('Lanjut', 'Continue')}</button>`;
}

export function renderEvent(s: GameState): string {
  const act = s.active!;
  const def = eventDef(act.id)!;
  const badge = `<span class="pill">${typeLabel(def.type)}</span>${act.emergency ? `<span class="pill pill-danger">${L('Aksi darurat', 'Emergency action')}</span>` : ''}`;
  const body = act.kind === 'encounter' ? `${paras(introText(act) ?? '')}<p class="muted small">${esc(def.text ?? '')}</p>` : paras(def.text ?? '');
  return `<div class="modal-card event vig-${esc(def.vignette ?? def.type)}">
    <div class="vignette" aria-hidden="true"></div>
    <div class="modal-badges">${badge}</div>
    <h2>${esc(def.title)}</h2>
    ${act.result ? `<div class="muted">${body}</div>${resultBlock(s)}` : `<div class="event-text">${body}</div>${act.emergency ? `<p class="muted small">${L('Kejadian darurat tidak memakan aksi utama.', 'Emergencies do not use your main actions.')}</p>` : ''}<div class="choices">${choiceButtons(s, def)}</div>`}
  </div>`;
}
