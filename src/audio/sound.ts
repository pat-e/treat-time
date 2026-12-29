/** Every sound in the game is synthesised here with the Web Audio API — there are no samples. */

type Wave = OscillatorType;

interface ToneOptions {
  freq: number;
  /** Frequency to glide to by the end of the note. */
  to?: number;
  at?: number;
  length?: number;
  gain?: number;
  wave?: Wave;
}

/** Major pentatonic: any run of these sounds pleasant. */
const PENTATONIC = [0, 2, 4, 7, 9];
const chainNote = (step: number): number => {
  const capped = Math.min(step, 16);
  const semitones =
    12 * Math.floor(capped / PENTATONIC.length) + PENTATONIC[capped % PENTATONIC.length];
  return 392 * 2 ** (semitones / 12);
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;

  /**
   * iOS only lets audio start inside a user gesture and suspends it again after calls or when the
   * app goes to the background, so these listeners stay attached for good.
   */
  attachUnlock(): () => void {
    const unlock = (): void => this.unlock();
    const events = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
    events.forEach((e) => window.addEventListener(e, unlock, { capture: true, passive: true }));
    return () =>
      events.forEach((e) => window.removeEventListener(e, unlock, { capture: true }));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.01);
    }
  }

  private unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      // "ambient" mixes with the player's own music instead of stopping it.
      const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'ambient';
      const ctx = new Ctor();
      this.ctx = ctx;
      const limiter = ctx.createDynamicsCompressor();
      limiter.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(limiter);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }

  /** Returns the audio graph when a sound may be played right now. */
  private get live(): { ctx: AudioContext; out: GainNode; noise: AudioBuffer } | null {
    if (this.muted || !this.ctx || !this.master || !this.noise) return null;
    if (this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.master, noise: this.noise };
  }

  private tone({ freq, to, at = 0, length = 0.15, gain = 0.3, wave = 'sine' }: ToneOptions): void {
    const live = this.live;
    if (!live) return;
    const start = live.ctx.currentTime + at;
    const osc = live.ctx.createOscillator();
    const env = live.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, start + length);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.012, length / 4));
    env.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(env).connect(live.out);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  private burst(freq: number, length: number, gain: number, at = 0, q = 1.2, to = freq): void {
    const live = this.live;
    if (!live) return;
    const start = live.ctx.currentTime + at;
    const source = live.ctx.createBufferSource();
    source.buffer = live.noise;
    const filter = live.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const env = live.ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(env).connect(live.out);
    source.start(start, Math.random() * 0.5, length + 0.02);
  }

  /** Rising pop as the chain grows. */
  chain(length: number): void {
    const freq = chainNote(length - 1);
    this.tone({ freq: freq * 0.7, to: freq, length: 0.11, gain: 0.34 });
    this.tone({ freq: freq * 2, length: 0.06, gain: 0.07, wave: 'triangle' });
  }

  backtrack(length: number): void {
    const freq = chainNote(length);
    this.tone({ freq, to: freq * 0.6, length: 0.07, gain: 0.16, wave: 'triangle' });
  }

  loop(): void {
    [523, 659, 784, 1047, 1319].forEach((freq, i) =>
      this.tone({ freq, at: i * 0.045, length: 0.4, gain: 0.16, wave: 'triangle' }),
    );
    this.burst(6000, 0.3, 0.05, 0.1, 3, 9000);
  }

  crunch(amount: number): void {
    for (let i = 0; i < Math.min(amount, 7); i++) {
      this.burst(1500 + Math.random() * 1700, 0.07, 0.32, i * 0.035);
      this.tone({ freq: 240 - i * 12, to: 120, at: i * 0.035, length: 0.06, gain: 0.14 });
    }
  }

  boom(at = 0): void {
    this.tone({ freq: 170, to: 38, at, length: 0.42, gain: 0.6 });
    this.burst(700, 0.32, 0.42, at, 0.6, 120);
  }

  swoosh(at = 0): void {
    this.burst(500, 0.26, 0.34, at, 1.6, 4200);
    this.tone({ freq: 320, to: 950, at, length: 0.2, gain: 0.12, wave: 'triangle' });
  }

  booster(): void {
    [660, 880, 1320].forEach((freq, i) =>
      this.tone({ freq, at: i * 0.06, length: 0.16, gain: 0.16, wave: 'triangle' }),
    );
  }

  collect(): void {
    this.tone({ freq: 880, length: 0.12, gain: 0.22, wave: 'triangle' });
    this.tone({ freq: 1320, at: 0.09, length: 0.25, gain: 0.22, wave: 'triangle' });
  }

  prank(): void {
    [392, 370, 349].forEach((freq, i) =>
      this.tone({ freq, to: freq * 0.94, at: i * 0.11, length: 0.12, gain: 0.12, wave: 'square' }),
    );
  }

  tap(): void {
    this.tone({ freq: 520, to: 680, length: 0.06, gain: 0.14 });
  }

  /** Two gliding, filtered partials make a convincing little "mrow". */
  meow(): void {
    const live = this.live;
    if (!live) return;
    const t = live.ctx.currentTime;
    const osc = live.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(480, t);
    osc.frequency.linearRampToValueAtTime(760, t + 0.13);
    osc.frequency.linearRampToValueAtTime(430, t + 0.42);
    const filter = live.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.linearRampToValueAtTime(1900, t + 0.16);
    filter.frequency.linearRampToValueAtTime(600, t + 0.42);
    const env = live.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.3, t + 0.06);
    env.gain.linearRampToValueAtTime(0.22, t + 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
    osc.connect(filter).connect(env).connect(live.out);
    osc.start(t);
    osc.stop(t + 0.46);
  }

  purr(): void {
    for (let i = 0; i < 14; i++) {
      this.burst(130 + (i % 2) * 30, 0.045, 0.55, i * 0.05, 1.5);
    }
  }

  victory(): void {
    const melody: [number, number, number][] = [
      [523, 0, 0.14],
      [659, 0.13, 0.14],
      [784, 0.26, 0.14],
      [1047, 0.39, 0.3],
      [880, 0.62, 0.14],
      [1047, 0.75, 0.55],
    ];
    for (const [freq, at, length] of melody) {
      this.tone({ freq, at, length: length + 0.12, gain: 0.24, wave: 'triangle' });
      this.tone({ freq: freq / 2, at, length: length + 0.08, gain: 0.12 });
    }
    this.tone({ freq: 1319, at: 0.75, length: 0.7, gain: 0.12, wave: 'triangle' });
    setTimeout(() => this.meow(), 1250);
  }

  star(index: number): void {
    const freq = [784, 988, 1319][index] ?? 784;
    this.tone({ freq, length: 0.3, gain: 0.22, wave: 'triangle' });
    this.tone({ freq: freq * 2, at: 0.03, length: 0.25, gain: 0.07 });
  }

  outOfMoves(): void {
    [440, 392, 330].forEach((freq, i) =>
      this.tone({ freq, at: i * 0.2, length: 0.28, gain: 0.18, wave: 'triangle' }),
    );
  }
}

export const sound = new SoundEngine();
