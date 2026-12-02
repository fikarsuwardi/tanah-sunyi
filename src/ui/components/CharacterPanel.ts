/** Relasi: Trust, Doubt, Bond untuk setiap karakter, dan Jejak moral Arun. */
import type { GameState } from '../../game/types';
import { ALLY_IDS } from '../../game/types';
import { CHARACTERS, KNOWLEDGE, LOCATIONS } from '../../game/systems/data';
import { present, relationWord } from '../../game/systems/relationship';
import { bar, esc } from '../dom';
import { L } from '../../i18n/lang';
import { jejakName } from '../../game/systems/events';

function relBlock(t: number, d: number, b: number): string {
  return `<div class="rels">
    <div><span class="small">${L('Percaya', 'Trust')}</span>${bar(t, 'ok')}<span class="muted small">${relationWord(t)}</span></div>
    <div><span class="small">${L('Ragu', 'Doubt')}</span>${bar(d, 'danger')}<span class="muted small">${relationWord(d)}</span></div>
    <div><span class="small">${L('Dekat', 'Bond')}</span>${bar(b, 'accent')}<span class="muted small">${relationWord(b)}</span></div>
  </div>`;
}

export function renderRelations(s: GameState): string {
  const allies = ALLY_IDS.map((id) => {
    const c = CHARACTERS[id];
    const a = s.allies[id];
    if (!a.met) return `<div class="person unknown"><div class="person-head"><span class="avatar" style="--c:#444">?</span><div><b>${L('Belum ditemui', 'Not met yet')}</b><div class="muted small">${L('Seseorang di pulau ini.', 'Someone on this island.')}</div></div></div></div>`;
    const r = s.relations[id];
    const at = (loc: string): string => L(`Di ${LOCATIONS[loc].name}`, `At ${LOCATIONS[loc].name}`);
    const status = !a.alive ? L('Meninggal', 'Dead') : a.companion ? L('Tinggal di basis', 'Living at your base') : present(s, id) ? L('Ada di sini', 'Here') : id === 'pakmat' ? at('desa_terlantar') : id === 'rendra' ? (s.flags.rendra_pergi ? L('Pergi', 'Gone') : at('tebing_angin')) : at('teluk_bulan');
    return `<div class="person ${a.alive ? '' : 'dead'}">
      <div class="person-head"><span class="avatar" style="--c:${c.color}">${esc(c.name[0])}</span><div><b>${esc(c.name)}</b><div class="muted small">${esc(c.role)} · ${status}</div></div></div>
      <p class="small">${esc(c.desc)}</p>
      ${a.alive ? relBlock(r.trust, r.doubt, r.bond) : ''}
      ${a.alive ? `<div class="small"><span class="muted">${L('Kesehatan', 'Health')}</span> ${bar(a.health, a.health < 30 ? 'danger' : 'ok')}</div>` : ''}
      ${c.values ? `<p class="muted small">${L('Menghargai', 'Values')}: ${esc(c.values)}</p>` : ''}
      ${a.alive && c.allyBenefit ? `<p class="muted small">${L('Sebagai sekutu', 'As an ally')}: ${esc(c.allyBenefit)}</p>` : ''}
    </div>`;
  }).join('');
  const sinyal = s.sinyalStage > 0
    ? `<div class="person"><div class="person-head"><span class="avatar" style="--c:${CHARACTERS.sinyal.color}">~</span><div><b>${esc(CHARACTERS.sinyal.name)}</b><div class="muted small">${s.sinyalOn ? L('Masih menyiarkan', 'Still broadcasting') : L('Diam', 'Silent')}${s.flags.sinyal_terungkap ? L(' · kamu tahu apa dia sebenarnya', ' · you know what it really is') : ''}</div></div></div>${relBlock(s.relations.sinyal.trust, s.relations.sinyal.doubt, s.relations.sinyal.bond)}</div>`
    : '';
  const nadia = `<div class="person"><div class="person-head"><span class="avatar" style="--c:${CHARACTERS.nadia.color}">N</span><div><b>Nadia Wijaya</b><div class="muted small">${L('Adikmu, di Makassar. Pandangi fotonya dari tas untuk mengenangnya.', 'Your sister, in Makassar. Look at her photo from your bag to remember her.')}</div></div></div></div>`;
  const total = s.jejak.manusiawi + s.jejak.pragmatis + s.jejak.pemberontak || 1;
  const jejak = (['manusiawi', 'pragmatis', 'pemberontak'] as const)
    .map((k) => `<div class="jejak-row"><span>${jejakName(k)}</span>${bar((s.jejak[k] / Math.max(6, total)) * 100, k === 'manusiawi' ? 'ok' : k === 'pragmatis' ? 'warn' : 'accent')}<b>${s.jejak[k]}</b></div>`)
    .join('');
  const know = s.knowledge.map((k) => `<li>${esc(KNOWLEDGE[k] ?? k)}</li>`).join('');
  return `<h4>${L('Jejak Arun', 'Arun\'s Mark')}</h4><p class="muted small">${L('Jejak bukan baik atau buruk. Jejak menentukan siapa yang percaya padamu, pilihan apa yang terbuka, dan ending mana yang masuk akal.', 'Your Mark is not good or evil. It decides who trusts you, which choices open up, and which endings make sense.')}</p>${jejak}
    <h4>${L('Orang-orang', 'People')}</h4>${allies}${sinyal}${nadia}
    <h4>${L('Pengetahuan', 'Knowledge')}</h4>${know ? `<ul class="small">${know}</ul>` : `<p class="muted small">${L('Belum ada. Penghuni pulau bisa mengajarimu banyak hal.', 'Nothing yet. The people of the island can teach you a lot.')}</p>`}`;
}
