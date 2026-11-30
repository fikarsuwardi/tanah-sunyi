/**
 * Lukisan Pulau Seruni dengan Canvas 2D, sekali saat boot: laut malam, pasir vulkanik, hutan
 * tropis, kawah berasap, rawa, tebing, desa, dan kubah Candra. Tidak ada file gambar.
 */
export const WORLD_W = 1000;
export const WORLD_H = 700;

/** Garis pantai searah jarum jam. Teluk Bulan adalah lekukan di selatan. */
const COAST: [number, number][] = [
  [150, 410], [168, 300], [196, 222], [186, 150], [258, 104], [362, 116], [452, 112], [560, 126], [664, 138], [744, 168],
  [812, 210], [852, 262], [858, 332], [838, 400], [868, 462], [858, 532], [802, 590], [724, 622], [690, 646], [654, 604],
  [610, 572], [562, 600], [522, 642], [440, 652], [362, 642], [300, 620], [230, 594], [180, 534], [152, 466],
];

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function coastPath(ctx: CanvasRenderingContext2D, rnd: () => number, inset = 0): void {
  const cx = 520;
  const cy = 390;
  const pts = COAST.map(([x, y]) => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    const k = (d - inset) / d;
    return [cx + dx * k + (rnd() - 0.5) * 6, cy + dy * k + (rnd() - 0.5) * 6] as [number, number];
  });
  ctx.beginPath();
  const n = pts.length;
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[n - 1], pts[0]);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  ctx.closePath();
}

function blob(ctx: CanvasRenderingContext2D, rnd: () => number, x: number, y: number, r: number, wobble = 0.3, steps = 14): void {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r * (1 - wobble / 2 + rnd() * wobble);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr * 0.75;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function paintIsland(scale = 1.6): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(WORLD_W * scale);
  c.height = Math.round(WORLD_H * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  const rnd = mulberry(1987);

  // Laut.
  const sea = ctx.createRadialGradient(520, 390, 80, 520, 390, 640);
  sea.addColorStop(0, '#12354a');
  sea.addColorStop(0.55, '#0a2232');
  sea.addColorStop(1, '#040b12');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.strokeStyle = 'rgba(120,180,210,0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 160; i++) {
    const x = rnd() * WORLD_W;
    const y = rnd() * WORLD_H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 10, y - 3, x + 22, y);
    ctx.stroke();
  }

  // Pulau kecil di seberang Selat Karam.
  ctx.fillStyle = '#2a2a2c';
  blob(ctx, rnd, 952, 268, 34, 0.4);
  ctx.fill();
  ctx.fillStyle = '#1a3524';
  blob(ctx, rnd, 955, 266, 22, 0.4);
  ctx.fill();

  // Air dangkal di sekitar pantai.
  for (const [w, a] of [[70, 0.12], [40, 0.18], [18, 0.22]] as const) {
    coastPath(ctx, mulberry(7), -4);
    ctx.strokeStyle = `rgba(52,140,150,${a})`;
    ctx.lineWidth = w;
    ctx.stroke();
  }

  // Daratan: pasir vulkanik, lalu hutan di dalamnya.
  coastPath(ctx, mulberry(7));
  ctx.fillStyle = '#3b3631';
  ctx.fill();
  ctx.save();
  coastPath(ctx, mulberry(7));
  ctx.clip();
  const land = ctx.createLinearGradient(150, 110, 860, 650);
  land.addColorStop(0, '#1d3a27');
  land.addColorStop(0.5, '#15301f');
  land.addColorStop(1, '#10261a');
  ctx.fillStyle = land;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Kanopi hutan.
  const greens = ['#1f4a2c', '#173a24', '#24502f', '#122d1c', '#2a5a34'];
  for (let i = 0; i < 2600; i++) {
    const x = 150 + rnd() * 720;
    const y = 100 + rnd() * 560;
    const r = 3 + rnd() * 8;
    ctx.fillStyle = greens[Math.floor(rnd() * greens.length)];
    ctx.globalAlpha = 0.35 + rnd() * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Garis pasir pantai.
  coastPath(ctx, mulberry(7));
  ctx.strokeStyle = '#4a443c';
  ctx.lineWidth = 24;
  ctx.stroke();
  coastPath(ctx, mulberry(7));
  ctx.strokeStyle = 'rgba(90,84,74,0.6)';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Lereng gunung dan kawah.
  const ash = ctx.createRadialGradient(452, 236, 10, 452, 250, 210);
  ash.addColorStop(0, '#6d6872');
  ash.addColorStop(0.35, '#4b4850');
  ash.addColorStop(0.7, 'rgba(58,56,62,0.55)');
  ash.addColorStop(1, 'rgba(40,40,44,0)');
  ctx.fillStyle = ash;
  ctx.fillRect(220, 40, 470, 420);
  ctx.strokeStyle = 'rgba(30,28,32,0.5)';
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2;
    const r0 = 40 + rnd() * 20;
    const r1 = 110 + rnd() * 90;
    ctx.lineWidth = 1 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(452 + Math.cos(a) * r0, 236 + Math.sin(a) * r0 * 0.7);
    ctx.lineTo(452 + Math.cos(a) * r1, 236 + Math.sin(a) * r1 * 0.7);
    ctx.stroke();
  }
  ctx.fillStyle = '#1c1517';
  ctx.beginPath();
  ctx.ellipse(452, 226, 44, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  const glow = ctx.createRadialGradient(452, 228, 2, 452, 228, 60);
  glow.addColorStop(0, 'rgba(255,140,60,0.85)');
  glow.addColorStop(0.4, 'rgba(255,100,40,0.35)');
  glow.addColorStop(1, 'rgba(255,80,30,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(380, 160, 150, 140);
  ctx.strokeStyle = 'rgba(255,120,50,0.5)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(452, 236);
    ctx.quadraticCurveTo(452 + (rnd() - 0.5) * 80, 270, 452 + (rnd() - 0.5) * 140, 300 + rnd() * 40);
    ctx.stroke();
  }

  // Tebing Angin: punggungan batu di barat laut.
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#4f4f55' : '#3c3c42';
    ctx.beginPath();
    const x = 190 + i * 18 + rnd() * 10;
    const y = 150 + rnd() * 60;
    ctx.moveTo(x, y + 40);
    ctx.lineTo(x + 12 + rnd() * 10, y - 20 - rnd() * 20);
    ctx.lineTo(x + 30, y + 40);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#8b8a90';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(250, 178);
  ctx.lineTo(246, 140);
  ctx.moveTo(240, 150);
  ctx.lineTo(254, 150);
  ctx.stroke();

  // Gua Kupu-Kupu.
  ctx.fillStyle = '#0b0b0d';
  ctx.beginPath();
  ctx.ellipse(212, 356, 16, 11, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#4b4a50';
  blob(ctx, rnd, 214, 340, 26, 0.3);
  ctx.globalAlpha = 0.5;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Sungai dari lereng ke teluk dan rawa.
  ctx.strokeStyle = 'rgba(70,140,170,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(470, 300);
  ctx.bezierCurveTo(520, 380, 560, 470, 606, 566);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(500, 290);
  ctx.bezierCurveTo(560, 330, 610, 370, 650, 410);
  ctx.stroke();

  // Rawa Hitam.
  ctx.fillStyle = '#16302c';
  blob(ctx, rnd, 664, 420, 70, 0.4, 18);
  ctx.fill();
  ctx.fillStyle = 'rgba(10,30,32,0.9)';
  for (let i = 0; i < 18; i++) {
    blob(ctx, rnd, 620 + rnd() * 90, 395 + rnd() * 50, 6 + rnd() * 10, 0.5, 9);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(110,200,220,0.18)';
  for (let i = 0; i < 30; i++) {
    ctx.beginPath();
    ctx.arc(620 + rnd() * 90, 395 + rnd() * 50, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fasilitas Candra.
  const halo = ctx.createRadialGradient(640, 214, 4, 640, 214, 70);
  halo.addColorStop(0, 'rgba(160,110,220,0.45)');
  halo.addColorStop(1, 'rgba(160,110,220,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(560, 140, 160, 150);
  ctx.fillStyle = '#4a4e55';
  ctx.fillRect(612, 196, 56, 34);
  ctx.fillRect(600, 214, 20, 20);
  ctx.fillStyle = '#6b707a';
  ctx.beginPath();
  ctx.arc(640, 200, 16, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#2a2c30';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(590, 186, 90, 56);

  // Desa Terlantar.
  for (let i = 0; i < 7; i++) {
    const x = 780 + (i % 4) * 14 + rnd() * 4;
    const y = 466 + Math.floor(i / 4) * 16 + rnd() * 4;
    ctx.fillStyle = '#5b402b';
    ctx.fillRect(x, y, 10, 8);
    ctx.fillStyle = '#7a5537';
    ctx.beginPath();
    ctx.moveTo(x - 2, y);
    ctx.lineTo(x + 5, y - 6);
    ctx.lineTo(x + 12, y);
    ctx.fill();
  }
  ctx.restore();

  // Bangkai Nusantara-7 di karang dekat Pantai Karam.
  ctx.save();
  ctx.translate(262, 628);
  ctx.rotate(-0.35);
  ctx.fillStyle = '#2b2522';
  ctx.fillRect(-30, -7, 60, 14);
  ctx.fillStyle = '#4a3a30';
  ctx.fillRect(-8, -14, 18, 8);
  ctx.restore();

  // Cahaya dari barat laut dan vinyet.
  const light = ctx.createRadialGradient(340, 220, 20, 340, 220, 520);
  light.addColorStop(0, 'rgba(255,240,210,0.07)');
  light.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  const vig = ctx.createRadialGradient(500, 360, 300, 500, 360, 720);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  return c;
}

/** Kuas lembut untuk menghapus kabut di sekitar lokasi yang sudah ditemukan. */
export function paintBrush(r = 120): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = r * 2;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(r, r, r * 0.2, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, r * 2, r * 2);
  return c;
}

/** Tekstur kabut berulang. */
export function paintFog(size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = mulberry(31);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 20 + rnd() * 50;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, 'rgba(255,255,255,0.22)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r + dx, y - r + dy, r * 2, r * 2);
      }
    }
  }
  return c;
}
