/**
 * Peringatan dini. Setiap bahaya yang bisa membunuh diumumkan sebelum terjadi, dengan bahasa
 * manusia, bukan angka.
 */
import type { GameState, Warning } from '../types';
import { SCENARIO } from './data';
import { atBase, carryLimit, carryWeight, count, have, stored } from './inventory';
import { ambientTemp, sheltered } from './survival';
import { canForecast, upcomingStorm } from './weather';
import { companions } from './relationship';
import { charName } from './data';

function total(s: GameState, ids: string[]): number {
  return ids.reduce((n, id) => n + count(s, id) + stored(s, id), 0);
}

export function getWarnings(s: GameState): Warning[] {
  const w: Warning[] = [];
  const st = s.stats;
  const cleanWater = ['air_hujan', 'air_matang', 'kelapa'];
  const waterNow = cleanWater.reduce((n, id) => n + have(s, id), 0) + have(s, 'air_kotor');
  const waterAll = total(s, cleanWater) + total(s, ['air_kotor']);
  if (st.hidrasi < 15) w.push({ id: 'air', level: 'bahaya', text: 'Dehidrasi sedang merusak tubuhmu. Minum sekarang, apa pun risikonya.' });
  else if (st.hidrasi < 35 && waterNow === 0)
    w.push({ id: 'air', level: 'bahaya', text: waterAll > 0 ? 'Kamu hampir kehabisan cairan dan airmu ada di basis. Pulang dan minum sebelum malam.' : 'Kamu akan kehabisan air sebelum besok. Tanpa air, perjalanan jauh berisiko menyebabkan dehidrasi parah.' });
  else if (waterAll < 2 && st.hidrasi < 60) w.push({ id: 'air', level: 'waspada', text: 'Persediaan air tinggal sedikit. Besok kamu bisa kehabisan air.' });

  const foods = ['beri', 'kelapa', 'ikan', 'ikan_bakar', 'daging_mentah', 'daging_matang', 'daging_asap', 'ransum'];
  const foodAll = total(s, foods);
  if (st.kenyang < 12) w.push({ id: 'makan', level: 'bahaya', text: 'Kelaparan mulai menguras kesehatanmu. Makan apa saja.' });
  else if (st.kenyang < 30 && foodAll === 0) w.push({ id: 'makan', level: 'waspada', text: 'Tidak ada makanan tersisa. Tenagamu akan turun cepat. Memancing di teluk adalah sumber paling stabil.' });

  if (st.suhu < 30) w.push({ id: 'suhu', level: 'bahaya', text: 'Hipotermia mengancam. Cari shelter, nyalakan api, atau masuk ke gua.' });
  else if (st.suhu > 76) w.push({ id: 'suhu', level: 'bahaya', text: 'Tubuhmu terlalu panas. Berteduh dan minum sebelum terkena heatstroke.' });
  else if ((s.phase === 'sore' || s.phase === 'malam') && !sheltered(s)) {
    const night = ambientTemp({ ...s, phase: 'malam' } as GameState);
    if (night < 30) w.push({ id: 'suhu', level: 'waspada', text: 'Malam ini akan dingin. Tanpa shelter dan api, suhu tubuhmu bisa turun ke tingkat berbahaya.' });
  }

  if (s.warnedCritical) w.push({ id: 'sehat', level: 'bahaya', text: 'Kamu di ambang kematian. Satu pukulan lagi akan fatal. Jangan ambil risiko apa pun.' });
  else if (st.kesehatan < 30) w.push({ id: 'sehat', level: 'bahaya', text: 'Kesehatanmu kritis. Istirahat, obati luka, dan jauhi perjalanan berbahaya.' });
  if (s.conditions.infeksi) w.push({ id: 'infeksi', level: 'bahaya', text: 'Infeksi menguras kesehatan setiap fase. Butuh obat atau ramuan herbal.' });
  if (s.conditions.luka) w.push({ id: 'luka', level: 'waspada', text: 'Luka terbuka. Jaga kebersihan agar tidak terinfeksi, obati dengan obat atau herbal.' });
  if (s.conditions.keracunan) w.push({ id: 'racun', level: 'waspada', text: 'Keracunan: kamu kehilangan cairan. Minum air bersih.' });
  if (st.kebersihan < 20) w.push({ id: 'bersih', level: 'waspada', text: 'Tubuhmu sangat kotor. Risiko infeksi naik tajam.' });
  if (st.energi < 15) w.push({ id: 'energi', level: 'waspada', text: 'Kamu sangat lelah: aksi berkurang dan risiko gagal naik. Istirahat atau tidur.' });
  if (st.moral < 20) w.push({ id: 'moral', level: 'waspada', text: 'Moralmu runtuh. Keputusan sulit lebih mungkin gagal. Habiskan waktu dengan orang lain, atau pandangi foto Nadia.' });

  const storm = upcomingStorm(s, 1);
  if (storm && storm.weather === 'badai') {
    if (canForecast(s) || s.flags.badai_diramal) w.push({ id: 'badai', level: 'bahaya', text: `Badai besar akan datang ${storm.day === s.day ? 'hari ini' : 'besok'} ${storm.phase}. Kuatkan shelter dan simpan persediaan.` });
    else w.push({ id: 'badai', level: 'waspada', text: 'Udara terasa berat dan burung-burung terbang rendah. Cuaca buruk mungkin datang.' });
  }
  if (s.weather === 'badai') w.push({ id: 'cuaca', level: 'waspada', text: 'Badai: perjalanan berbahaya dan shelter bisa rusak.' });
  if (s.weather === 'gelombang_ekstrem') w.push({ id: 'cuaca', level: 'waspada', text: 'Gelombang ekstrem: pantai, teluk, dan selat berbahaya.' });

  if (s.day >= SCENARIO.anomalyWarnFrom && s.candra !== 'mati') {
    const left = SCENARIO.deadlineDay - s.day;
    w.push({
      id: 'anomali',
      level: left <= 3 ? 'bahaya' : 'waspada',
      text: left <= 0 ? 'Badai anomali tiba malam ini. Tinggalkan pulau atau hentikan Candra sekarang.' : `Badai anomali tiba dalam ${left} hari, di akhir hari ke-${SCENARIO.deadlineDay}. Tinggalkan pulau atau hentikan Candra sebelum itu.`,
    });
  }
  for (const id of companions(s)) {
    if (s.allies[id].health < 30) w.push({ id: `sekutu_${id}`, level: 'waspada', text: `${charName(id)} sangat lemah. Pastikan ada makanan dan air di simpanan basis.` });
  }
  if ((s.structures.shelter?.durability ?? 100) < 30) w.push({ id: 'shelter', level: 'waspada', text: 'Shelter hampir roboh. Perbaiki sebelum hujan berikutnya.' });
  if (carryWeight(s) > carryLimit(s)) w.push({ id: 'berat', level: 'waspada', text: 'Tasmu terlalu berat. Perjalanan lebih melelahkan.' });
  if (s.rescueDay > 0) w.push({ id: 'selamat', level: 'waspada', text: `Kapal penyelamat akan tiba di Teluk Bulan pada pagi hari ke-${s.rescueDay}.` });
  if (!atBase(s) && s.phase === 'malam' && companions(s).length) w.push({ id: 'jauh', level: 'waspada', text: 'Kamu jauh dari basis malam ini.' });
  return w;
}
