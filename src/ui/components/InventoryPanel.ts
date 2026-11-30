/** Inventori per kategori, daya tahan alat, berat bawaan, dan simpanan basis. */
import type { GameState, ItemCategory } from '../../game/types';
import { ITEMS } from '../../game/systems/data';
import { atBase, carryLimit, carryWeight, storageLimit, storageUsed } from '../../game/systems/inventory';
import { bar, esc } from '../dom';

const CATS: [ItemCategory | 'semua', string][] = [
  ['semua', 'Semua'],
  ['makanan', 'Makanan'],
  ['air', 'Air'],
  ['bahan_alam', 'Bahan alam'],
  ['material', 'Material'],
  ['alat', 'Alat'],
  ['obat', 'Obat'],
  ['dokumen', 'Dokumen'],
  ['quest', 'Quest'],
  ['langka', 'Langka'],
];

const VERB_LABEL: Record<string, string> = { makan: 'Makan', minum: 'Minum', obati: 'Pakai', baca: 'Baca', kenang: 'Kenang', buka: 'Buka' };

function itemRow(s: GameState, id: string, n: number, where: 'tas' | 'simpanan'): string {
  const def = ITEMS[id];
  if (!def) return '';
  const dur = def.durability ? s.durability[id] ?? def.durability : null;
  const durHtml = dur !== null ? `<span class="dur">${bar((dur / def.durability!) * 100, dur <= 0 ? 'danger' : dur < def.durability! * 0.3 ? 'warn' : 'ok')}${dur <= 0 ? ' <b class="danger-text">Rusak</b>' : ''}</span>` : '';
  const verb = def.use?.verb;
  const risky = def.use?.poison && !(def.use.safeWith && s.knowledge.includes(def.use.safeWith));
  const confirm = risky ? `data-confirm="${esc(`${def.name} berisiko membuatmu keracunan. Tetap ${VERB_LABEL[verb!].toLowerCase()}?`)}"` : '';
  const buttons: string[] = [];
  if (verb && (where === 'tas' || atBase(s))) buttons.push(`<button class="btn btn-sm" data-cmd="use" data-arg="${id}" ${confirm}>${VERB_LABEL[verb]}</button>`);
  if (atBase(s) && where === 'tas' && def.category !== 'bangunan') buttons.push(`<button class="btn btn-sm btn-ghost" data-cmd="store" data-arg="${id}" data-n="${n}">Simpan</button>`);
  if (atBase(s) && where === 'simpanan') buttons.push(`<button class="btn btn-sm btn-ghost" data-cmd="retrieve" data-arg="${id}" data-n="${n}">Ambil</button>`);
  if (where === 'tas' && !def.keep) buttons.push(`<button class="btn btn-sm btn-ghost" data-cmd="drop" data-arg="${id}" data-n="1" data-confirm="Buang satu ${esc(def.name.toLowerCase())}?">Buang</button>`);
  return `<div class="item">
    <div class="item-main"><b>${esc(def.name)}</b> <span class="muted">×${n}</span>${durHtml}<div class="muted small">${esc(def.desc)}</div></div>
    <div class="item-btns">${buttons.join('')}</div>
  </div>`;
}

export function renderInventory(s: GameState, cat: string): string {
  const cur = CATS.find((c) => c[0] === cat) ?? CATS[0];
  const nav = CATS.map((c) => `<button class="seg ${c === cur ? 'on' : ''}" data-ui="inv:${c[0]}">${c[1]}</button>`).join('');
  const ids = Object.keys(s.inventory)
    .filter((id) => ITEMS[id] && (cur[0] === 'semua' || ITEMS[id].category === cur[0]))
    .sort((a, b) => ITEMS[a].category.localeCompare(ITEMS[b].category) || ITEMS[a].name.localeCompare(ITEMS[b].name));
  const rows = ids.map((id) => itemRow(s, id, s.inventory[id], 'tas')).join('');
  const w = carryWeight(s);
  const lim = carryLimit(s);
  const storageIds = atBase(s) ? Object.keys(s.storage).filter((id) => cur[0] === 'semua' || ITEMS[id]?.category === cur[0]) : [];
  const storageRows = storageIds.map((id) => itemRow(s, id, s.storage[id], 'simpanan')).join('');
  return `<div class="weight ${w > lim ? 'over' : ''}">Bawaan ${w} / ${lim} kg ${bar((w / lim) * 100, w > lim ? 'danger' : w > lim * 0.8 ? 'warn' : 'ok')}</div>
    <div class="segs scroll-x">${nav}</div>
    ${rows || '<p class="muted">Tas kosong di kategori ini.</p>'}
    ${atBase(s) ? `<h4>Simpanan basis <span class="muted small">${storageUsed(s)} / ${storageLimit(s)} kg</span></h4>${storageRows || '<p class="muted small">Simpanan kosong di kategori ini.</p>'}` : `<p class="muted small">Simpanan basis hanya bisa diakses di basis.</p>`}`;
}

export function renderStorage(s: GameState): string {
  if (!atBase(s)) return '<p class="muted">Simpanan ada di basis.</p>';
  const inv = Object.keys(s.inventory).filter((id) => ITEMS[id] && ITEMS[id].category !== 'bangunan');
  const sto = Object.keys(s.storage);
  return `<p class="muted small">Pemindahan pertama di setiap fase memakan satu aksi. Barang di simpanan terlindung dari perjalanan, dan sekutu makan dari simpanan.</p>
    <div class="weight">Simpanan ${storageUsed(s)} / ${storageLimit(s)} kg ${s.structures.rak_penyimpanan ? '' : '<span class="muted small">(rak penyimpanan memperluas dan melindungi)</span>'}</div>
    <h4>Di tas</h4>${inv.map((id) => itemRow(s, id, s.inventory[id], 'tas')).join('') || '<p class="muted small">Tas kosong.</p>'}
    <h4>Di simpanan</h4>${sto.map((id) => itemRow(s, id, s.storage[id], 'simpanan')).join('') || '<p class="muted small">Simpanan kosong.</p>'}`;
}
