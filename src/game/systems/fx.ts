/**
 * Antrean isyarat suara dan visual. Sistem permainan mendorong isyarat, UI dan audio mengambilnya
 * setelah setiap langkah. Tidak disimpan di save.
 */
export type FxId =
  | 'api'
  | 'craft'
  | 'makan'
  | 'minum'
  | 'alarm'
  | 'predator'
  | 'radio'
  | 'langkah'
  | 'sukses'
  | 'gagal'
  | 'tidur'
  | 'air'
  | 'buka'
  | 'mati'
  | 'akhir';

let queue: FxId[] = [];

export function pushFx(id: FxId): void {
  queue.push(id);
}

export function drainFx(): FxId[] {
  const out = queue;
  queue = [];
  return out;
}
