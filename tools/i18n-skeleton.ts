/**
 * Alat penerjemah: tulis kerangka teks (bahasa sumber) dari setiap file data, atau periksa
 * terjemahan yang belum lengkap. Pakai: npx vite-node tools/i18n-skeleton.ts <folder-keluaran>
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { extractText } from '../src/i18n/overlay';

const DATA = join(__dirname, '../src/data');
const out = process.argv[2];
mkdirSync(out, { recursive: true });
for (const f of readdirSync(DATA).filter((n) => n.endsWith('.json'))) {
  const src = JSON.parse(readFileSync(join(DATA, f), 'utf8'));
  const sk = extractText(src, f === 'knowledge.json');
  writeFileSync(join(out, f), JSON.stringify(sk ?? {}, null, 1));
}
console.log('kerangka ditulis ke', out);
