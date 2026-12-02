/** Inventori per kategori, daya tahan alat, berat bawaan, dan simpanan basis. */
import type { GameState, ItemCategory } from '../../game/types';
import { ITEMS } from '../../game/systems/data';
import { atBase, carryLimit, carryWeight, storageLimit, storageUsed } from '../../game/systems/inventory';
import { bar, esc } from '../dom';
import { L } from '../../i18n/lang';

const CATS: [ItemCategory | 'semua', string, string][] = [
  ['semua', 'Semua', 'All'],
  ['makanan', 'Makanan', 'Food'],
  ['air', 'Air', 'Water'],
  ['bahan_alam', 'Bahan alam', 'Natural'],
  ['material', 'Material', 'Materials'],
  ['alat', 'Alat', 'Tools'],
  ['obat', 'Obat', 'Medicine'],
  ['dokumen', 'Dokumen', 'Documents'],
  ['quest', 'Quest', 'Quest'],
  ['langka', 'Langka', 'Rare'],
];

function verbLabel(v: string): string {
  const m: Record<string, [string, string]> = { makan: ['Makan', 'Eat'], minum: ['Minum', 'Drink'], obati: ['Pakai', 'Use'], baca: ['Baca', 'Read'], kenang: ['Kenang', 'Remember'], buka: ['Buka', 'Open'] };
  return m[v] ? L(m[v][0], m[v][1]) : v;
}

function itemRow(s: GameState, id: string, n: number, where: 'tas' | 'simpanan'): string {
  const def = ITEMS[id];
  if (!def) return '';
  const dur = def.durability ? s.durability[id] ?? def.durability : null;
  const durHtml = dur !== null ? `<span class="dur">${bar((dur / def.durability!) * 100, dur <= 0 ? 'danger' : dur < def.durability! * 0.3 ? 'warn' : 'ok')}${dur <= 0 ? ` <b class="danger-text">${L('Rusak', 'Broken')}</b>` : ''}</span>` : '';
  const verb = def.use?.verb;
  const risky = def.use?.poison && !(def.use.safeWith && s.knowledge.includes(def.use.safeWith));
  const confirm = risky ? `data-confirm="${esc(L(`${def.name} berisiko membuatmu keracunan. Tetap ${verbLabel(verb!).toLowerCase()}?`, `${def.name} could poison you. ${verbLabel(verb!)} anyway?`))}"` : '';
  const buttons: string[] = [];
  if (verb && (where === 'tas' || atBase(s))) buttons.push(`<button class="btn btn-sm" data-cmd="use" data-arg="${id}" ${confirm}>${verbLabel(verb)}</button>`);
  if (atBase(s) && where === 'tas' && def.category !== 'bangunan') buttons.push(`<button class="btn btn-sm btn-ghost" data-cmd="store" data-arg="${id}" data-n="${n}">${L('Simpan', 'Store')}</button>`);
  if (atBase(s) && where === 'simpanan') buttons.push(`<button class="btn btn-sm btn-ghost" data-cmd="retrieve" data-arg="${id}" data-n="${n}">${L('Ambil', 'Take')}</button>`);
  if (where === 'tas' && !def.keep) buttons.push(`<button class="btn btn-sm btn-ghost" data-cmd="drop" data-arg="${id}" data-n="1" data-confirm="${esc(L(`Buang satu ${def.name.toLowerCase()}?`, `Drop one ${def.name.toLowerCase()}?`))}">${L('Buang', 'Drop')}</button>`);
  return `<div class="item">
    <div class="item-main"><b>${esc(def.name)}</b> <span class="muted">×${n}</span>${durHtml}<div class="muted small">${esc(def.desc)}</div></div>
    <div class="item-btns">${buttons.join('')}</div>
  </div>`;
}

export function renderInventory(s: GameState, cat: string): string {
  const cur = CATS.find((c) => c[0] === cat) ?? CATS[0];
  const nav = CATS.map((c) => `<button class="seg ${c === cur ? 'on' : ''}" data-ui="inv:${c[0]}">${L(c[1], c[2])}</button>`).join('');
  const ids = Object.keys(s.inventory)
    .filter((id) => ITEMS[id] && (cur[0] === 'semua' || ITEMS[id].category === cur[0]))
    .sort((a, b) => ITEMS[a].category.localeCompare(ITEMS[b].category) || ITEMS[a].name.localeCompare(ITEMS[b].name));
  const rows = ids.map((id) => itemRow(s, id, s.inventory[id], 'tas')).join('');
  const w = carryWeight(s);
  const lim = carryLimit(s);
  const storageIds = atBase(s) ? Object.keys(s.storage).filter((id) => cur[0] === 'semua' || ITEMS[id]?.category === cur[0]) : [];
  const storageRows = storageIds.map((id) => itemRow(s, id, s.storage[id], 'simpanan')).join('');
  return `<div class="weight ${w > lim ? 'over' : ''}">${L('Bawaan', 'Carrying')} ${w} / ${lim} kg ${bar((w / lim) * 100, w > lim ? 'danger' : w > lim * 0.8 ? 'warn' : 'ok')}</div>
    <div class="segs scroll-x">${nav}</div>
    ${rows || `<p class="muted">${L('Tas kosong di kategori ini.', 'Nothing in your bag in this category.')}</p>`}
    ${atBase(s) ? `<h4>${L('Simpanan basis', 'Base storage')} <span class="muted small">${storageUsed(s)} / ${storageLimit(s)} kg</span></h4>${storageRows || `<p class="muted small">${L('Simpanan kosong di kategori ini.', 'Nothing stored in this category.')}</p>`}` : `<p class="muted small">${L('Simpanan basis hanya bisa diakses di basis.', 'Base storage can only be reached at your base.')}</p>`}`;
}

export function renderStorage(s: GameState): string {
  if (!atBase(s)) return `<p class="muted">${L('Simpanan ada di basis.', 'Storage is at your base.')}</p>`;
  const inv = Object.keys(s.inventory).filter((id) => ITEMS[id] && ITEMS[id].category !== 'bangunan');
  const sto = Object.keys(s.storage);
  return `<p class="muted small">${L('Pemindahan pertama di setiap fase memakan satu aksi. Barang di simpanan terlindung dari perjalanan, dan sekutu makan dari simpanan.', 'The first transfer in each phase costs one action. Stored items are safe from the road, and allies eat from storage.')}</p>
    <div class="weight">${L('Simpanan', 'Storage')} ${storageUsed(s)} / ${storageLimit(s)} kg ${s.structures.rak_penyimpanan ? '' : `<span class="muted small">${L('(rak penyimpanan memperluas dan melindungi)', '(a storage rack adds room and protection)')}</span>`}</div>
    <h4>${L('Di tas', 'In your bag')}</h4>${inv.map((id) => itemRow(s, id, s.inventory[id], 'tas')).join('') || `<p class="muted small">${L('Tas kosong.', 'Your bag is empty.')}</p>`}
    <h4>${L('Di simpanan', 'In storage')}</h4>${sto.map((id) => itemRow(s, id, s.storage[id], 'simpanan')).join('') || `<p class="muted small">${L('Simpanan kosong.', 'Storage is empty.')}</p>`}`;
}
