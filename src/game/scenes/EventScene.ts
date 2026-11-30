import Phaser from 'phaser';
import { bridge } from '../bridge';

const NIGHT: Record<string, number> = { pagi: 0.08, siang: 0, sore: 0.2, malam: 0.48 };
const RAIN: Record<string, number> = { hujan_ringan: 90, hujan_deras: 190, badai: 260 };

/**
 * Lapisan suasana di atas peta: gelap malam, hujan, kabut, kilat badai, cahaya anomali, dan
 * kilatan singkat saat kejadian darurat. Bekerja di koordinat layar.
 */
export class EventScene extends Phaser.Scene {
  private night!: Phaser.GameObjects.Rectangle;
  private tint!: Phaser.GameObjects.Rectangle;
  private fog!: Phaser.GameObjects.TileSprite;
  private rain!: Phaser.GameObjects.Graphics;
  private flashRect!: Phaser.GameObjects.Rectangle;
  private drops: { x: number; y: number; v: number; l: number }[] = [];
  private nextBolt = 4;
  private t = 0;

  constructor() {
    super('event');
  }

  create(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.tint = this.add.rectangle(0, 0, w, h, 0x000000, 0).setOrigin(0);
    this.fog = this.add.tileSprite(0, 0, w, h, 'fog').setOrigin(0).setAlpha(0.1);
    this.rain = this.add.graphics();
    this.night = this.add.rectangle(0, 0, w, h, 0x02050a, 0).setOrigin(0);
    this.flashRect = this.add.rectangle(0, 0, w, h, 0xffffff, 0).setOrigin(0);
    this.scale.on('resize', (size: Phaser.Structs.Size) => {
      for (const r of [this.tint, this.night, this.flashRect]) r.setSize(size.width, size.height);
      this.fog.setSize(size.width, size.height);
    });
    bridge.onChange(() => this.apply());
    bridge.onFlash((k) => this.flash(k));
    this.apply();
  }

  private apply(): void {
    const s = bridge.state;
    const weather = s && !bridge.title ? s.weather : 'berawan';
    const phase = s && !bridge.title ? s.phase : 'sore';
    this.night.setFillStyle(0x02050a, NIGHT[phase] ?? 0);
    const tint = weather === 'kabut_anomali' || s?.candra === 'aktif' ? [0x6a3aa8, weather === 'kabut_anomali' ? 0.2 : 0.08] : weather === 'badai' ? [0x1a2440, 0.25] : weather === 'hujan_deras' ? [0x14243a, 0.15] : [0, 0];
    this.tint.setFillStyle(tint[0], tint[1]);
    this.fog.setAlpha(weather === 'kabut_anomali' ? 0.55 : weather === 'hujan_deras' || weather === 'badai' ? 0.22 : bridge.title ? 0.3 : 0.08);
    this.fog.setTint(weather === 'kabut_anomali' ? 0xc9a8ff : 0xffffff);
    const want = RAIN[weather] ?? 0;
    const w = this.scale.width;
    const h = this.scale.height;
    while (this.drops.length < want) this.drops.push({ x: Math.random() * w, y: Math.random() * h, v: 0.6 + Math.random() * 0.6, l: 8 + Math.random() * 10 });
    this.drops.length = want;
  }

  private flash(kind: string): void {
    if (bridge.reduceMotion) return;
    const color = kind === 'predator' ? 0xb02a1e : kind === 'alarm' ? 0xd9822b : kind === 'radio' ? 0x9b6fd1 : kind === 'mati' ? 0x000000 : 0xffffff;
    this.flashRect.setFillStyle(color, kind === 'mati' ? 0.6 : 0.28);
    this.tweens.add({ targets: this.flashRect, fillAlpha: 0, duration: kind === 'mati' ? 2000 : 700, ease: 'Quad.easeOut' });
  }

  update(_time: number, delta: number): void {
    const dt = delta / 1000;
    this.t += dt;
    const still = bridge.reduceMotion;
    if (!still) {
      this.fog.tilePositionX += dt * 8;
      this.fog.tilePositionY += dt * 2;
    }
    const s = bridge.state;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.rain.clear();
    if (this.drops.length) {
      const w = this.scale.width;
      const h = this.scale.height;
      const wind = s?.weather === 'badai' ? 0.5 : 0.18;
      this.rain.lineStyle(1 * dpr, 0xbfd8ea, 0.35);
      for (const d of this.drops) {
        if (!still) {
          d.y += d.v * 900 * dt * dpr;
          d.x += d.v * 900 * dt * wind * dpr;
          if (d.y > h) {
            d.y = -20;
            d.x = Math.random() * w;
          }
          if (d.x > w) d.x -= w;
        }
        this.rain.lineBetween(d.x, d.y, d.x + d.l * wind * dpr, d.y + d.l * dpr);
      }
    }
    if (s?.weather === 'badai' && !bridge.title && !still) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.nextBolt = 3 + Math.random() * 6;
        this.flashRect.setFillStyle(0xe8f0ff, 0.35);
        this.tweens.add({ targets: this.flashRect, fillAlpha: 0, duration: 260 });
      }
    }
  }
}
