import type { Season } from '../config';

/**
 * All audio is synthesized with the Web Audio API: an original, generative piece in D major
 * (soft piano, plucks, bells and a breathy woodwind over a warm pad) whose instrumentation
 * shifts with the season, plus quiet seasonal ambience and a small set of effects.
 * Nothing plays until a user gesture unlocks the AudioContext.
 */

type Voice = 'piano' | 'pluck' | 'bell' | 'flute';
interface SeasonVoicing {
  arp: Voice;
  arpProb: number;
  melody: Voice;
  melodyProb: number;
  bass: boolean;
  padCutoff: number;
  padGain: number;
  octave: number;
}

const VOICING: Record<Season, SeasonVoicing> = {
  fall: { arp: 'pluck', arpProb: 0.55, melody: 'piano', melodyProb: 0.32, bass: true, padCutoff: 900, padGain: 0.06, octave: 0 },
  winter: { arp: 'bell', arpProb: 0.42, melody: 'piano', melodyProb: 0.26, bass: false, padCutoff: 1400, padGain: 0.05, octave: 12 },
  spring: { arp: 'pluck', arpProb: 0.68, melody: 'flute', melodyProb: 0.36, bass: false, padCutoff: 1700, padGain: 0.05, octave: 12 },
  summer: { arp: 'pluck', arpProb: 0.8, melody: 'flute', melodyProb: 0.4, bass: true, padCutoff: 2000, padGain: 0.065, octave: 0 },
};

// D major: Dmaj9 – Bm7 – Gmaj7 – A(sus4)
const PROGRESSION = [
  { root: 50, tones: [62, 66, 69, 76] },
  { root: 47, tones: [59, 62, 66, 69] },
  { root: 43, tones: [59, 62, 66, 71] },
  { root: 45, tones: [61, 64, 69, 74] },
];
const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81];
const BPM = 68;
const BEAT = 60 / BPM;

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface AmbLayer {
  gain: GainNode;
  filter: BiquadFilterNode;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private sfxBus!: GainNode;
  private musicIn!: GainNode;
  private noise!: AudioBuffer;
  private amb: Record<string, AmbLayer> = {};
  private season: Season = 'fall';
  private nextBar = 0;
  private bar = 0;
  private timer = 0;
  private birdTimer = 0;
  private lastPlay = new Map<string, number>();
  private started = false;
  private prefs = { muted: false, music: true, sfx: true };

  setPrefs(p: { muted: boolean; music: boolean; sfx: boolean }) {
    this.prefs = { ...p };
    this.applyGains();
  }

  private applyGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const on = !this.prefs.muted;
    this.musicBus.gain.setTargetAtTime(on && this.prefs.music ? 0.36 : 0, now, 0.25);
    this.ambBus.gain.setTargetAtTime(on && this.prefs.music ? 0.5 : 0, now, 0.25);
    this.sfxBus.gain.setTargetAtTime(on && this.prefs.sfx ? 0.55 : 0, now, 0.05);
  }

  /**
   * Build the audio graph ahead of time (the context starts suspended, so nothing plays),
   * so the first click doesn't pay for context creation and noise synthesis.
   */
  prepare() {
    this.ensure();
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  unlock() {
    this.ensure();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume().catch(() => undefined);
    if (!this.started) {
      this.started = true;
      this.startAmbience();
      this.nextBar = this.ctx.currentTime + 0.15;
      this.timer = window.setInterval(() => this.schedule(), 200);
    }
  }

  private ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 3;
      this.master.connect(comp).connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.ambBus = ctx.createGain();
      this.sfxBus = ctx.createGain();
      this.musicBus.gain.value = 0;
      this.ambBus.gain.value = 0;
      // A soft feedback delay acts as a small room for the music.
      this.musicIn = ctx.createGain();
      const delay = ctx.createDelay(1);
      delay.delayTime.value = BEAT * 0.75;
      const fb = ctx.createGain();
      fb.gain.value = 0.28;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 2400;
      this.musicIn.connect(this.musicBus);
      this.musicIn.connect(delay);
      delay.connect(tone).connect(fb).connect(delay);
      tone.connect(wet).connect(this.musicBus);
      this.musicBus.connect(this.master);
      this.ambBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.noise = this.makeNoise(4);
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend().catch(() => undefined);
        else if (this.started) this.ctx.resume().catch(() => undefined);
      });
      this.applyGains();
    }
  }

  setSeason(s: Season) {
    this.season = s;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const lvl: Record<Season, Record<string, number>> = {
      fall: { wind: 0.05, rustle: 0.035, air: 0, hum: 0 },
      winter: { wind: 0.02, rustle: 0, air: 0.045, hum: 0 },
      spring: { wind: 0.03, rustle: 0, air: 0.008, hum: 0 },
      summer: { wind: 0.022, rustle: 0.008, air: 0, hum: 0.012 },
    };
    for (const [k, layer] of Object.entries(this.amb)) layer.gain.gain.setTargetAtTime(lvl[s][k] ?? 0, now, 0.6);
  }

  private makeNoise(seconds: number) {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03; // brown-ish
      d[i] = last * 3.2 + white * 0.04;
    }
    return buf;
  }

  private startAmbience() {
    const ctx = this.ctx!;
    const layer = (name: string, type: BiquadFilterType, freq: number, q: number, lfoRate: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = lfoRate;
      lfoGain.gain.value = freq * 0.35;
      lfo.connect(lfoGain).connect(filter.frequency);
      src.connect(filter).connect(gain).connect(this.ambBus);
      src.start();
      lfo.start();
      this.amb[name] = { gain, filter };
    };
    layer('wind', 'lowpass', 420, 0.7, 0.07);
    layer('rustle', 'bandpass', 2600, 0.9, 0.31);
    layer('air', 'highpass', 1800, 0.5, 0.05);
    layer('hum', 'bandpass', 5200, 6, 0.6);
    this.setSeason(this.season);
    const birds = () => {
      const s = this.season;
      const chance = s === 'spring' ? 0.75 : s === 'summer' ? 0.45 : 0;
      if (this.ctx && Math.random() < chance) this.bird();
      this.birdTimer = window.setTimeout(birds, 3500 + Math.random() * 6000);
    };
    this.birdTimer = window.setTimeout(birds, 3000);
  }

  private bird() {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.02;
    const f = 2400 + Math.random() * 1400;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const st = t + i * (0.09 + Math.random() * 0.05);
      o.type = 'sine';
      o.frequency.setValueAtTime(f, st);
      o.frequency.exponentialRampToValueAtTime(f * (1.15 + Math.random() * 0.25), st + 0.06);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.018, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.08);
      o.connect(g).connect(this.ambBus);
      o.start(st);
      o.stop(st + 0.1);
    }
  }

  /* ───────────── music ───────────── */

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    while (this.nextBar < ctx.currentTime + 0.8) {
      this.playBar(this.nextBar, this.bar);
      this.nextBar += BEAT * 4;
      this.bar++;
    }
  }

  private playBar(t: number, bar: number) {
    const v = VOICING[this.season];
    const chord = PROGRESSION[bar % PROGRESSION.length];
    // Pad
    for (const n of chord.tones.slice(0, 3)) this.pad(mtof(n - 12), t, BEAT * 4, v.padGain, v.padCutoff);
    if (v.bass) this.voice('piano', mtof(chord.root), t, 0.12, BEAT * 3.5, 500);
    // Arpeggio (8ths) and melody (quarters), sparse and deterministic-ish per bar.
    const arpPattern = [0, 2, 1, 3, 2, 1, 3, 2];
    for (let i = 0; i < 8; i++) {
      if (Math.random() > v.arpProb) continue;
      const n = chord.tones[arpPattern[i]] + v.octave;
      this.voice(v.arp, mtof(n), t + i * (BEAT / 2) + Math.random() * 0.012, 0.05, BEAT * 1.2);
    }
    for (let i = 0; i < 4; i += 2) {
      if (Math.random() > v.melodyProb) continue;
      const choices = PENTA.filter((p) => chord.tones.some((c) => (c - p) % 12 === 0) || Math.random() < 0.3);
      const n = choices[Math.floor(Math.random() * choices.length)] + (v.melody === 'flute' ? 12 : 0);
      this.voice(v.melody, mtof(n), t + i * BEAT, v.melody === 'flute' ? 0.05 : 0.07, BEAT * 1.8);
    }
  }

  private pad(f: number, t: number, dur: number, gain: number, cutoff: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 1.2);
    g.gain.setValueAtTime(gain, t + dur - 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.4);
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 1.5);
    }
    lp.connect(g).connect(this.musicIn);
  }

  private voice(kind: Voice, f: number, t: number, gain: number, dur: number, cutoff = 3200) {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    lp.connect(out).connect(this.musicIn);
    const osc = (type: OscillatorType, freq: number, g: number, attack: number, decay: number) => {
      const o = ctx.createOscillator();
      const env = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(g, t + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
      o.connect(env).connect(lp);
      o.start(t);
      o.stop(t + attack + decay + 0.05);
      return o;
    };
    if (kind === 'piano') {
      osc('sine', f, gain, 0.008, dur * 1.4);
      osc('triangle', f * 2, gain * 0.18, 0.006, dur * 0.6);
      osc('sine', f * 3, gain * 0.05, 0.004, dur * 0.3);
    } else if (kind === 'pluck') {
      lp.frequency.setValueAtTime(3600, t);
      lp.frequency.exponentialRampToValueAtTime(700, t + 0.4);
      osc('triangle', f, gain * 1.1, 0.004, 0.75);
      osc('sine', f * 2, gain * 0.3, 0.003, 0.35);
    } else if (kind === 'bell') {
      osc('sine', f, gain, 0.004, 2.4);
      osc('sine', f * 2.76, gain * 0.28, 0.003, 1.1);
      osc('sine', f * 5.4, gain * 0.08, 0.002, 0.5);
    } else {
      const o = osc('sine', f, gain, 0.09, dur);
      const vib = ctx.createOscillator();
      const vg = ctx.createGain();
      vib.frequency.value = 5;
      vg.gain.value = f * 0.006;
      vib.connect(vg).connect(o.frequency);
      vib.start(t + 0.15);
      vib.stop(t + dur + 0.1);
      osc('sine', f * 2, gain * 0.08, 0.1, dur * 0.8);
    }
  }

  /* ───────────── effects ───────────── */

  private ready(key: string, minGapMs: number) {
    if (!this.ctx || this.ctx.state !== 'running' || this.prefs.muted || !this.prefs.sfx) return null;
    const now = performance.now();
    if (now - (this.lastPlay.get(key) ?? 0) < minGapMs) return null;
    this.lastPlay.set(key, now);
    return this.ctx;
  }

  private tone(f: number, t: number, dur: number, type: OscillatorType, gain: number, to?: number, dest?: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private sweep(t: number, dur: number, from: number, to: number, gain: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(from, t);
    bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.sfxBus);
    src.start(t, Math.random() * 2);
    src.stop(t + dur + 0.05);
  }

  /** Soft confirmation chime; pitch climbs gently with each answer in a season. */
  correct(streak: number) {
    const ctx = this.ready('correct', 45);
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = PENTA[Math.min(PENTA.length - 1, (streak - 1) % 6)] + 12;
    this.tone(mtof(n), t, 0.5, 'sine', 0.16);
    this.tone(mtof(n + 7), t + 0.05, 0.6, 'sine', 0.07);
  }

  wrong() {
    const ctx = this.ready('wrong', 90);
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(175, t, 0.16, 'sine', 0.16, 120);
    this.tone(350, t, 0.07, 'triangle', 0.025, 240);
  }

  soft() {
    const ctx = this.ready('soft', 90);
    if (!ctx) return;
    this.tone(mtof(69), ctx.currentTime, 0.16, 'sine', 0.06);
  }

  rankUp() {
    const ctx = this.ready('rank', 300);
    if (!ctx) return;
    const t = ctx.currentTime + 0.1;
    [74, 78, 81, 86, 90].forEach((n, i) => {
      this.tone(mtof(n), t + i * 0.07, 1.2, 'sine', 0.09);
      this.tone(mtof(n) * 2.76, t + i * 0.07, 0.4, 'sine', 0.015);
    });
  }

  seasonChange() {
    const ctx = this.ready('season', 400);
    if (!ctx) return;
    const t = ctx.currentTime;
    this.sweep(t, 1.1, 500, 3200, 0.05);
    [62, 69, 74].forEach((n, i) => this.tone(mtof(n), t + 0.15 + i * 0.09, 1.4, 'sine', 0.06));
  }

  tick(final: boolean) {
    const ctx = this.ready('tick', 300);
    if (!ctx) return;
    this.tone(final ? 1250 : 980, ctx.currentTime, 0.05, 'sine', final ? 0.05 : 0.03);
  }

  descent() {
    const ctx = this.ready('descent', 500);
    if (!ctx) return;
    const t = ctx.currentTime;
    this.sweep(t, 2.0, 3000, 260, 0.06);
    this.tone(mtof(74), t, 2.0, 'sine', 0.03, mtof(62));
  }

  harvest() {
    const ctx = this.ready('harvest', 1000);
    if (!ctx) return;
    const t = ctx.currentTime;
    [50, 57, 62, 66, 69, 74].forEach((n, i) => {
      this.tone(mtof(n), t + i * 0.08, 2.6, 'sine', 0.075);
      this.tone(mtof(n) * 2, t + i * 0.08, 1.0, 'triangle', 0.012);
    });
  }

  stop() {
    clearInterval(this.timer);
    clearTimeout(this.birdTimer);
    void this.ctx?.close();
  }
}

export const audio = new AudioEngine();
