/**
 * Tiny procedural sound engine.
 *
 * Every effect is synthesised with WebAudio at runtime — the repository ships
 * no audio files, for the same reason it ships no art. The context is created
 * lazily on the first user gesture so browsers' autoplay policies are happy.
 */

export type Sfx =
  | 'shoot'
  | 'shoot_torpedo'
  | 'shoot_shell'
  | 'shoot_plane'
  | 'explosion'
  | 'hit'
  | 'kill'
  | 'pickup'
  | 'levelup'
  | 'hurt'
  | 'boss'
  | 'defeat'
  | 'ui';

const MASTER_VOLUME = 0.45;

/** Minimum seconds between two plays of the same effect (avoids node floods). */
const THROTTLE: Partial<Record<Sfx, number>> = {
  shoot: 0.05,
  hit: 0.035,
  kill: 0.04,
  pickup: 0.045,
  explosion: 0.07,
  shoot_torpedo: 0.06,
  shoot_shell: 0.07,
  shoot_plane: 0.07,
  hurt: 0.12,
  levelup: 0.2,
  boss: 0.4,
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let volume = 1;
let musicOn = true;
let noiseBuffer: AudioBuffer | null = null;
const lastAt: Partial<Record<Sfx, number>> = {};

function context(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  try {
    ctx = new Ctor();
  } catch {
    return null;
  }

  master = ctx.createGain();
  master.gain.value = enabled ? MASTER_VOLUME * volume : 0;
  master.connect(ctx.destination);
  return ctx;
}

/** Called once on boot with the saved preference. */
export function initAudio(on: boolean): void {
  enabled = on;
}

/** Called from the first pointerdown / keydown so audio is allowed to start. */
export function unlockAudio(): void {
  const c = context();
  if (!c) return;
  if (c.state === 'suspended') void c.resume();
}

export function setAudioEnabled(on: boolean): void {
  enabled = on;
  if (ctx && master) {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(on ? MASTER_VOLUME * volume : 0, ctx.currentTime);
  }
}

export function setVolume(v: number): void {
  volume = Math.max(0, Math.min(1, v));
  setAudioEnabled(enabled);
}

export function setMusicEnabled(on: boolean): void {
  musicOn = on;
  if (!on) stopBgm();
}

export function isAudioEnabled(): boolean {
  return enabled;
}

let bgmRunning = false;
let bgmTimer: number | null = null;
let bgmGain: GainNode | null = null;

export function startBgm(): void {
  if (bgmRunning || !musicOn) return;
  const c = context();
  if (!c || !master) return;
  bgmRunning = true;

  bgmGain = c.createGain();
  bgmGain.gain.setValueAtTime(0.06, c.currentTime);
  bgmGain.connect(master);

  // Sea wave swell generator (lowpass filtered noise fading in and out)
  const swellWave = () => {
    if (!bgmRunning || !ctx || !bgmGain) return;
    try {
      if (!noiseBuffer) {
        const frames = Math.floor(ctx.sampleRate * 0.4);
        noiseBuffer = ctx.createBuffer(1, frames, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 3.0);
      filter.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 6.0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 3.0);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 6.0);

      src.connect(filter);
      filter.connect(g);
      g.connect(bgmGain);
      src.start(ctx.currentTime);
      src.stop(ctx.currentTime + 6.2);
    } catch {
      // Audio node scheduled after context close
    }
  };

  // Pentatonic ambient chord notes (D - F - G - A - C)
  const notes = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33];
  let step = 0;

  const tickNote = () => {
    if (!bgmRunning || !ctx || !bgmGain) return;
    try {
      const freq = notes[step % notes.length];
      step++;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, ctx.currentTime);
      env.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.15);
      env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.8);

      osc.connect(env);
      env.connect(bgmGain);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 1.9);

      if (step % 4 === 0) swellWave();
    } catch {
      // Audio node scheduled after context close
    }
  };

  bgmTimer = window.setInterval(tickNote, 1400);
}

export function stopBgm(): void {
  bgmRunning = false;
  if (bgmTimer !== null) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

// ---------------------------------------------------------------------------
// primitives
// ---------------------------------------------------------------------------

function envelope(c: AudioContext, at: number, attack: number, decay: number, peak: number) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return g;
}

function tone(
  c: AudioContext,
  type: OscillatorType,
  from: number,
  to: number,
  dur: number,
  peak: number,
  delay = 0
): void {
  const at = c.currentTime + delay;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);

  const g = envelope(c, at, 0.006, dur, peak);
  osc.connect(g);
  g.connect(master!);
  osc.start(at);
  osc.stop(at + dur + 0.03);
}

function noise(c: AudioContext, dur: number, freq: number, peak: number, delay = 0): void {
  if (!noiseBuffer) {
    const frames = Math.floor(c.sampleRate * 0.4);
    noiseBuffer = c.createBuffer(1, frames, c.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  }

  const at = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, at);
  filter.Q.value = 0.9;

  const g = envelope(c, at, 0.004, dur, peak);
  src.connect(filter);
  filter.connect(g);
  g.connect(master!);
  src.start(at);
  src.stop(at + dur + 0.03);
}

// ---------------------------------------------------------------------------
// voices
// ---------------------------------------------------------------------------

export function sfx(name: Sfx): void {
  if (!enabled) return;
  const c = context();
  if (!c || !master) return;

  const throttle = THROTTLE[name];
  if (throttle) {
    const now = c.currentTime;
    if (now - (lastAt[name] ?? -1) < throttle) return;
    lastAt[name] = now;
  }

  switch (name) {
    case 'shoot':
      tone(c, 'triangle', 760, 320, 0.06, 0.09);
      noise(c, 0.03, 2600, 0.03);
      break;

    case 'shoot_torpedo':
      tone(c, 'sine', 340, 180, 0.12, 0.11);
      noise(c, 0.09, 600, 0.08);
      break;

    case 'shoot_shell':
      tone(c, 'sawtooth', 190, 45, 0.28, 0.18);
      noise(c, 0.22, 280, 0.16);
      break;

    case 'shoot_plane':
      tone(c, 'triangle', 480, 680, 0.16, 0.08);
      tone(c, 'sine', 240, 380, 0.2, 0.06);
      break;

    case 'explosion':
      noise(c, 0.32, 260, 0.22);
      tone(c, 'sine', 160, 40, 0.3, 0.18);
      break;

    case 'hit':
      noise(c, 0.045, 1900, 0.1);
      break;

    case 'kill':
      noise(c, 0.13, 900, 0.13);
      tone(c, 'sine', 300, 90, 0.14, 0.08);
      break;

    case 'pickup':
      tone(c, 'sine', 940, 1480, 0.07, 0.06);
      break;

    case 'levelup':
      tone(c, 'triangle', 523, 523, 0.1, 0.1);
      tone(c, 'triangle', 659, 659, 0.1, 0.1, 0.09);
      tone(c, 'triangle', 784, 784, 0.2, 0.12, 0.18);
      break;

    case 'hurt':
      tone(c, 'sawtooth', 210, 70, 0.22, 0.15);
      noise(c, 0.09, 420, 0.1);
      break;

    case 'boss':
      tone(c, 'sawtooth', 120, 58, 0.75, 0.14);
      tone(c, 'square', 60, 40, 0.75, 0.07);
      noise(c, 0.4, 300, 0.07);
      break;

    case 'defeat':
      tone(c, 'triangle', 392, 392, 0.16, 0.12);
      tone(c, 'triangle', 330, 330, 0.16, 0.12, 0.15);
      tone(c, 'triangle', 262, 262, 0.18, 0.12, 0.3);
      tone(c, 'sine', 196, 130, 0.5, 0.1, 0.45);
      break;

    case 'ui':
      tone(c, 'square', 420, 520, 0.04, 0.045);
      break;
  }
}
