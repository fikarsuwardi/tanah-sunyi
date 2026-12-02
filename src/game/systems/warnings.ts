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
import { L } from '../../i18n/lang';
import { phaseLabel } from './util';

function total(s: GameState, ids: string[]): number {
  return ids.reduce((n, id) => n + count(s, id) + stored(s, id), 0);
}

export function getWarnings(s: GameState): Warning[] {
  const w: Warning[] = [];
  const st = s.stats;
  const cleanWater = ['air_hujan', 'air_matang', 'kelapa'];
  const waterNow = cleanWater.reduce((n, id) => n + have(s, id), 0) + have(s, 'air_kotor');
  const waterAll = total(s, cleanWater) + total(s, ['air_kotor']);
  if (st.hidrasi < 15) w.push({ id: 'air', level: 'bahaya', text: L('Dehidrasi sedang merusak tubuhmu. Minum sekarang, apa pun risikonya.', 'Dehydration is damaging your body. Drink now, whatever the risk.') });
  else if (st.hidrasi < 35 && waterNow === 0)
    w.push({ id: 'air', level: 'bahaya', text: waterAll > 0 ? L('Kamu hampir kehabisan cairan dan airmu ada di basis. Pulang dan minum sebelum malam.', 'You are almost out of fluids and your water is at the base. Go back and drink before night.') : L('Kamu akan kehabisan air sebelum besok. Tanpa air, perjalanan jauh berisiko menyebabkan dehidrasi parah.', 'You will run out of water before tomorrow. Without water, a long walk risks severe dehydration.') });
  else if (waterAll < 2 && st.hidrasi < 60) w.push({ id: 'air', level: 'waspada', text: L('Persediaan air tinggal sedikit. Besok kamu bisa kehabisan air.', 'Your water is running low. You could run out tomorrow.') });

  const foods = ['beri', 'kelapa', 'ikan', 'ikan_bakar', 'daging_mentah', 'daging_matang', 'daging_asap', 'ransum'];
  const foodAll = total(s, foods);
  if (st.kenyang < 12) w.push({ id: 'makan', level: 'bahaya', text: L('Kelaparan mulai menguras kesehatanmu. Makan apa saja.', 'Hunger is draining your health. Eat anything.') });
  else if (st.kenyang < 30 && foodAll === 0) w.push({ id: 'makan', level: 'waspada', text: L('Tidak ada makanan tersisa. Tenagamu akan turun cepat. Memancing di teluk adalah sumber paling stabil.', 'No food left. Your energy will drop fast. Fishing in the bay is the most reliable source.') });

  if (st.suhu < 30) w.push({ id: 'suhu', level: 'bahaya', text: L('Hipotermia mengancam. Cari shelter, nyalakan api, atau masuk ke gua.', 'Hypothermia is setting in. Find shelter, light a fire, or get into the cave.') });
  else if (st.suhu > 76) w.push({ id: 'suhu', level: 'bahaya', text: L('Tubuhmu terlalu panas. Berteduh dan minum sebelum terkena heatstroke.', 'You are overheating. Find shade and drink before heatstroke hits.') });
  else if ((s.phase === 'sore' || s.phase === 'malam') && !sheltered(s)) {
    const night = ambientTemp({ ...s, phase: 'malam' } as GameState);
    if (night < 30) w.push({ id: 'suhu', level: 'waspada', text: L('Malam ini akan dingin. Tanpa shelter dan api, suhu tubuhmu bisa turun ke tingkat berbahaya.', 'Tonight will be cold. Without shelter and fire, your body temperature can drop to a dangerous level.') });
  }

  if (s.warnedCritical) w.push({ id: 'sehat', level: 'bahaya', text: L('Kamu di ambang kematian. Satu pukulan lagi akan fatal. Jangan ambil risiko apa pun.', 'You are on the edge of death. One more blow will be fatal. Take no risks at all.') });
  else if (st.kesehatan < 30) w.push({ id: 'sehat', level: 'bahaya', text: L('Kesehatanmu kritis. Istirahat, obati luka, dan jauhi perjalanan berbahaya.', 'Your health is critical. Rest, treat wounds, and avoid dangerous trips.') });
  if (s.conditions.infeksi) w.push({ id: 'infeksi', level: 'bahaya', text: L('Infeksi menguras kesehatan setiap fase. Butuh obat atau ramuan herbal.', 'Infection drains your health every phase. You need medicine or an herbal remedy.') });
  if (s.conditions.luka) w.push({ id: 'luka', level: 'waspada', text: L('Luka terbuka. Jaga kebersihan agar tidak terinfeksi, obati dengan obat atau herbal.', 'Open wound. Stay clean so it does not get infected, treat it with medicine or herbs.') });
  if (s.conditions.keracunan) w.push({ id: 'racun', level: 'waspada', text: L('Keracunan: kamu kehilangan cairan. Minum air bersih.', 'Poisoned: you are losing fluids. Drink clean water.') });
  if (st.kebersihan < 20) w.push({ id: 'bersih', level: 'waspada', text: L('Tubuhmu sangat kotor. Risiko infeksi naik tajam.', 'You are filthy. The risk of infection rises sharply.') });
  if (st.energi < 15) w.push({ id: 'energi', level: 'waspada', text: L('Kamu sangat lelah: aksi berkurang dan risiko gagal naik. Istirahat atau tidur.', 'You are exhausted: fewer actions and a higher chance of failure. Rest or sleep.') });
  if (st.moral < 20) w.push({ id: 'moral', level: 'waspada', text: L('Moralmu runtuh. Keputusan sulit lebih mungkin gagal. Habiskan waktu dengan orang lain, atau pandangi foto Nadia.', 'Your morale is collapsing. Hard choices are more likely to fail. Spend time with someone, or look at the photo of Nadia.') });

  const storm = upcomingStorm(s, 1);
  if (storm && storm.weather === 'badai') {
    if (canForecast(s) || s.flags.badai_diramal) w.push({ id: 'badai', level: 'bahaya', text: L(`Badai besar akan datang ${storm.day === s.day ? 'hari ini' : 'besok'} ${phaseLabel(storm.phase).toLowerCase()}. Kuatkan shelter dan simpan persediaan.`, `A great storm is coming ${storm.day === s.day ? 'today' : 'tomorrow'}, ${phaseLabel(storm.phase).toLowerCase()}. Reinforce the shelter and store your supplies.`) });
    else w.push({ id: 'badai', level: 'waspada', text: L('Udara terasa berat dan burung-burung terbang rendah. Cuaca buruk mungkin datang.', 'The air feels heavy and the birds fly low. Bad weather may be coming.') });
  }
  if (s.flags.gempa_kawah && !s.flags.letusan_terjadi)
    w.push({ id: 'letusan', level: 'bahaya', text: L('Kawah Abadi bisa meletus dalam satu atau dua hari. Jauhi kawah, Fasilitas Candra, dan Tebing Angin, atau berlindung di gua.', 'The Eternal Crater could erupt within a day or two. Stay away from the crater, the Candra Facility, and Wind Cliff, or shelter in the cave.') });
  if (s.flags.kawah_tertutup) w.push({ id: 'abu', level: 'waspada', text: L('Abu letusan menutup jalan ke Kawah Abadi sampai reda.', 'Volcanic ash blocks the way to the Eternal Crater until it settles.') });
  if (s.weather === 'badai') w.push({ id: 'cuaca', level: 'waspada', text: L('Badai: perjalanan berbahaya dan shelter bisa rusak.', 'Storm: travel is dangerous and the shelter can be damaged.') });
  if (s.weather === 'gelombang_ekstrem') w.push({ id: 'cuaca', level: 'waspada', text: L('Gelombang ekstrem: pantai, teluk, dan selat berbahaya.', 'Extreme waves: the beach, the bay, and the strait are dangerous.') });

  if (s.day >= SCENARIO.anomalyWarnFrom && s.candra !== 'mati') {
    const left = SCENARIO.deadlineDay - s.day;
    w.push({
      id: 'anomali',
      level: left <= 3 ? 'bahaya' : 'waspada',
      text: left <= 0 ? L('Badai anomali tiba malam ini. Tinggalkan pulau atau hentikan Candra sekarang.', 'The anomaly storm arrives tonight. Leave the island or stop Candra now.') : L(`Badai anomali tiba dalam ${left} hari, di akhir hari ke-${SCENARIO.deadlineDay}. Tinggalkan pulau atau hentikan Candra sebelum itu.`, `The anomaly storm arrives in ${left} ${left === 1 ? 'day' : 'days'}, at the end of day ${SCENARIO.deadlineDay}. Leave the island or stop Candra before then.`),
    });
  }
  for (const id of companions(s)) {
    if (s.allies[id].health < 30) w.push({ id: `sekutu_${id}`, level: 'waspada', text: L(`${charName(id)} sangat lemah. Pastikan ada makanan dan air di simpanan basis.`, `${charName(id)} is very weak. Make sure there is food and water in the base storage.`) });
  }
  if ((s.structures.shelter?.durability ?? 100) < 30) w.push({ id: 'shelter', level: 'waspada', text: L('Shelter hampir roboh. Perbaiki sebelum hujan berikutnya.', 'The shelter is about to collapse. Repair it before the next rain.') });
  if (carryWeight(s) > carryLimit(s)) w.push({ id: 'berat', level: 'waspada', text: L('Tasmu terlalu berat. Perjalanan lebih melelahkan.', 'Your bag is too heavy. Travel tires you more.') });
  if (s.rescueDay > 0) w.push({ id: 'selamat', level: 'waspada', text: L(`Kapal penyelamat akan tiba di Teluk Bulan pada pagi hari ke-${s.rescueDay}.`, `A rescue ship will reach Moon Bay on the morning of day ${s.rescueDay}.`) });
  if (!atBase(s) && s.phase === 'malam' && companions(s).length) w.push({ id: 'jauh', level: 'waspada', text: L('Kamu jauh dari basis malam ini.', 'You are far from your base tonight.') });
  return w;
}
