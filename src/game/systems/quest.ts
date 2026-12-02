/** Quest dan progresi cerita: langkah selesai otomatis saat syaratnya terpenuhi. */
import type { GameState, QuestStatus } from '../types';
import { QUESTS, QUEST_LIST } from './data';
import { addLog } from './util';
import { applyEffects, checkConditions } from './events';
import { pushFx } from './fx';
import { L } from '../../i18n/lang';

export function setQuest(s: GameState, id: string, v: QuestStatus | number): void {
  const def = QUESTS[id];
  if (!def) return;
  const q = (s.quests[id] ??= { status: 'inactive', step: 0 });
  if (typeof v === 'number') {
    if (q.status === 'inactive') q.status = 'active';
    q.step = Math.max(q.step, v);
    return;
  }
  if (q.status === v || q.status === 'done') return;
  if (v === 'active' && q.status !== 'inactive') return;
  q.status = v;
  if (v === 'active') addLog(s, L(`Tujuan baru: ${def.title}.`, `New goal: ${def.title}.`), 'cerita');
  if (v === 'done') {
    q.step = def.steps.length;
    addLog(s, L(`Tujuan selesai: ${def.title}.`, `Goal complete: ${def.title}.`), 'baik');
    pushFx('sukses');
  }
  if (v === 'failed') addLog(s, L(`Tujuan gagal: ${def.title}.`, `Goal failed: ${def.title}.`), 'buruk');
}

/** Periksa semua quest aktif dan majukan langkah yang sudah terpenuhi. */
export function updateQuests(s: GameState): void {
  for (const def of QUEST_LIST) {
    const q = s.quests[def.id];
    if (!q || q.status !== 'active') continue;
    let guard = 0;
    while (q.step < def.steps.length && guard++ < 10) {
      const step = def.steps[q.step];
      if (!step.complete || !checkConditions(s, step.complete)) break;
      q.step += 1;
      applyEffects(s, step.effects);
    }
    if (q.step >= def.steps.length && q.status === 'active') setQuest(s, def.id, 'done');
  }
}

export interface Objective {
  id: string;
  title: string;
  type: 'utama' | 'pribadi';
  text: string;
  hint: string;
  step: number;
  total: number;
  status: QuestStatus;
}

export function objectives(s: GameState): Objective[] {
  const out: Objective[] = [];
  for (const def of QUEST_LIST) {
    const q = s.quests[def.id];
    if (!q || q.status === 'inactive') continue;
    const step = def.steps[Math.min(q.step, def.steps.length - 1)];
    out.push({ id: def.id, title: def.title, type: def.type, text: q.status === 'done' ? L('Selesai.', 'Done.') : step.text, hint: q.status === 'done' ? def.desc : step.hint, step: q.step, total: def.steps.length, status: q.status });
  }
  return out.sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || Number(a.type === 'pribadi') - Number(b.type === 'pribadi'));
}
