/**
 * Semua suara dibuat dengan Web Audio API: tidak ada file audio, tidak ada aset berlisensi.
 * Suasana terdiri dari beberapa lapisan (ombak, hujan, angin, malam hutan, api, dengung anomali)
 * yang levelnya mengikuti lokasi, cuaca, dan waktu. Efek adalah bunyi pendek sintetis.
 * Tidak ada suara sebelum ketukan atau tombol pertama pemain.
 */
import type { GameState } from '../game/types';
import type { FxId } from '../game/systems/fx';
import { LOCATIONS, WEATHER } from '../game/systems/data';

type Layer = 'ombak' | 'hujan' | 'angin' | 'malam' | 'api' | 'anomali';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private layers = new Map<Layer, GainNode>();
  private noise: AudioBuffer | null = null;
  private enabled = true;
  private volume = 0.6;
  private target: Record<Layer, number> = { ombak: 0.5, hujan: 0, angin: 0.2, malam: 0.3, api: 0, anomali: 0 };
  private timers: number[] = [];

  arm(): void {
    if (typeof window === 'undefined') return;
    const events = ['pointerdown', 'keydown', 'touchend'] as const;
    const unlock = (): void => {
      this.start();
      if (this.ctx) for (const e of events) window.removeEventListener(e, unlock, true);
    };
    for (const e of events) window.addEventListener(e, unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else if (this.enabled) void this.ctx.resume();
    });
  }

  configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = volume;
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(enabled ? volume : 0, this.ctx.currentTime, 0.2);
    if (enabled && !document.hidden) void this.ctx.resume();
  }

  private start(): void {
    if (this.ctx) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = white * 0.5 + last * 3;
    }
    this.loop('ombak', 'lowpass', 420, 0.9, 0.08);
    this.loop('hujan', 'highpass', 1400, 0.5, 0);
    this.loop('angin', 'bandpass', 600, 0.6, 0.13);
    this.loop('anomali', 'lowpass', 160, 1, 0.05);
    const night = ctx.createGain();
    night.gain.value = 0;
    night.connect(this.master);
    this.layers.set('malam', night);
    const fire = ctx.createGain();
    fire.gain.value = 0;
    fire.connect(this.master);
    this.layers.set('api', fire);
    this.timers.push(window.setInterval(() => this.cricket(), 420));
    this.timers.push(window.setInterval(() => this.crackle(), 160));
    this.applyMix();
  }

  private loop(layer: Layer, type: BiquadFilterType, freq: number, gainMul: number, lfo: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = 0;
    const out = ctx.createGain();
    out.gain.value = gainMul;
    src.connect(filter).connect(g).connect(out).connect(this.master!);
    if (lfo > 0) {
      const osc = ctx.createOscillator();
      osc.frequency.value = lfo;
      const depth = ctx.createGain();
      depth.gain.value = layer === 'angin' ? 400 : freq * 0.5;
      osc.connect(depth).connect(filter.frequency);
      osc.start();
    }
    src.start();
    this.layers.set(layer, g);
  }

  /** Atur level lapisan dari state permainan (atau layar judul bila state kosong). */
  setScene(s: GameState | null): void {
    const t = this.target;
    if (!s) {
      Object.assign(t, { ombak: 0.55, hujan: 0, angin: 0.25, malam: 0.25, api: 0, anomali: 0.05 });
    } else {
      const w = WEATHER[s.weather];
      const loc = LOCATIONS[s.location];
      const coast = ['pantai', 'teluk', 'selat', 'desa'].includes(loc.terrain);
      t.ombak = (coast ? 0.55 : 0.12) * (s.weather === 'gelombang_ekstrem' ? 1.8 : 1);
      t.hujan = w.rain >= 3 ? 0.75 : w.rain > 0 ? 0.35 : 0;
      t.angin = s.weather === 'badai' ? 0.9 : loc.terrain === 'tebing' ? 0.6 : 0.12;
      t.malam = s.phase === 'malam' && w.rain === 0 ? (loc.terrain === 'hutan' ? 0.6 : 0.35) : 0;
      t.api = s.location === s.baseCamp && s.fire > 0 ? 0.5 : 0;
      t.anomali = s.weather === 'kabut_anomali' ? 0.7 : s.candra === 'aktif' ? 0.3 : 0;
    }
    this.applyMix();
  }

  private applyMix(): void {
    if (!this.ctx) return;
    for (const [k, g] of this.layers) g.gain.setTargetAtTime(this.target[k] * 0.5, this.ctx.currentTime, 1.2);
  }

  private cricket(): void {
    const ctx = this.ctx;
    const g = this.layers.get('malam');
    if (!ctx || !g || this.target.malam <= 0 || Math.random() > 0.6) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 4200 + Math.random() * 900;
    const env = ctx.createGain();
    env.gain.value = 0;
    for (let i = 0; i < 3; i++) {
      env.gain.setValueAtTime(0.05, t + i * 0.05);
      env.gain.setValueAtTime(0, t + i * 0.05 + 0.025);
    }
    osc.connect(env).connect(g);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  private crackle(): void {
    const ctx = this.ctx;
    const g = this.layers.get('api');
    if (!ctx || !g || this.target.api <= 0 || Math.random() > 0.35) return;
    this.burst(g, 'highpass', 2500 + Math.random() * 2000, 0.25, 0.02 + Math.random() * 0.03);
  }

  private burst(dest: AudioNode, type: BiquadFilterType, freq: number, gain: number, dur: number, at = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(env).connect(dest);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  private tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', to?: number, at = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  play(id: FxId): void {
    if (!this.ctx || !this.master || !this.enabled) return;
    const m = this.master;
    switch (id) {
      case 'api':
        for (let i = 0; i < 6; i++) this.burst(m, 'bandpass', 1800 + Math.random() * 2500, 0.3, 0.04, i * 0.06);
        this.burst(m, 'lowpass', 300, 0.25, 0.6);
        break;
      case 'craft':
        this.burst(m, 'bandpass', 900, 0.5, 0.06);
        this.tone(180, 0.12, 0.2, 'triangle', 140, 0.02);
        this.burst(m, 'bandpass', 1100, 0.4, 0.05, 0.18);
        break;
      case 'makan':
        this.tone(320, 0.08, 0.12, 'sine', 260);
        this.tone(300, 0.08, 0.1, 'sine', 240, 0.12);
        break;
      case 'minum':
      case 'air':
        for (let i = 0; i < 3; i++) this.tone(500 + i * 120, 0.09, 0.1, 'sine', 900 + i * 100, i * 0.08);
        this.burst(m, 'lowpass', 800, 0.2, 0.3);
        break;
      case 'alarm':
        this.tone(880, 0.16, 0.18, 'square');
        this.tone(660, 0.16, 0.18, 'square', undefined, 0.2);
        this.tone(880, 0.16, 0.14, 'square', undefined, 0.4);
        break;
      case 'predator':
        this.tone(90, 0.9, 0.3, 'sawtooth', 60);
        this.burst(m, 'lowpass', 240, 0.4, 0.7);
        break;
      case 'radio':
        this.burst(m, 'bandpass', 2400, 0.35, 0.5);
        this.tone(1200, 0.08, 0.08, 'square', undefined, 0.5);
        break;
      case 'langkah':
        this.burst(m, 'lowpass', 400, 0.3, 0.08);
        this.burst(m, 'lowpass', 380, 0.25, 0.08, 0.22);
        break;
      case 'sukses':
        this.tone(523, 0.25, 0.1, 'sine');
        this.tone(659, 0.3, 0.09, 'sine', undefined, 0.08);
        break;
      case 'gagal':
        this.tone(220, 0.35, 0.12, 'triangle', 160);
        break;
      case 'tidur':
        this.tone(392, 0.6, 0.06, 'sine', 262);
        break;
      case 'buka':
        this.burst(m, 'highpass', 3000, 0.25, 0.2);
        break;
      case 'mati':
        this.tone(110, 2.4, 0.25, 'sine', 55);
        this.tone(165, 2.4, 0.12, 'sine', 82);
        break;
      case 'akhir':
        for (const [f, at] of [[262, 0], [330, 0.15], [392, 0.3], [523, 0.5]] as const) this.tone(f, 1.6, 0.08, 'sine', undefined, at);
        break;
    }
  }
}

export const sound = new SoundEngine();
