import Phaser from 'phaser';
import { bridge } from '../bridge';
import { LOCATIONS, LOCATION_LIST } from '../systems/data';
import { isUnlocked, travelOptions } from '../systems/exploration';
import { WORLD_H, WORLD_W } from './islandArt';

const TERRAIN_COLOR: Record<string, number> = {
  pantai: 0xc9b38a,
  teluk: 0x5fb3c9,
  hutan: 0x5aa86a,
  gua: 0xb4a8d8,
  rawa: 0x4f9a86,
  tebing: 0xa7a7ad,
  fasilitas: 0x9b6fd1,
  kawah: 0xff8a3d,
  desa: 0xd9b26f,
  selat: 0x3b8fb0,
};

/** Peta Pulau Seruni: lokasi yang ditemukan, jalur, kabut, posisi Arun, dan basis. */
export class MapScene extends Phaser.Scene {
  private fog!: Phaser.GameObjects.RenderTexture;
  private paths!: Phaser.GameObjects.Graphics;
  private nodes!: Phaser.GameObjects.Graphics;
  private waves!: Phaser.GameObjects.Graphics;
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private zones = new Map<string, Phaser.GameObjects.Zone>();
  private marker!: Phaser.GameObjects.Arc;
  private pulse!: Phaser.GameObjects.Arc;
  private tent!: Phaser.GameObjects.Text;
  private ui = 1;
  private t = 0;

  constructor() {
    super('map');
  }

  create(): void {
    this.add.image(0, 0, 'island').setOrigin(0).setDisplaySize(WORLD_W, WORLD_H);
    this.waves = this.add.graphics();
    this.paths = this.add.graphics();
    this.fog = this.add.renderTexture(0, 0, WORLD_W, WORLD_H).setOrigin(0);
    this.nodes = this.add.graphics();
    this.pulse = this.add.circle(0, 0, 10, 0xffd28a, 0).setStrokeStyle(2, 0xffd28a, 0.9);
    this.marker = this.add.circle(0, 0, 5, 0xffe6b8, 1);
    this.tent = this.add.text(0, 0, '⛺', { fontSize: '16px' }).setOrigin(0.5, 1);
    for (const loc of LOCATION_LIST) {
      const label = this.add
        .text(loc.x, loc.y, loc.short, { fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#f2ead8', stroke: '#05090d', strokeThickness: 4 })
        .setOrigin(0.5, -0.7);
      this.labels.set(loc.id, label);
      const zone = this.add.zone(loc.x, loc.y, 60, 60).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => {
        const s = bridge.state;
        if (s && !bridge.title && s.discovered.includes(loc.id)) bridge.select(loc.id);
      });
      this.zones.set(loc.id, zone);
    }
    this.scale.on('resize', () => this.layout());
    bridge.onChange(() => this.redraw());
    this.layout();
  }

  private layout(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const fit = Math.min(w / WORLD_W, h / WORLD_H);
    const cover = Math.max(w / WORLD_W, h / WORLD_H);
    const zoom = bridge.title ? cover : fit * 1.02;
    const cam = this.cameras.main;
    cam.setZoom(zoom);
    cam.centerOn(WORLD_W / 2 + 10, WORLD_H / 2 + 20);
    this.ui = dpr / zoom;
    const small = w / dpr < 520;
    for (const [id, t] of this.labels) {
      t.setResolution(dpr).setScale(this.ui * (small ? 0.95 : 1.05));
      this.zones.get(id)!.setSize(44 * this.ui, 44 * this.ui);
    }
    this.tent.setScale(this.ui);
    this.redraw();
  }

  private redraw(): void {
    const s = bridge.state;
    const u = this.ui;
    this.fog.clear();
    this.paths.clear();
    this.nodes.clear();
    if (!s || bridge.title) {
      this.fog.fill(0x03070b, bridge.title ? 0.05 : 0.6);
      for (const t of this.labels.values()) t.setVisible(false);
      this.marker.setVisible(false);
      this.pulse.setVisible(false);
      this.tent.setVisible(false);
      return;
    }
    this.fog.fill(0x03070b, 0.72);
    for (const id of s.discovered) {
      const l = LOCATIONS[id];
      this.fog.erase('fogbrush', l.x - 120, l.y - 120);
    }
    const reachable = new Map(travelOptions(s).map((o) => [o.to, o]));
    const drawn = new Set<string>();
    for (const id of s.discovered) {
      const a = LOCATIONS[id];
      for (const c of a.connections) {
        if (!s.discovered.includes(c.to)) continue;
        const key = [id, c.to].sort().join('|');
        if (drawn.has(key)) continue;
        drawn.add(key);
        const b = LOCATIONS[c.to];
        const fromHere = (id === s.location && reachable.get(c.to)) || (c.to === s.location && reachable.get(id));
        const open = fromHere ? fromHere.ok : true;
        const color = fromHere ? (open ? 0xffd28a : 0xe05a47) : 0xe8e2d4;
        const alpha = fromHere ? 0.9 : 0.28;
        this.dashed(a.x, a.y, b.x, b.y, color, alpha, (fromHere ? 2.2 : 1.4) * u);
      }
    }
    for (const loc of LOCATION_LIST) {
      const label = this.labels.get(loc.id)!;
      const known = s.discovered.includes(loc.id);
      label.setVisible(known);
      if (!known) continue;
      const unlocked = isUnlocked(s, loc.id);
      const color = TERRAIN_COLOR[loc.terrain] ?? 0xffffff;
      const r = 6.5 * u;
      this.nodes.fillStyle(0x05090d, 0.85).fillCircle(loc.x, loc.y, r + 2.5 * u);
      this.nodes.fillStyle(color, unlocked ? 1 : 0.35).fillCircle(loc.x, loc.y, r);
      if (!unlocked) this.nodes.lineStyle(1.5 * u, 0xe05a47, 0.9).strokeCircle(loc.x, loc.y, r + 1.5 * u);
      label.setText(unlocked ? loc.short : `${loc.short} 🔒`);
      label.setColor(loc.id === s.location ? '#ffd28a' : '#f2ead8');
    }
    const here = LOCATIONS[s.location];
    this.marker.setPosition(here.x, here.y).setRadius(3.5 * u).setVisible(true);
    this.pulse.setPosition(here.x, here.y).setVisible(true);
    const base = LOCATIONS[s.baseCamp];
    this.tent.setPosition(base.x + 12 * u, base.y - 4 * u).setVisible(true);
  }

  private dashed(x1: number, y1: number, x2: number, y2: number, color: number, alpha: number, width: number): void {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const dash = 7 * this.ui;
    const gap = 5 * this.ui;
    const nx = (x2 - x1) / len;
    const ny = (y2 - y1) / len;
    this.paths.lineStyle(width, color, alpha);
    for (let d = 0; d < len; d += dash + gap) {
      const e = Math.min(len, d + dash);
      this.paths.lineBetween(x1 + nx * d, y1 + ny * d, x1 + nx * e, y1 + ny * e);
    }
  }

  update(_time: number, delta: number): void {
    this.t += delta / 1000;
    const still = bridge.reduceMotion;
    const p = still ? 0.5 : (Math.sin(this.t * 3) + 1) / 2;
    this.pulse.setRadius((7 + p * 7) * this.ui).setStrokeStyle(2 * this.ui, 0xffd28a, 0.9 - p * 0.7);
    this.waves.clear();
    const n = 26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (still ? 0 : this.t * 0.05);
      const rx = 400 + Math.sin(i * 1.7) * 30 + (still ? 0 : Math.sin(this.t + i) * 6);
      const ry = 290 + Math.cos(i * 2.3) * 24;
      const x = 520 + Math.cos(a) * rx;
      const y = 390 + Math.sin(a) * ry;
      this.waves.lineStyle(1.2 * this.ui, 0x9fd4e8, 0.12 + 0.1 * Math.sin(this.t * 2 + i));
      this.waves.beginPath();
      this.waves.arc(x, y, 10 * this.ui, a + Math.PI * 0.8, a + Math.PI * 1.2);
      this.waves.strokePath();
    }
  }
}
