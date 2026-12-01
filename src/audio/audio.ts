/**
 * Sons synthétisés (Web Audio) : frappes, rebonds selon la surface, filet, public,
 * musique de menu solaire, et annonces de l'arbitre par synthèse vocale.
 */
import type { Surface } from '../data/venues';

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private beat = 0;
  vol = { master: 0.8, music: 0.45, sfx: 0.85 };
  umpire = true;
  muted = false;

  /** Coupe le son quand l'appli passe derrière (true), le rend au retour (false). */
  suspend(on: boolean): void {
    if (!this.ctx) return;
    void (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  /** Doit être appelé après un geste de l'utilisateur. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
      (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    this.musicBus = this.ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.apply();
  }

  apply(): void {
    if (!this.master || !this.sfxBus || !this.musicBus) return;
    this.master.gain.value = this.muted ? 0 : this.vol.master;
    this.sfxBus.gain.value = this.vol.sfx;
    this.musicBus.gain.value = this.vol.music * 0.5;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.apply();
    return this.muted;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, bus: GainNode | null, when = 0, slide = 0): void {
    if (!this.ctx || !bus) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, freq: number, q: number, gain: number, when = 0, type: BiquadFilterType = 'bandpass'): void {
    if (!this.ctx || !this.noise || !this.sfxBus) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  hit(power: number, special: boolean): void {
    const p = Math.min(1, power);
    this.burst(0.06, 1800 + p * 1600, 1.2, 0.5 + p * 0.4);
    this.tone(520 + p * 380, 0.07, 'triangle', 0.35, this.sfxBus, 0, 0.6);
    if (special) {
      this.tone(220, 0.5, 'sawtooth', 0.12, this.sfxBus, 0, 3);
      this.burst(0.4, 600, 0.6, 0.25, 0.02, 'lowpass');
    }
  }

  bounce(surface: Surface): void {
    const soft = surface === 'terre' || surface === 'sable';
    const grass = surface === 'gazon';
    this.burst(soft ? 0.09 : 0.05, soft ? 700 : grass ? 500 : 1200, 1, soft ? 0.35 : 0.3);
    this.tone(soft ? 160 : grass ? 140 : 220, 0.06, 'sine', 0.25, this.sfxBus, 0, 0.7);
  }

  net(): void {
    this.burst(0.15, 300, 0.8, 0.5, 0, 'lowpass');
    this.tone(90, 0.15, 'sine', 0.3, this.sfxBus);
  }

  crowd(intensity: number): void {
    if (!this.ctx) return;
    for (let i = 0; i < 5; i++) this.burst(0.5 + intensity * 1.2, 1400 + Math.random() * 1600, 0.4, 0.06 + intensity * 0.14, i * 0.05);
  }

  /** Souffle grave du ralenti sur un point décisif. */
  slowmo(): void {
    this.tone(180, 0.9, 'sine', 0.16, this.sfxBus, 0, 0.45);
    this.burst(0.9, 500, 0.5, 0.08, 0, 'lowpass');
  }

  ooh(): void {
    this.tone(260, 0.6, 'sine', 0.08, this.sfxBus, 0, 0.8);
    this.tone(330, 0.6, 'sine', 0.06, this.sfxBus, 0.02, 0.8);
  }

  click(): void {
    this.tone(880, 0.05, 'triangle', 0.18, this.sfxBus);
  }

  jingle(win: boolean): void {
    const notes = win ? [523, 659, 784, 1047] : [440, 392, 349, 294];
    notes.forEach((n, i) => this.tone(n, 0.28, 'triangle', 0.22, this.sfxBus, i * 0.13));
  }

  ready(): void {
    [784, 988, 1175].forEach((n, i) => this.tone(n, 0.12, 'square', 0.08, this.sfxBus, i * 0.06));
  }

  /** Musique de menu : progression ensoleillée en boucle. */
  startMusic(): void {
    if (!this.ctx || this.musicTimer !== null) return;
    const chords = [
      [261.6, 329.6, 392],
      [220, 277.2, 329.6],
      [174.6, 220, 261.6],
      [196, 246.9, 293.7],
    ];
    const step = (): void => {
      if (!this.ctx) return;
      const ch = chords[Math.floor(this.beat / 8) % chords.length]!;
      const n = ch[this.beat % 3]! * (this.beat % 8 >= 4 ? 2 : 1);
      this.tone(n, 0.22, 'triangle', 0.09, this.musicBus);
      if (this.beat % 4 === 0) this.tone(ch[0]! / 2, 0.5, 'sine', 0.12, this.musicBus);
      if (this.beat % 8 === 6) this.tone(ch[2]! * 2, 0.15, 'square', 0.03, this.musicBus);
      this.beat++;
    };
    this.musicTimer = globalThis.setInterval(step, 180) as unknown as number;
  }

  stopMusic(): void {
    if (this.musicTimer !== null) globalThis.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  say(text: string): void {
    if (!this.umpire || this.muted || !text) return;
    const ss = globalThis.speechSynthesis;
    if (!ss || typeof SpeechSynthesisUtterance === 'undefined') return;
    try {
      ss.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      u.rate = 1.05;
      u.volume = Math.min(1, this.vol.master * 0.9);
      ss.speak(u);
    } catch {
      /* synthèse indisponible */
    }
  }
}
