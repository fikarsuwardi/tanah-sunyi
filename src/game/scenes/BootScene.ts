import Phaser from 'phaser';
import { paintBrush, paintFog, paintIsland } from './islandArt';

/** Melukis tekstur sekali (pulau, kabut, kuas) lalu menyalakan peta dan lapisan cuaca. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create(): void {
    const big = Math.min(2, Math.max(1.2, window.devicePixelRatio || 1));
    this.textures.addCanvas('island', paintIsland(big));
    this.textures.addCanvas('fogbrush', paintBrush(120));
    this.textures.addCanvas('fog', paintFog(256));
    const dot = this.make.graphics({ x: 0, y: 0 }, false);
    dot.fillStyle(0xffffff, 1);
    dot.fillCircle(4, 4, 4);
    dot.generateTexture('dot', 8, 8);
    dot.destroy();
    this.scene.start('map');
    this.scene.launch('event');
  }
}
