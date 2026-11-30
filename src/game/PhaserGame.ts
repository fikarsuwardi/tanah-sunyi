import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MapScene } from './scenes/MapScene';
import { EventScene } from './scenes/EventScene';

/**
 * Game Phaser untuk peta pulau. Kanvas selalu seukuran elemen induknya, dirender pada rasio
 * piksel perangkat (maksimal 2) agar tajam di layar HP.
 */
export function createPhaserGame(parent: HTMLElement): Phaser.Game {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: Math.max(1, parent.clientWidth * dpr),
    height: Math.max(1, parent.clientHeight * dpr),
    backgroundColor: '#040b12',
    scale: { mode: Phaser.Scale.NONE },
    audio: { noAudio: true },
    banner: false,
    render: { antialias: true, powerPreference: 'low-power' },
    scene: [BootScene, MapScene, EventScene],
  });
  let lastW = 0;
  let lastH = 0;
  const apply = (): void => {
    const w = Math.max(1, Math.round(parent.clientWidth));
    const h = Math.max(1, Math.round(parent.clientHeight));
    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    game.scale.resize(Math.round(w * dpr), Math.round(h * dpr));
    if (game.canvas) {
      game.canvas.style.width = `${w}px`;
      game.canvas.style.height = `${h}px`;
    }
    game.scale.refresh();
  };
  const start = (): void => {
    new ResizeObserver(apply).observe(parent);
    window.addEventListener('orientationchange', apply);
    apply();
  };
  if (game.isBooted) start();
  else game.events.once(Phaser.Core.Events.READY, start);
  return game;
}
