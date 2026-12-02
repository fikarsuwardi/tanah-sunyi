/** Header (hari, fase, cuaca, lokasi, aksi) dan status bar tujuh nilai tubuh. */
import type { GameState } from '../../game/types';
import { STAT_IDS } from '../../game/types';
import { LOCATIONS, SCENARIO, WEATHER } from '../../game/systems/data';
import { describeStat, conditionName } from '../../game/systems/survival';
import { getWarnings } from '../../game/systems/warnings';
import { canForecast } from '../../game/systems/weather';
import { atBase } from '../../game/systems/inventory';
import { phaseLabel, actOf } from '../../game/systems/util';
import { L } from '../../i18n/lang';
import { STAT_ICON, statLabel, bar, esc, statTone } from '../dom';

const PHASE_ICON: Record<string, string> = { pagi: '🌅', siang: '☀', sore: '🌇', malam: '🌙' };

export function renderHeader(s: GameState): string {
  const w = WEATHER[s.weather];
  const loc = LOCATIONS[s.location];
  const dots = Array.from({ length: s.actionsMax }, (_, i) => `<span class="dot ${i < s.actionsLeft ? 'on' : ''}"></span>`).join('');
  const emergency = s.active?.emergency && !s.active.result ? `<span class="pill pill-danger pulse">${L('Aksi darurat: 1', 'Emergency action: 1')}</span>` : '';
  const forecast = canForecast(s) ? `<span class="hud-sub" title="${L('Prakiraan besok', 'Forecast for tomorrow')}">${L('Besok', 'Tomorrow')}: ${WEATHER[s.forecast].icon} ${esc(WEATHER[s.forecast].name)}</span>` : '';
  return `
    <div class="hud-brand"><span class="brand">TANAH SUNYI</span><span class="hud-sub">${L('Babak', 'Act')} ${actOf(s.day)}</span></div>
    <div class="hud-item"><span class="hud-big">${L('Hari', 'Day')} ${s.day}</span><span class="hud-sub">${L('dari', 'of')} ${SCENARIO.deadlineDay}</span></div>
    <div class="hud-item"><span class="hud-big">${PHASE_ICON[s.phase]} ${phaseLabel(s.phase)}</span><span class="hud-sub actions" aria-label="${L(`Sisa aksi ${s.actionsLeft} dari ${s.actionsMax}`, `${s.actionsLeft} of ${s.actionsMax} actions left`)}">${dots}</span></div>
    <div class="hud-item"><span class="hud-big" style="color:${w.color}">${w.icon} ${esc(w.name)}</span>${forecast}</div>
    <div class="hud-item hud-loc"><span class="hud-big">${esc(loc.name)}</span><span class="hud-sub">${atBase(s) ? L('⛺ Basis', '⛺ Base') : esc(loc.risk.split('.')[0])}</span></div>
    <div class="hud-tools">${emergency}<button class="icon-btn" data-ui="menu" aria-label="${L('Menu, simpan, dan pengaturan', 'Menu, saves, and settings')}">☰</button></div>`;
}

export function renderStatus(s: GameState): string {
  const stats = STAT_IDS.map((k) => {
    const v = s.stats[k];
    const tone = statTone(k, v);
    return `<div class="stat stat-${tone}" title="${statLabel(k)}: ${Math.round(v)}">
      <span class="stat-head"><span><span aria-hidden="true">${STAT_ICON[k]}</span> <span class="stat-label">${statLabel(k)}</span></span><b>${describeStat(k, v)}</b></span>
      ${bar(k === 'suhu' ? v : v, tone)}
    </div>`;
  }).join('');
  const conds = Object.keys(s.conditions)
    .map((c) => `<span class="pill pill-danger">${conditionName(c as 'luka')}</span>`)
    .join('');
  const warnings = getWarnings(s);
  const warn = warnings
    .slice(0, 3)
    .map((w) => `<div class="warn warn-${w.level}">${w.level === 'bahaya' ? '⚠' : '•'} ${esc(w.text)}</div>`)
    .join('');
  const more = warnings.length > 3 ? `<button class="link" data-ui="warnings">${L(`+${warnings.length - 3} peringatan lain`, `+${warnings.length - 3} more warnings`)}</button>` : '';
  return `<div class="stats">${stats}</div>
    ${conds ? `<div class="conds">${conds}</div>` : ''}
    ${warn ? `<div class="warns">${warn}${more}</div>` : ''}`;
}

export function renderAllWarnings(s: GameState): string {
  return getWarnings(s)
    .map((w) => `<div class="warn warn-${w.level}">${w.level === 'bahaya' ? '⚠' : '•'} ${esc(w.text)}</div>`)
    .join('') || `<p class="muted">${L('Tidak ada peringatan saat ini.', 'No warnings right now.')}</p>`;
}
