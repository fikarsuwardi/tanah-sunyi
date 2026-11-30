/** Relasi: Trust, Doubt, Bond untuk setiap karakter, dan Jejak moral Arun. */
import type { GameState } from '../../game/types';
import { ALLY_IDS } from '../../game/types';
import { CHARACTERS, KNOWLEDGE } from '../../game/systems/data';
import { present, relationWord } from '../../game/systems/relationship';
import { bar, esc } from '../dom';

function relBlock(t: number, d: number, b: number): string {
  return `<div class="rels">
    <div><span class="small">Percaya</span>${bar(t, 'ok')}<span class="muted small">${relationWord(t)}</span></div>
    <div><span class="small">Ragu</span>${bar(d, 'danger')}<span class="muted small">${relationWord(d)}</span></div>
    <div><span class="small">Dekat</span>${bar(b, 'accent')}<span class="muted small">${relationWord(b)}</span></div>
  </div>`;
}

export function renderRelations(s: GameState): string {
  const allies = ALLY_IDS.map((id) => {
    const c = CHARACTERS[id];
    const a = s.allies[id];
    if (!a.met) return `<div class="person unknown"><div class="person-head"><span class="avatar" style="--c:#444">?</span><div><b>Belum ditemui</b><div class="muted small">Seseorang di pulau ini.</div></div></div></div>`;
    const r = s.relations[id];
    const status = !a.alive ? 'Meninggal' : a.companion ? 'Tinggal di basis' : present(s, id) ? 'Ada di sini' : id === 'pakmat' ? 'Di Desa Terlantar' : id === 'rendra' ? (s.flags.rendra_pergi ? 'Pergi' : 'Di Tebing Angin') : 'Di Teluk Bulan';
    return `<div class="person ${a.alive ? '' : 'dead'}">
      <div class="person-head"><span class="avatar" style="--c:${c.color}">${esc(c.name[0])}</span><div><b>${esc(c.name)}</b><div class="muted small">${esc(c.role)} · ${status}</div></div></div>
      <p class="small">${esc(c.desc)}</p>
      ${a.alive ? relBlock(r.trust, r.doubt, r.bond) : ''}
      ${a.alive ? `<div class="small"><span class="muted">Kesehatan</span> ${bar(a.health, a.health < 30 ? 'danger' : 'ok')}</div>` : ''}
      ${c.values ? `<p class="muted small">Menghargai: ${esc(c.values)}</p>` : ''}
      ${a.alive && c.allyBenefit ? `<p class="muted small">Sebagai sekutu: ${esc(c.allyBenefit)}</p>` : ''}
    </div>`;
  }).join('');
  const sinyal = s.sinyalStage > 0
    ? `<div class="person"><div class="person-head"><span class="avatar" style="--c:${CHARACTERS.sinyal.color}">~</span><div><b>Sinyal</b><div class="muted small">${s.sinyalOn ? 'Masih menyiarkan' : 'Diam'}${s.flags.sinyal_terungkap ? ' · kamu tahu apa dia sebenarnya' : ''}</div></div></div>${relBlock(s.relations.sinyal.trust, s.relations.sinyal.doubt, s.relations.sinyal.bond)}</div>`
    : '';
  const nadia = `<div class="person"><div class="person-head"><span class="avatar" style="--c:${CHARACTERS.nadia.color}">N</span><div><b>Nadia Wijaya</b><div class="muted small">Adikmu, di Makassar. Pandangi fotonya dari tas untuk mengenangnya.</div></div></div></div>`;
  const total = s.jejak.manusiawi + s.jejak.pragmatis + s.jejak.pemberontak || 1;
  const jejak = (['manusiawi', 'pragmatis', 'pemberontak'] as const)
    .map((k) => `<div class="jejak-row"><span>${k[0].toUpperCase() + k.slice(1)}</span>${bar((s.jejak[k] / Math.max(6, total)) * 100, k === 'manusiawi' ? 'ok' : k === 'pragmatis' ? 'warn' : 'accent')}<b>${s.jejak[k]}</b></div>`)
    .join('');
  const know = s.knowledge.map((k) => `<li>${esc(KNOWLEDGE[k] ?? k)}</li>`).join('');
  return `<h4>Jejak Arun</h4><p class="muted small">Jejak bukan baik atau buruk. Jejak menentukan siapa yang percaya padamu, pilihan apa yang terbuka, dan ending mana yang masuk akal.</p>${jejak}
    <h4>Orang-orang</h4>${allies}${sinyal}${nadia}
    <h4>Pengetahuan</h4>${know ? `<ul class="small">${know}</ul>` : '<p class="muted small">Belum ada. Penghuni pulau bisa mengajarimu banyak hal.</p>'}`;
}
