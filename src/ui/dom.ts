/** Utilitas kecil untuk UI: escape HTML, paragraf, label risiko, ikon. */
import type { RiskLabel, StatId } from '../game/types';

export function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function paras(text: string): string {
  return text
    .split(/\n\n+/)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function riskPill(r: RiskLabel | undefined): string {
  if (!r) return '';
  const cls = r === 'Aman' ? 'ok' : r === 'Berisiko' ? 'warn' : 'danger';
  return `<span class="pill pill-${cls}">${r}</span>`;
}

export const STAT_LABEL: Record<StatId, string> = {
  energi: 'Energi',
  kenyang: 'Kenyang',
  hidrasi: 'Hidrasi',
  suhu: 'Suhu',
  kesehatan: 'Kesehatan',
  moral: 'Moral',
  kebersihan: 'Bersih',
};

export const STAT_ICON: Record<StatId, string> = {
  energi: '⚡',
  kenyang: '🍖',
  hidrasi: '💧',
  suhu: '🌡',
  kesehatan: '❤',
  moral: '✦',
  kebersihan: '🫧',
};

export function bar(value: number, cls = ''): string {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return `<span class="bar ${cls}"><span style="width:${v}%"></span></span>`;
}

/** Kelas warna untuk nilai status (suhu punya zona nyaman di tengah). */
export function statTone(stat: StatId, v: number): string {
  if (stat === 'suhu') {
    if (v < 30 || v > 76) return 'danger';
    if (v < 40 || v > 66) return 'warn';
    return 'ok';
  }
  if (v < 25) return 'danger';
  if (v < 45) return 'warn';
  return 'ok';
}
