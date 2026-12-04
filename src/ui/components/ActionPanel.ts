/** Panel aksi: aksi utama dengan alasan bila tidak tersedia, dan sub-panel untuk aksi yang butuh pilihan. */
import type { AllyId, GameState, StatId } from '../../game/types';
import { ACTIONS, CHARACTERS, ITEMS, LOCATIONS, WEATHER } from '../../game/systems/data';
import { actionStates, escapeRoutes } from '../../game/systems/actions';
import { gatherOptions, travelOptions } from '../../game/systems/exploration';
import { atBase, have, isFood, isWater } from '../../game/systems/inventory';
import { presentAllies, topicsFor } from '../../game/systems/events';
import { renderRecipes } from './CraftingPanel';
import { renderStorage } from './InventoryPanel';
import { esc, riskPill, statLabel } from '../dom';
import { L } from '../../i18n/lang';

/** Aksi yang langsung dijalankan, beserta perintahnya. */
const DIRECT: Record<string, string> = {
  jelajah: 'explore',
  ambil_air: 'fetch',
  istirahat: 'rest',
  tidur: 'sleep',
  mandi: 'bathe',
  api: 'fire',
  mancing: 'fish',
  berburu: 'hunt',
  jebakan: 'trap',
  radio: 'radio',
};

const SUB = new Set(['pergi', 'kumpulkan', 'minum', 'makan', 'masak', 'bangun', 'crafting', 'perbaiki', 'simpan', 'bicara', 'pelarian']);

function confirmFor(s: GameState, id: string): string {
  if (id === 'tidur' && !atBase(s) && !LOCATIONS[s.location].tags.includes('shelter_alami')) return L('Kamu jauh dari basis dan tidak ada atap. Tidur di sini kurang memulihkan dan malam bisa dingin. Tetap tidur di sini?', 'You are far from your base with no roof. Sleep here restores less and the night can be cold. Sleep here anyway?');
  if (id === 'berburu' && (s.stats.kesehatan < 35 || s.phase === 'malam')) return L('Tubuhmu lemah atau hari sudah gelap. Berburu sekarang berbahaya: gagal bisa memancing predator. Tetap berburu?', 'You are weak or it is already dark. Hunting now is dangerous: failing can draw a predator. Hunt anyway?');
  return '';
}

export function renderActions(s: GameState, sub: string | null): string {
  if (sub && SUB.has(sub)) return renderSub(s, sub);
  const states = actionStates(s);
  const buttons = states
    .map((st) => {
      const def = ACTIONS[st.id];
      if (!def) return '';
      const attrs = DIRECT[st.id] ? `data-cmd="${DIRECT[st.id]}"` : `data-ui="sub:${st.id}"`;
      const confirm = confirmFor(s, st.id);
      const energy = def.energy > 0 ? L(` · ${def.energy} energi`, ` · ${def.energy} energy`) : def.energy < 0 ? L(` · +${-def.energy} energi`, ` · +${-def.energy} energy`) : '';
      const cost = st.id === 'tidur' ? L('Sisa malam', 'Rest of the night') : st.id === 'pergi' ? L(`Sesuai jarak · ${def.energy} energi per aksi`, `Depends on distance · ${def.energy} energy per action`) : def.cost === 0 ? L('Tidak memakai aksi', 'Uses no action') : L(`${def.cost} aksi`, `${def.cost} ${def.cost === 1 ? 'action' : 'actions'}`) + energy;
      return `<button class="act ${st.enabled ? '' : 'disabled'}" ${st.enabled ? attrs : `data-ui="why" data-why="${esc(st.reason ?? '')}"`} ${confirm && st.enabled ? `data-confirm="${esc(confirm)}"` : ''} aria-disabled="${!st.enabled}">
        <span class="act-icon">${def.icon}</span>
        <span class="act-name">${esc(def.name)}</span>
        <span class="act-note">${esc(st.enabled ? st.note ?? cost : st.reason ?? '')}</span>
      </button>`;
    })
    .join('');
  const loc = LOCATIONS[s.location];
  const desc = s.phase === 'malam' ? loc.descNight : loc.desc;
  return `<div class="loc-card">
      <h3>${esc(loc.name)} ${atBase(s) ? `<span class="pill pill-ok">${L('Basis', 'Base')}</span>` : ''}</h3>
      <p>${esc(desc)}</p>
      <p class="muted small">${esc(loc.risk)}</p>
    </div>
    <div class="act-grid">${buttons}</div>`;
}

function back(title: string): string {
  return `<div class="sub-head"><button class="link" data-ui="back">‹ ${L('Kembali', 'Back')}</button><h3>${esc(title)}</h3></div>`;
}

function renderSub(s: GameState, sub: string): string {
  switch (sub) {
    case 'pergi': {
      const rows = travelOptions(s)
        .map((o) => {
          const confirm = o.risk === 'Berbahaya' ? `data-confirm="${esc(L(`Perjalanan ke ${o.name} berbahaya dalam cuaca ${WEATHER[s.weather].name.toLowerCase()}${s.phase === 'malam' ? ' dan gelap' : ''}. Kamu bisa terluka. Tetap berangkat?`, `The way to ${o.name} is dangerous in ${WEATHER[s.weather].name.toLowerCase()} weather${s.phase === 'malam' ? ' and darkness' : ''}. You could get hurt. Go anyway?`))}"` : '';
          return `<div class="row ${o.ok ? '' : 'locked'}">
            <div class="row-main"><b>${esc(o.name)}</b><span class="muted small">${o.ok ? L(`${o.cost} aksi`, `${o.cost} ${o.cost === 1 ? 'action' : 'actions'}`) : esc(o.reason ?? '')}</span></div>
            ${o.ok ? `${riskPill(o.risk)}<button class="btn" data-cmd="travel" data-arg="${o.to}" ${confirm}>${L('Pergi', 'Go')}</button>` : `<span class="pill">${L('Terkunci', 'Locked')}</span>`}
          </div>`;
        })
        .join('');
      return `${back(ACTIONS.pergi.name)}<p class="muted small">${L('Ketuk lokasi di peta juga bisa. Jalan jauh memakan lebih banyak aksi.', 'You can also tap a place on the map. Longer paths cost more actions.')}</p>${rows}`;
    }
    case 'kumpulkan': {
      const rows = gatherOptions(s)
        .map(
          (g) => `<div class="row ${g.amount > 0 ? '' : 'locked'}">
            <div class="row-main"><b>${esc(g.name)}</b><span class="muted small">${g.word}${g.renewable ? L(' · tumbuh kembali', ' · regrows') : L(' · terbatas', ' · limited')}${g.bonus ? ` · ${esc(g.bonus)}` : ''}</span></div>
            ${g.amount > 0 ? `<button class="btn" data-cmd="gather" data-arg="${g.item}">${L('Ambil', 'Take')}</button>` : `<span class="pill">${L('Habis', 'None left')}</span>`}
          </div>`,
        )
        .join('');
      return `${back(ACTIONS.kumpulkan.name)}${rows || `<p class="muted">${L('Tidak ada yang bisa dikumpulkan di sini.', 'There is nothing to gather here.')}</p>`}`;
    }
    case 'minum':
    case 'makan': {
      const ids = Object.keys({ ...s.inventory, ...(atBase(s) ? s.storage : {}) }).filter((id) => (sub === 'minum' ? isWater(id) || id === 'kelapa' : isFood(id)) && have(s, id) > 0);
      const rows = ids
        .map((id) => {
          const def = ITEMS[id];
          const u = def.use!;
          const fx = Object.entries(u.stats ?? {})
            .map(([k, v]) => `${v! > 0 ? '+' : ''}${v} ${statLabel(k as StatId)}`)
            .join(', ');
          const safe = !u.poison || (u.safeWith && (s.knowledge.includes(u.safeWith) || (s.allies.sari.companion && atBase(s))));
          const confirm = safe ? '' : `data-confirm="${esc(L(`${def.name} bisa membuatmu keracunan. ${sub === 'minum' ? 'Rebus dulu di api bila bisa.' : 'Masak dulu bila bisa.'} Tetap ${u.verb}?`, `${def.name} can poison you. ${sub === 'minum' ? 'Boil it on the fire first if you can.' : 'Cook it first if you can.'} ${sub === 'minum' ? 'Drink' : 'Eat'} anyway?`))}"`;
          return `<div class="row">
            <div class="row-main"><b>${esc(def.name)} <span class="muted">×${have(s, id)}</span></b><span class="muted small">${esc(fx)}</span></div>
            ${riskPill(safe ? 'Aman' : 'Berisiko')}<button class="btn" data-cmd="use" data-arg="${id}" ${confirm}>${u.verb === 'minum' ? L('Minum', 'Drink') : L('Makan', 'Eat')}</button>
          </div>`;
        })
        .join('');
      return `${back(ACTIONS[sub].name)}<p class="muted small">${L('Makan dan minum tidak memakai aksi, waktu tidak berjalan.', 'Eating and drinking use no action, and time does not move.')}</p>${rows || `<p class="muted">${L('Tidak ada persediaan.', 'No supplies.')}</p>`}`;
    }
    case 'masak':
      return `${back(ACTIONS.masak.name)}${renderRecipes(s, ['masak'])}`;
    case 'bangun':
      return `${back(ACTIONS.bangun.name)}${renderRecipes(s, ['bangunan'])}`;
    case 'crafting':
      return `${back(ACTIONS.crafting.name)}${renderRecipes(s, ['alat', 'bahan'])}`;
    case 'perbaiki':
      return `${back(ACTIONS.perbaiki.name)}${renderRecipes(s, ['perbaikan'])}`;
    case 'simpan':
      return `${back(ACTIONS.simpan.name)}${renderStorage(s)}`;
    case 'bicara': {
      const people = presentAllies(s);
      const blocks = people
        .map((id: AllyId) => {
          const c = CHARACTERS[id];
          const topics = topicsFor(s, id)
            .map((t) => `<button class="topic" data-cmd="talk" data-arg="${t.id}"><span>${esc(t.topic ?? t.title)}</span><span class="muted small">${L('1 aksi', '1 action')}</span></button>`)
            .join('');
          return `<div class="person"><div class="person-head"><span class="avatar" style="--c:${c.color}">${esc(c.name[0])}</span><div><b>${esc(c.name)}</b><div class="muted small">${esc(c.role)}</div></div></div>${topics || `<p class="muted small">${L('Tidak ada yang ingin dibicarakan sekarang.', 'Nothing to talk about right now.')}</p>`}</div>`;
        })
        .join('');
      return `${back(ACTIONS.bicara.name)}${blocks || `<p class="muted">${L('Tidak ada siapa pun di sini.', 'There is no one here.')}</p>`}`;
    }
    case 'pelarian': {
      const here = s.location;
      const atExit = ['selat_karam', 'tebing_angin', 'fasilitas_candra', 'kawah_abadi'].includes(here) || (here === 'teluk_bulan' && s.boat >= 100);
      const routes = escapeRoutes(s)
        .map(
          (r) => `<div class="route"><b>${esc(r.title)}</b> <span class="muted small">${esc(r.where)}</span>
          <ul>${r.steps.map((st) => `<li class="${st.done ? 'done' : ''}">${st.done ? '✓' : '○'} ${esc(st.text)}</li>`).join('')}</ul></div>`,
        )
        .join('');
      return `${back(ACTIONS.pelarian.name)}
        ${atExit ? `<button class="btn btn-wide btn-accent" data-cmd="escape">${L(`Periksa jalan keluar di ${esc(LOCATIONS[here].name)} (1 aksi)`, `Check the way out at ${esc(LOCATIONS[here].name)} (1 action)`)}</button>` : `<p class="muted small">${L('Jalan keluar ada di Selat Karam, Tebing Angin, Fasilitas Candra, dan Kawah Abadi.', 'The ways out are at Wreck Strait, Wind Cliff, the Candra Facility, and Eternal Crater.')}</p>`}
        ${routes}`;
    }
  }
  return '';
}
