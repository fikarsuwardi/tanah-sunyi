/** Header (hari, fase, cuaca, lokasi, aksi) dan status bar tujuh nilai tubuh. */
import type { GameState } from '../../game/types';
import { STAT_IDS } from '../../game/types';
import { LOCATIONS, SCENARIO, WEATHER } from '../../game/systems/data';
import { describeStat, CONDITION_NAMES } from '../../game/systems/survival';
import { getWarnings } from '../../game/systems/warnings';
import { canForecast } from '../../game/systems/weather';
import { atBase } from '../../game/systems/inventory';
import { PHASE_NAMES, actOf } from '../../game/systems/util';
import { STAT_ICON, STAT_LABEL, bar, esc, statTone } from '../dom';

const PHASE_ICON: Record<string, string> = { pagi: '🌅', siang: '☀', sore: '🌇', malam: '🌙' };

export function renderHeader(s: GameState): string {
  const w = WEATHER[s.weather];
  const loc = LOCATIONS[s.location];
  const dots = Array.from({ length: s.actionsMax }, (_, i) => `<span class="dot ${i < s.actionsLeft ? 'on' : ''}"></span>`).join('');
  const emergency = s.active?.emergency && !s.active.result ? '<span class="pill pill-danger pulse">Aksi darurat: 1</span>' : '';
  const forecast = canForecast(s) ? `<span class="hud-sub" title="Prakiraan besok">Besok: ${WEATHER[s.forecast].icon} ${esc(WEATHER[s.forecast].name)}</span>` : '';
  return `
    <div class="hud-brand"><span class="brand">TANAH SUNYI</span><span class="hud-sub">Babak ${actOf(s.day)}</span></div>
    <div class="hud-item"><span class="hud-big">Hari ${s.day}</span><span class="hud-sub">dari ${SCENARIO.deadlineDay}</span></div>
    <div class="hud-item"><span class="hud-big">${PHASE_ICON[s.phase]} ${PHASE_NAMES[s.phase]}</span><span class="hud-sub actions" aria-label="Sisa aksi ${s.actionsLeft} dari ${s.actionsMax}">${dots}</span></div>
    <div class="hud-item"><span class="hud-big" style="color:${w.color}">${w.icon} ${esc(w.name)}</span>${forecast}</div>
    <div class="hud-item hud-loc"><span class="hud-big">${esc(loc.name)}</span><span class="hud-sub">${atBase(s) ? '⛺ Basis' : esc(loc.risk.split('.')[0])}</span></div>
    <div class="hud-tools">${emergency}<button class="icon-btn" data-ui="menu" aria-label="Menu, simpan, dan pengaturan">☰</button></div>`;
}

export function renderStatus(s: GameState): string {
  const stats = STAT_IDS.map((k) => {
    const v = s.stats[k];
    const tone = statTone(k, v);
    return `<div class="stat stat-${tone}" title="${STAT_LABEL[k]}: ${Math.round(v)}">
      <span class="stat-head"><span><span aria-hidden="true">${STAT_ICON[k]}</span> <span class="stat-label">${STAT_LABEL[k]}</span></span><b>${describeStat(k, v)}</b></span>
      ${bar(k === 'suhu' ? v : v, tone)}
    </div>`;
  }).join('');
  const conds = Object.keys(s.conditions)
    .map((c) => `<span class="pill pill-danger">${CONDITION_NAMES[c as keyof typeof CONDITION_NAMES]}</span>`)
    .join('');
  const warnings = getWarnings(s);
  const warn = warnings
    .slice(0, 3)
    .map((w) => `<div class="warn warn-${w.level}">${w.level === 'bahaya' ? '⚠' : '•'} ${esc(w.text)}</div>`)
    .join('');
  const more = warnings.length > 3 ? `<button class="link" data-ui="warnings">+${warnings.length - 3} peringatan lain</button>` : '';
  return `<div class="stats">${stats}</div>
    ${conds ? `<div class="conds">${conds}</div>` : ''}
    ${warn ? `<div class="warns">${warn}${more}</div>` : ''}`;
}

export function renderAllWarnings(s: GameState): string {
  return getWarnings(s)
    .map((w) => `<div class="warn warn-${w.level}">${w.level === 'bahaya' ? '⚠' : '•'} ${esc(w.text)}</div>`)
    .join('') || '<p class="muted">Tidak ada peringatan saat ini.</p>';
}
