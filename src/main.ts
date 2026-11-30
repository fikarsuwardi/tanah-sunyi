import './styles/main.css';
import { App } from './ui/App';
import { createPhaserGame } from './game/PhaserGame';
import { sound } from './audio/sound';

const root = document.getElementById('app')!;
const app = new App(root);
createPhaserGame(app.mapEl);
sound.arm();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
