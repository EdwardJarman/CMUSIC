import { SAMPLE_LIBRARY } from "./sampleLibrary";

const DEFAULT_SAMPLE_RATE = 44100;
const TWO_PI = Math.PI * 2;

const bufferCache = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
const peaksCache = new Map<string, number[]>();

let sharedPreviewCtx: AudioContext | null = null;
let activePreviewSource: AudioBufferSourceNode | null = null;
let activePreviewGain: GainNode | null = null;

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seedStr: string): () => number {
  let state = hashString(seedStr) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function softClip(x: number, drive = 1): number {
  return Math.tanh(x * drive);
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface SvfState {
  low: number;
  band: number;
}

function svfStep(
  state: SvfState,
  input: number,
  cutoffHz: number,
  q: number,
  sr: number,
): { lp: number; hp: number; bp: number } {
  const f = Math.min(0.85, 2 * Math.sin((Math.PI * Math.max(20, Math.min(sr * 0.42, cutoffHz))) / sr));
  const damp = Math.max(0.08, 1 / Math.max(0.5, q));
  const high = input - state.low - damp * state.band;
  state.band += f * high;
  state.low += f * state.band;
  return { lp: state.low, hp: high, bp: state.band };
}

function normalizeAndFade(data: Float32Array, sr: number, targetPeak = 0.92): void {
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const a = Math.abs(data[i]);
    if (a > peak) peak = a;
  }
  if (peak > 1e-6) {
    const scale = targetPeak / peak;
    for (let i = 0; i < data.length; i++) {
      data[i] *= scale;
    }
  }
  const fadeIn = Math.min(Math.floor(sr * 0.0015), Math.floor(data.length * 0.05));
  for (let i = 0; i < fadeIn; i++) {
    data[i] *= i / fadeIn;
  }
  const fadeOut = Math.min(Math.floor(sr * 0.008), Math.floor(data.length * 0.15));
  for (let i = 0; i < fadeOut; i++) {
    data[data.length - 1 - i] *= i / fadeOut;
  }
}

function synthKick(
  data: Float32Array,
  sr: number,
  rng: () => number,
  opts: {
    startHz: number;
    endHz: number;
    pitchDecay: number;
    ampDecay: number;
    drive: number;
    click: number;
    rumble?: number;
    bitcrush?: number;
  },
): void {
  let phase = 0;
  const svf: SvfState = { low: 0, band: 0 };
  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    const freq = opts.endHz + (opts.startHz - opts.endHz) * Math.exp(-t / opts.pitchDecay);
    phase += (TWO_PI * freq) / sr;
    const env = Math.exp(-t / opts.ampDecay);
    let s = Math.sin(phase) * env;

    if (opts.click > 0 && t < 0.015) {
      const clickEnv = Math.exp(-t / 0.0025);
      s += ((rng() * 2 - 1) * 0.6 + Math.sin(TWO_PI * 1800 * t) * 0.4) * clickEnv * opts.click;
    }
    if (opts.rumble && opts.rumble > 0) {
      const n = (rng() * 2 - 1) * Math.exp(-Math.max(0, t - 0.04) / 0.25) * Math.min(1, t / 0.05);
      const filt = svfStep(svf, n, 110, 1.8, sr);
      s += filt.lp * opts.rumble;
    }
    s = softClip(s, opts.drive);
    if (opts.bitcrush && opts.bitcrush > 0) {
      const steps = Math.max(4, Math.floor(32 / opts.bitcrush));
      s = Math.round(s * steps) / steps;
    }
    data[i] = s;
  }
}

function synthSnare(
  data: Float32Array,
  sr: number,
  rng: () => number,
  opts: {
    bodyHz: number;
    bodyDecay: number;
    noiseDecay: number;
    noiseCutoff: number;
    noiseMix: number;
    drive: number;
    clapBursts?: number;
  },
): void {
  let phase = 0;
  const svf: SvfState = { low: 0, band: 0 };
  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    const freq = opts.bodyHz * (0.65 + 0.35 * Math.exp(-t / 0.018));
    phase += (TWO_PI * freq) / sr;
    const body = Math.sin(phase) * Math.exp(-t / opts.bodyDecay) * (1 - opts.noiseMix * 0.5);

    let noiseEnv = Math.exp(-t / opts.noiseDecay);
    if (opts.clapBursts && opts.clapBursts > 0) {
      let burst = 0;
      for (let b = 0; b < opts.clapBursts; b++) {
        const dt = t - b * 0.011;
        if (dt >= 0) {
          burst += Math.exp(-dt / 0.008);
        }
      }
      const tailDt = Math.max(0, t - opts.clapBursts * 0.011);
      noiseEnv = burst * 0.7 + Math.exp(-tailDt / opts.noiseDecay) * 0.65;
    }

    const rawNoise = (rng() * 2 - 1) * noiseEnv;
    const filt = svfStep(svf, rawNoise, opts.noiseCutoff, 1.2, sr);
    const noise = (opts.clapBursts ? filt.bp : filt.hp * 0.7 + filt.bp * 0.5) * opts.noiseMix;

    data[i] = softClip(body + noise, opts.drive);
  }
}

function synthHat(
  data: Float32Array,
  sr: number,
  rng: () => number,
  opts: {
    decay: number;
    hpHz: number;
    metallic: number;
    baseFreq: number;
  },
): void {
  const ratios = [1.0, 1.342, 1.2312, 1.6532, 1.9523, 2.1523];
  const svf1: SvfState = { low: 0, band: 0 };
  const svf2: SvfState = { low: 0, band: 0 };
  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    const env = Math.exp(-t / opts.decay);
    let metal = 0;
    for (let r = 0; r < ratios.length; r++) {
      metal += Math.sin(TWO_PI * opts.baseFreq * ratios[r] * t) >= 0 ? 1 : -1;
    }
    metal /= ratios.length;
    const noise = rng() * 2 - 1;
    const mixed = metal * opts.metallic + noise * (1 - opts.metallic * 0.5);
    const f1 = svfStep(svf1, mixed, opts.hpHz, 1.4, sr);
    const f2 = svfStep(svf2, f1.hp, opts.hpHz * 1.15, 0.9, sr);
    data[i] = softClip(f2.hp * env, 1.4);
  }
}

function synthPerc(
  data: Float32Array,
  sr: number,
  rng: () => number,
  opts: {
    startHz: number;
    endHz: number;
    pitchDecay: number;
    ampDecay: number;
    fmRatio?: number;
    fmAmt?: number;
    noiseAmt?: number;
    square?: boolean;
  },
): void {
  let phase = 0;
  let modPhase = 0;
  const svf: SvfState = { low: 0, band: 0 };
  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    const freq = opts.endHz + (opts.startHz - opts.endHz) * Math.exp(-t / opts.pitchDecay);
    phase += (TWO_PI * freq) / sr;
    let mod = 0;
    if (opts.fmRatio && opts.fmAmt) {
      modPhase += (TWO_PI * freq * opts.fmRatio) / sr;
      mod = Math.sin(modPhase) * opts.fmAmt * Math.exp(-t / (opts.ampDecay * 0.6));
    }
    const raw = opts.square
      ? (Math.sin(phase + mod) >= 0 ? 0.7 : -0.7) + Math.sin(phase * 1.48) * 0.5
      : Math.sin(phase + mod);
    let s = raw * Math.exp(-t / opts.ampDecay);
    if (opts.noiseAmt && opts.noiseAmt > 0) {
      const f = svfStep(svf, rng() * 2 - 1, 3200, 1.5, sr);
      s += f.bp * opts.noiseAmt * Math.exp(-t / (opts.ampDecay * 0.45));
    }
    data[i] = softClip(s, 1.3);
  }
}

function synthBass(
  data: Float32Array,
  sr: number,
  opts: {
    baseHz: number;
    glideToHz?: number;
    wave: "sine" | "saw" | "reese" | "fm" | "acid" | "wobble";
    decay: number;
    drive: number;
    cutoff: number;
    reso: number;
  },
): void {
  let p1 = 0;
  let p2 = 0;
  const svf: SvfState = { low: 0, band: 0 };
  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    const dur = data.length / sr;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / opts.decay);
    let freq = opts.baseHz;
    if (opts.glideToHz && t > dur * 0.35) {
      const gt = Math.min(1, (t - dur * 0.35) / 0.14);
      freq = opts.baseHz + (opts.glideToHz - opts.baseHz) * gt;
    } else if (t < 0.03) {
      freq = opts.baseHz * (1 + 1.8 * Math.exp(-t / 0.012));
    }

    p1 += (TWO_PI * freq) / sr;
    p2 += (TWO_PI * freq * 1.009) / sr;

    let raw = 0;
    if (opts.wave === "sine") {
      raw = Math.sin(p1) + Math.sin(p1 * 2) * 0.12;
    } else if (opts.wave === "saw" || opts.wave === "acid") {
      const frac = (p1 / TWO_PI) % 1;
      raw = frac * 2 - 1;
    } else if (opts.wave === "reese") {
      const f1 = (p1 / TWO_PI) % 1;
      const f2 = (p2 / TWO_PI) % 1;
      raw = (f1 * 2 - 1 + (f2 * 2 - 1)) * 0.55 + Math.sin(p1 * 0.5) * 0.4;
    } else if (opts.wave === "fm") {
      const mod = Math.sin(p1 * 2) * 2.8 * Math.exp(-t / 0.12);
      raw = Math.sin(p1 + mod);
    } else {
      const f1 = (p1 / TWO_PI) % 1;
      raw = f1 * 2 - 1 + Math.sin(p1) * 0.4;
    }

    let cut = opts.cutoff;
    if (opts.wave === "acid") {
      cut = 140 + opts.cutoff * Math.exp(-t / 0.14);
    } else if (opts.wave === "wobble") {
      cut = 160 + opts.cutoff * (0.5 + 0.5 * Math.sin(TWO_PI * 5.5 * t));
    } else if (opts.wave === "saw") {
      cut = 180 + opts.cutoff * Math.exp(-t / 0.18);
    }

    const filt = svfStep(svf, raw, cut, opts.reso, sr);
    const out = opts.wave === "sine" || opts.wave === "fm" ? raw : filt.lp;
    data[i] = softClip(out * env, opts.drive);
  }
}

function synthChord(
  data: Float32Array,
  sr: number,
  opts: {
    notes: number[];
    wave: "saw" | "sine" | "organ" | "bell";
    attack: number;
    decay: number;
    cutoff: number;
    detune: number;
  },
): void {
  const freqs = opts.notes.map(midiToHz);
  const svf: SvfState = { low: 0, band: 0 };
  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    const atk = Math.min(1, t / Math.max(0.002, opts.attack));
    const env = atk * Math.exp(-Math.max(0, t - opts.attack) / opts.decay);
    let sum = 0;
    for (let n = 0; n < freqs.length; n++) {
      const f = freqs[n];
      if (opts.wave === "saw") {
        const s1 = ((f * t) % 1) * 2 - 1;
        const s2 = ((f * (1 + opts.detune) * t) % 1) * 2 - 1;
        const s3 = ((f * (1 - opts.detune) * t) % 1) * 2 - 1;
        sum += (s1 + s2 + s3) / 3;
      } else if (opts.wave === "organ") {
        sum +=
          Math.sin(TWO_PI * f * t) * 0.55 +
          Math.sin(TWO_PI * f * 2 * t) * 0.3 +
          Math.sin(TWO_PI * f * 3 * t) * 0.15;
      } else if (opts.wave === "bell") {
        const mod = Math.sin(TWO_PI * f * 2.756 * t) * 2.2 * Math.exp(-t / 0.25);
        sum += Math.sin(TWO_PI * f * t + mod);
      } else {
        sum +=
          Math.sin(TWO_PI * f * t) * 0.75 +
          Math.sin(TWO_PI * f * 2 * t) * 0.2 * Math.exp(-t / 0.22);
      }
    }
    sum /= Math.max(1, freqs.length);
    const cut = 280 + opts.cutoff * (0.3 + 0.7 * env);
    const filt = svfStep(svf, sum, cut, 1.3, sr);
    data[i] = softClip((opts.wave === "saw" ? filt.lp : sum) * env, 1.25);
  }
}

function synthFx(
  data: Float32Array,
  sr: number,
  rng: () => number,
  kind: "riser" | "down" | "impact" | "laser" | "crackle" | "reverse" | "tapestop" | "glitch",
): void {
  const dur = data.length / sr;
  const svf: SvfState = { low: 0, band: 0 };
  let phase = 0;

  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    const u = t / dur;
    if (kind === "riser") {
      const cut = 200 * Math.pow(45, u);
      const n = rng() * 2 - 1;
      const f = svfStep(svf, n, cut, 3.2, sr);
      data[i] = softClip(f.bp * (0.15 + 0.85 * u * u), 1.4);
    } else if (kind === "down") {
      const cut = 6000 * Math.pow(0.03, u);
      const n = rng() * 2 - 1;
      const f = svfStep(svf, n, cut, 2.5, sr);
      data[i] = softClip((f.lp + Math.sin(TWO_PI * (120 * (1 - u * 0.7)) * t) * 0.4) * (1 - u), 1.3);
    } else if (kind === "impact") {
      const freq = 34 + 140 * Math.exp(-t / 0.08);
      phase += (TWO_PI * freq) / sr;
      const sub = Math.sin(phase) * Math.exp(-t / 0.55);
      const f = svfStep(svf, rng() * 2 - 1, 900 * Math.exp(-t / 0.4) + 120, 1.2, sr);
      data[i] = softClip(sub * 0.9 + f.lp * Math.exp(-t / 0.35) * 0.6, 1.9);
    } else if (kind === "laser") {
      const freq = 180 + 1800 * Math.exp(-t / 0.12) + 120 * Math.sin(TWO_PI * 18 * t);
      phase += (TWO_PI * freq) / sr;
      data[i] = softClip(Math.sin(phase) * Math.exp(-t / 0.25), 1.6);
    } else if (kind === "crackle") {
      const pop = rng() > 0.9965 ? (rng() * 2 - 1) * 0.95 : 0;
      const hiss = (rng() * 2 - 1) * 0.08;
      const f = svfStep(svf, hiss + pop, 2800, 0.8, sr);
      data[i] = f.hp * 0.8 + pop * 0.6;
    } else if (kind === "reverse") {
      const revEnv = Math.pow(u, 2.6);
      const n = rng() * 2 - 1;
      const f = svfStep(svf, n, 1200 + 6500 * u, 1.8, sr);
      data[i] = softClip(f.hp * revEnv, 1.3);
    } else if (kind === "tapestop") {
      const freq = Math.max(18, 440 * Math.pow(1 - u, 2.2));
      phase += (TWO_PI * freq) / sr;
      const saw = ((phase / TWO_PI) % 1) * 2 - 1;
      const f = svfStep(svf, saw, 2600 * (1 - u * 0.85) + 150, 1.1, sr);
      data[i] = softClip(f.lp * (1 - Math.pow(u, 4)), 1.3);
    } else {
      const slice = Math.floor(t * 24) % 4;
      const freq = [220, 440, 880, 330][slice];
      phase += (TWO_PI * freq) / sr;
      const gate = ((t * 16) % 1) < 0.55 ? 1 : 0;
      const raw = (Math.sin(phase) >= 0 ? 0.6 : -0.6) + (rng() * 2 - 1) * 0.35;
      data[i] = softClip(raw * gate * (1 - u * 0.6), 1.8);
    }
  }
}

function synthVocal(
  data: Float32Array,
  sr: number,
  rng: () => number,
  opts: {
    baseHz: number;
    formants: [number, number, number];
    attack: number;
    decay: number;
    breath: number;
    stutter?: boolean;
  },
): void {
  const f1: SvfState = { low: 0, band: 0 };
  const f2: SvfState = { low: 0, band: 0 };
  const f3: SvfState = { low: 0, band: 0 };
  let phase = 0;

  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    const vib = 1 + 0.012 * Math.sin(TWO_PI * 5.2 * t);
    phase += (TWO_PI * opts.baseHz * vib) / sr;
    const saw = ((phase / TWO_PI) % 1) * 2 - 1;
    const source = saw * (1 - opts.breath * 0.6) + (rng() * 2 - 1) * opts.breath;

    const b1 = svfStep(f1, source, opts.formants[0], 4.5, sr).bp;
    const b2 = svfStep(f2, source, opts.formants[1], 5.5, sr).bp;
    const b3 = svfStep(f3, source, opts.formants[2], 6.0, sr).bp;

    const atk = Math.min(1, t / Math.max(0.005, opts.attack));
    let env = atk * Math.exp(-Math.max(0, t - opts.attack) / opts.decay);
    if (opts.stutter) {
      env *= ((t * 10) % 1) < 0.6 ? 1 : 0.08;
    }
    data[i] = softClip((b1 * 0.55 + b2 * 0.32 + b3 * 0.18) * env * 2.2, 1.3);
  }
}

function synthFoley(
  data: Float32Array,
  sr: number,
  rng: () => number,
  kind: "needle" | "shutter" | "rain" | "clink" | "wood" | "paper",
): void {
  const svf: SvfState = { low: 0, band: 0 };
  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    if (kind === "needle") {
      const thump = Math.sin(TWO_PI * (75 * Math.exp(-t / 0.03) + 35) * t) * Math.exp(-t / 0.045);
      const scratch = (rng() * 2 - 1) * Math.exp(-t / 0.12) * 0.3;
      const f = svfStep(svf, scratch, 2200, 1.5, sr);
      data[i] = softClip(thump + f.hp, 1.5);
    } else if (kind === "shutter") {
      const c1 = Math.exp(-t / 0.006);
      const c2 = t > 0.065 ? Math.exp(-(t - 0.065) / 0.01) : 0;
      const f = svfStep(svf, (rng() * 2 - 1) * (c1 + c2), 3400, 2.2, sr);
      data[i] = softClip(f.bp * 1.8, 1.5);
    } else if (kind === "rain") {
      const drop = rng() > 0.992 ? (rng() * 2 - 1) * 0.7 : 0;
      const bed = (rng() * 2 - 1) * 0.25;
      const f = svfStep(svf, bed + drop, 1600, 0.9, sr);
      data[i] = f.bp * 0.8 + drop * 0.25;
    } else if (kind === "clink") {
      const s =
        Math.sin(TWO_PI * 2410 * t) * Math.exp(-t / 0.18) +
        Math.sin(TWO_PI * 3870 * t) * 0.65 * Math.exp(-t / 0.14) +
        Math.sin(TWO_PI * 6120 * t) * 0.35 * Math.exp(-t / 0.08);
      data[i] = softClip(s * 0.6, 1.2);
    } else if (kind === "wood") {
      const s =
        Math.sin(TWO_PI * 420 * t) * Math.exp(-t / 0.028) +
        Math.sin(TWO_PI * 1140 * t) * 0.5 * Math.exp(-t / 0.014);
      data[i] = softClip(s, 1.4);
    } else {
      const env = Math.sin((Math.PI * t) / (data.length / sr));
      const f = svfStep(svf, rng() * 2 - 1, 4200, 1.4, sr);
      data[i] = softClip(f.hp * env * (0.6 + 0.4 * Math.sin(TWO_PI * 14 * t)), 1.2);
    }
  }
}

function mixAt(dest: Float32Array, src: Float32Array, offset: number, gain: number): void {
  const len = Math.min(src.length, dest.length - offset);
  for (let i = 0; i < len; i++) {
    dest[offset + i] += src[i] * gain;
  }
}

function synthLoop(
  data: Float32Array,
  sr: number,
  bpm: number,
  style: "house" | "trap" | "dnb" | "lofi" | "techno" | "afro",
): void {
  const stepSec = 60 / bpm / 4;
  const kick = new Float32Array(Math.floor(sr * 0.32));
  const snare = new Float32Array(Math.floor(sr * 0.25));
  const hat = new Float32Array(Math.floor(sr * 0.09));
  const perc = new Float32Array(Math.floor(sr * 0.18));

  synthKick(kick, sr, createRng(style + "-k"), {
    startHz: style === "techno" ? 175 : 150,
    endHz: style === "trap" ? 42 : 52,
    pitchDecay: 0.032,
    ampDecay: style === "dnb" ? 0.09 : 0.16,
    drive: style === "techno" ? 2.4 : 1.6,
    click: 0.45,
  });
  synthSnare(snare, sr, createRng(style + "-s"), {
    bodyHz: style === "dnb" ? 210 : 185,
    bodyDecay: 0.07,
    noiseDecay: style === "lofi" ? 0.11 : 0.14,
    noiseCutoff: style === "lofi" ? 1600 : 2800,
    noiseMix: 0.72,
    drive: 1.5,
    clapBursts: style === "house" ? 3 : 0,
  });
  synthHat(hat, sr, createRng(style + "-h"), {
    decay: 0.032,
    hpHz: 6800,
    metallic: 0.55,
    baseFreq: 310,
  });
  synthPerc(perc, sr, createRng(style + "-p"), {
    startHz: 420,
    endHz: 240,
    pitchDecay: 0.02,
    ampDecay: 0.07,
    noiseAmt: 0.15,
  });

  const patterns: Record<typeof style, { k: number[]; s: number[]; h: number[]; p: number[] }> = {
    house: { k: [0, 4, 8, 12], s: [4, 12], h: [2, 6, 10, 14], p: [3, 11, 15] },
    trap: { k: [0, 3, 10], s: [8], h: [0, 2, 4, 6, 7, 8, 10, 12, 13, 14, 15], p: [6, 14] },
    dnb: { k: [0, 10], s: [4, 12], h: [0, 2, 4, 6, 8, 10, 12, 14], p: [7, 9, 15] },
    lofi: { k: [0, 7, 10], s: [4, 12], h: [0, 2, 4, 6, 8, 10, 12, 14], p: [15] },
    techno: { k: [0, 4, 8, 12], s: [4, 12], h: [2, 6, 10, 14, 15], p: [1, 7, 11] },
    afro: { k: [0, 6, 10], s: [3, 11], h: [0, 2, 4, 6, 8, 10, 12, 14], p: [2, 5, 8, 13, 15] },
  };

  const pat = patterns[style];
  for (const step of pat.k) mixAt(data, kick, Math.floor(step * stepSec * sr), 0.95);
  for (const step of pat.s) mixAt(data, snare, Math.floor(step * stepSec * sr), 0.78);
  for (const step of pat.h) mixAt(data, hat, Math.floor(step * stepSec * sr), 0.42);
  for (const step of pat.p) mixAt(data, perc, Math.floor(step * stepSec * sr), 0.48);

  for (let i = 0; i < data.length; i++) {
    data[i] = softClip(data[i], 1.25);
  }
}

function synthesizeSampleData(sampleId: string, sr: number): Float32Array {
  const def = SAMPLE_LIBRARY.find((s) => s.id === sampleId);
  const duration = def ? def.duration : 0.4;
  const length = Math.max(256, Math.floor(duration * sr));
  const data = new Float32Array(length);
  const rng = createRng(sampleId);

  switch (sampleId) {
    case "kick-909-punch":
      synthKick(data, sr, rng, { startHz: 185, endHz: 52, pitchDecay: 0.035, ampDecay: 0.17, drive: 1.9, click: 0.55 });
      break;
    case "kick-808-sub":
      synthKick(data, sr, rng, { startHz: 140, endHz: 38, pitchDecay: 0.045, ampDecay: 0.34, drive: 1.4, click: 0.2 });
      break;
    case "kick-acoustic-tight":
      synthKick(data, sr, rng, { startHz: 165, endHz: 58, pitchDecay: 0.025, ampDecay: 0.12, drive: 1.2, click: 0.65 });
      break;
    case "kick-techno-rumble":
      synthKick(data, sr, rng, { startHz: 195, endHz: 46, pitchDecay: 0.038, ampDecay: 0.22, drive: 2.6, click: 0.5, rumble: 0.85 });
      break;
    case "kick-lofi-dusty":
      synthKick(data, sr, rng, { startHz: 135, endHz: 54, pitchDecay: 0.03, ampDecay: 0.14, drive: 1.5, click: 0.25, bitcrush: 2.2 });
      break;
    case "kick-house-thump":
      synthKick(data, sr, rng, { startHz: 170, endHz: 55, pitchDecay: 0.032, ampDecay: 0.16, drive: 1.6, click: 0.48 });
      break;
    case "kick-trap-hard":
      synthKick(data, sr, rng, { startHz: 210, endHz: 48, pitchDecay: 0.028, ampDecay: 0.15, drive: 3.1, click: 0.7 });
      break;
    case "kick-dnb-snap":
      synthKick(data, sr, rng, { startHz: 240, endHz: 68, pitchDecay: 0.018, ampDecay: 0.085, drive: 2.1, click: 0.75 });
      break;
    case "kick-vinyl-warm":
      synthKick(data, sr, rng, { startHz: 145, endHz: 50, pitchDecay: 0.034, ampDecay: 0.16, drive: 1.35, click: 0.3 });
      break;
    case "kick-industrial-stomp":
      synthKick(data, sr, rng, { startHz: 220, endHz: 44, pitchDecay: 0.04, ampDecay: 0.22, drive: 3.8, click: 0.8, rumble: 0.55 });
      break;

    case "snare-909-crisp":
      synthSnare(data, sr, rng, { bodyHz: 195, bodyDecay: 0.075, noiseDecay: 0.13, noiseCutoff: 2600, noiseMix: 0.72, drive: 1.6 });
      break;
    case "snare-808-snap":
      synthSnare(data, sr, rng, { bodyHz: 180, bodyDecay: 0.06, noiseDecay: 0.095, noiseCutoff: 3200, noiseMix: 0.65, drive: 1.5 });
      break;
    case "snare-acoustic-crack":
      synthSnare(data, sr, rng, { bodyHz: 225, bodyDecay: 0.09, noiseDecay: 0.15, noiseCutoff: 2200, noiseMix: 0.7, drive: 1.4 });
      break;
    case "snare-lofi-rim":
      synthSnare(data, sr, rng, { bodyHz: 170, bodyDecay: 0.065, noiseDecay: 0.10, noiseCutoff: 1500, noiseMix: 0.6, drive: 1.7 });
      break;
    case "snare-trap-tight":
      synthSnare(data, sr, rng, { bodyHz: 260, bodyDecay: 0.045, noiseDecay: 0.08, noiseCutoff: 4100, noiseMix: 0.75, drive: 1.9 });
      break;
    case "snare-dnb-neuro":
      synthSnare(data, sr, rng, { bodyHz: 215, bodyDecay: 0.08, noiseDecay: 0.12, noiseCutoff: 2900, noiseMix: 0.78, drive: 2.3 });
      break;
    case "clap-808-classic":
      synthSnare(data, sr, rng, { bodyHz: 160, bodyDecay: 0.02, noiseDecay: 0.12, noiseCutoff: 1450, noiseMix: 0.95, drive: 1.7, clapBursts: 3 });
      break;
    case "clap-909-layered":
      synthSnare(data, sr, rng, { bodyHz: 180, bodyDecay: 0.025, noiseDecay: 0.14, noiseCutoff: 1850, noiseMix: 0.95, drive: 1.8, clapBursts: 4 });
      break;
    case "clap-stadium-wide":
      synthSnare(data, sr, rng, { bodyHz: 140, bodyDecay: 0.03, noiseDecay: 0.24, noiseCutoff: 1300, noiseMix: 0.98, drive: 1.5, clapBursts: 5 });
      break;
    case "clap-finger-snap":
      synthSnare(data, sr, rng, { bodyHz: 950, bodyDecay: 0.015, noiseDecay: 0.045, noiseCutoff: 2600, noiseMix: 0.8, drive: 1.4, clapBursts: 2 });
      break;

    case "hat-909-closed":
      synthHat(data, sr, rng, { decay: 0.032, hpHz: 7200, metallic: 0.55, baseFreq: 320 });
      break;
    case "hat-909-open":
      synthHat(data, sr, rng, { decay: 0.19, hpHz: 6600, metallic: 0.62, baseFreq: 320 });
      break;
    case "hat-808-closed":
      synthHat(data, sr, rng, { decay: 0.026, hpHz: 7800, metallic: 0.82, baseFreq: 296 });
      break;
    case "hat-808-open":
      synthHat(data, sr, rng, { decay: 0.22, hpHz: 7200, metallic: 0.85, baseFreq: 296 });
      break;
    case "hat-trap-tick":
      synthHat(data, sr, rng, { decay: 0.018, hpHz: 8600, metallic: 0.6, baseFreq: 380 });
      break;
    case "hat-acoustic-pedal":
      synthHat(data, sr, rng, { decay: 0.048, hpHz: 5400, metallic: 0.35, baseFreq: 280 });
      break;
    case "hat-lofi-shaker":
      synthHat(data, sr, rng, { decay: 0.06, hpHz: 4200, metallic: 0.2, baseFreq: 260 });
      break;
    case "hat-ride-bell":
      synthHat(data, sr, rng, { decay: 0.36, hpHz: 5200, metallic: 0.88, baseFreq: 415 });
      break;

    case "perc-conga-high":
      synthPerc(data, sr, rng, { startHz: 410, endHz: 293, pitchDecay: 0.022, ampDecay: 0.095, noiseAmt: 0.25 });
      break;
    case "perc-conga-low":
      synthPerc(data, sr, rng, { startHz: 265, endHz: 196, pitchDecay: 0.028, ampDecay: 0.14, noiseAmt: 0.15 });
      break;
    case "perc-bongo-slap":
      synthPerc(data, sr, rng, { startHz: 560, endHz: 440, pitchDecay: 0.015, ampDecay: 0.075, noiseAmt: 0.3 });
      break;
    case "perc-cowbell-808":
      synthPerc(data, sr, rng, { startHz: 545, endHz: 545, pitchDecay: 0.01, ampDecay: 0.16, square: true });
      break;
    case "perc-clave-wood":
      synthPerc(data, sr, rng, { startHz: 2520, endHz: 2480, pitchDecay: 0.008, ampDecay: 0.028 });
      break;
    case "perc-rimshot-dry":
      synthPerc(data, sr, rng, { startHz: 920, endHz: 460, pitchDecay: 0.008, ampDecay: 0.032, fmRatio: 2.3, fmAmt: 1.8, noiseAmt: 0.4 });
      break;
    case "perc-tom-909-mid":
      synthPerc(data, sr, rng, { startHz: 215, endHz: 130, pitchDecay: 0.045, ampDecay: 0.16, noiseAmt: 0.12 });
      break;
    case "perc-tom-808-low":
      synthPerc(data, sr, rng, { startHz: 145, endHz: 87, pitchDecay: 0.055, ampDecay: 0.21 });
      break;
    case "perc-shaker-16th":
      synthHat(data, sr, rng, { decay: 0.055, hpHz: 4800, metallic: 0.1, baseFreq: 300 });
      break;
    case "perc-tambourine-hit":
      synthHat(data, sr, rng, { decay: 0.12, hpHz: 6200, metallic: 0.72, baseFreq: 520 });
      break;

    case "bass-808-spinz":
      synthBass(data, sr, { baseHz: 65.41, wave: "sine", decay: 0.62, drive: 2.2, cutoff: 800, reso: 1.0 });
      break;
    case "bass-808-zay":
      synthBass(data, sr, { baseHz: 65.41, wave: "sine", decay: 0.36, drive: 1.8, cutoff: 600, reso: 1.0 });
      break;
    case "bass-808-distorted":
      synthBass(data, sr, { baseHz: 65.41, wave: "sine", decay: 0.68, drive: 4.5, cutoff: 1400, reso: 1.2 });
      break;
    case "bass-808-glide":
      synthBass(data, sr, { baseHz: 65.41, glideToHz: 130.81, wave: "sine", decay: 0.58, drive: 2.4, cutoff: 900, reso: 1.0 });
      break;
    case "bass-reese-dark":
      synthBass(data, sr, { baseHz: 65.41, wave: "reese", decay: 0.95, drive: 2.0, cutoff: 680, reso: 1.6 });
      break;
    case "bass-sub-sine":
      synthBass(data, sr, { baseHz: 55.0, wave: "sine", decay: 0.75, drive: 1.1, cutoff: 400, reso: 0.8 });
      break;
    case "bass-acid-303":
      synthBass(data, sr, { baseHz: 65.41, wave: "acid", decay: 0.28, drive: 2.5, cutoff: 2600, reso: 5.5 });
      break;
    case "bass-fm-donk":
      synthBass(data, sr, { baseHz: 130.81, wave: "fm", decay: 0.18, drive: 1.6, cutoff: 2200, reso: 1.0 });
      break;
    case "bass-moog-pluck":
      synthBass(data, sr, { baseHz: 65.41, wave: "saw", decay: 0.22, drive: 1.8, cutoff: 1900, reso: 2.2 });
      break;
    case "bass-wobble-dub":
      synthBass(data, sr, { baseHz: 65.41, wave: "wobble", decay: 0.85, drive: 2.8, cutoff: 1600, reso: 3.8 });
      break;

    case "synth-juno-pad":
      synthChord(data, sr, { notes: [48, 55, 60, 63, 67], wave: "saw", attack: 0.28, decay: 1.1, cutoff: 1400, detune: 0.008 });
      break;
    case "synth-house-stab":
      synthChord(data, sr, { notes: [53, 56, 60, 63], wave: "saw", attack: 0.006, decay: 0.22, cutoff: 2600, detune: 0.006 });
      break;
    case "synth-rhodes-m9":
      synthChord(data, sr, { notes: [50, 53, 57, 60, 64], wave: "sine", attack: 0.01, decay: 0.85, cutoff: 2400, detune: 0.003 });
      break;
    case "synth-pluck-bell":
      synthChord(data, sr, { notes: [72, 79], wave: "bell", attack: 0.004, decay: 0.42, cutoff: 5000, detune: 0.002 });
      break;
    case "synth-brass-swell":
      synthChord(data, sr, { notes: [45, 52, 57, 60], wave: "saw", attack: 0.35, decay: 0.8, cutoff: 2400, detune: 0.01 });
      break;
    case "synth-supersaw-hit":
      synthChord(data, sr, { notes: [53, 57, 60, 64, 69], wave: "saw", attack: 0.012, decay: 0.48, cutoff: 4800, detune: 0.015 });
      break;
    case "synth-kalimba-arp":
      synthChord(data, sr, { notes: [67, 74], wave: "bell", attack: 0.003, decay: 0.24, cutoff: 3200, detune: 0.002 });
      break;
    case "synth-organ-m1":
      synthChord(data, sr, { notes: [48, 60, 67], wave: "organ", attack: 0.004, decay: 0.19, cutoff: 2800, detune: 0.003 });
      break;

    case "fx-noise-riser":
      synthFx(data, sr, rng, "riser");
      break;
    case "fx-downlifter-sweep":
      synthFx(data, sr, rng, "down");
      break;
    case "fx-sub-impact":
      synthFx(data, sr, rng, "impact");
      break;
    case "fx-laser-zap":
      synthFx(data, sr, rng, "laser");
      break;
    case "fx-vinyl-crackle":
      synthFx(data, sr, rng, "crackle");
      break;
    case "fx-reverse-cymbal":
      synthFx(data, sr, rng, "reverse");
      break;
    case "fx-tape-stop":
      synthFx(data, sr, rng, "tapestop");
      break;
    case "fx-glitch-stutter":
      synthFx(data, sr, rng, "glitch");
      break;

    case "vox-ah-airy":
      synthVocal(data, sr, rng, { baseHz: 261.63, formants: [730, 1090, 2440], attack: 0.08, decay: 0.55, breath: 0.28 });
      break;
    case "vox-hey-chant":
      synthVocal(data, sr, rng, { baseHz: 293.66, formants: [530, 1840, 2480], attack: 0.015, decay: 0.16, breath: 0.35 });
      break;
    case "vox-ooh-pad":
      synthVocal(data, sr, rng, { baseHz: 220.0, formants: [300, 870, 2240], attack: 0.22, decay: 0.85, breath: 0.22 });
      break;
    case "vox-chop-stutter":
      synthVocal(data, sr, rng, { baseHz: 349.23, formants: [660, 1720, 2410], attack: 0.01, decay: 0.45, breath: 0.15, stutter: true });
      break;
    case "vox-robot-formant":
      synthVocal(data, sr, rng, { baseHz: 130.81, formants: [450, 1350, 2600], attack: 0.01, decay: 0.38, breath: 0.05 });
      break;
    case "vox-breath-fx":
      synthVocal(data, sr, rng, { baseHz: 196.0, formants: [900, 2100, 3200], attack: 0.05, decay: 0.26, breath: 0.92 });
      break;

    case "foley-vinyl-needle":
      synthFoley(data, sr, rng, "needle");
      break;
    case "foley-camera-shutter":
      synthFoley(data, sr, rng, "shutter");
      break;
    case "foley-rain-texture":
      synthFoley(data, sr, rng, "rain");
      break;
    case "foley-metallic-clink":
      synthFoley(data, sr, rng, "clink");
      break;
    case "foley-wood-knock":
      synthFoley(data, sr, rng, "wood");
      break;
    case "foley-paper-rustle":
      synthFoley(data, sr, rng, "paper");
      break;

    case "loop-house-124":
      synthLoop(data, sr, 124, "house");
      break;
    case "loop-trap-140":
      synthLoop(data, sr, 140, "trap");
      break;
    case "loop-dnb-174":
      synthLoop(data, sr, 174, "dnb");
      break;
    case "loop-lofi-85":
      synthLoop(data, sr, 85, "lofi");
      break;
    case "loop-techno-132":
      synthLoop(data, sr, 132, "techno");
      break;
    case "loop-afro-112":
      synthLoop(data, sr, 112, "afro");
      break;

    default:
      synthKick(data, sr, rng, { startHz: 160, endHz: 50, pitchDecay: 0.03, ampDecay: 0.15, drive: 1.5, click: 0.4 });
      break;
  }

  normalizeAndFade(data, sr);
  return data;
}

export function getSampleBuffer(ctx: BaseAudioContext, sampleId: string): AudioBuffer {
  let ctxMap = bufferCache.get(ctx);
  if (!ctxMap) {
    ctxMap = new Map<string, AudioBuffer>();
    bufferCache.set(ctx, ctxMap);
  }
  const cached = ctxMap.get(sampleId);
  if (cached) return cached;

  const data = synthesizeSampleData(sampleId, ctx.sampleRate);
  const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buffer.getChannelData(0).set(data);
  ctxMap.set(sampleId, buffer);
  return buffer;
}

export function previewSample(sampleId: string, volume = 0.85): void {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  if (!sharedPreviewCtx || sharedPreviewCtx.state === "closed") {
    sharedPreviewCtx = new AudioCtx();
  }
  if (sharedPreviewCtx.state === "suspended") {
    void sharedPreviewCtx.resume();
  }

  if (activePreviewSource) {
    try {
      activePreviewSource.stop();
      activePreviewSource.disconnect();
    } catch {
      // already stopped
    }
    activePreviewSource = null;
  }
  if (activePreviewGain) {
    try {
      activePreviewGain.disconnect();
    } catch {
      // already disconnected
    }
    activePreviewGain = null;
  }

  const buffer = getSampleBuffer(sharedPreviewCtx, sampleId);
  const source = sharedPreviewCtx.createBufferSource();
  source.buffer = buffer;

  const gain = sharedPreviewCtx.createGain();
  gain.gain.value = Math.max(0, Math.min(1, volume));

  source.connect(gain);
  gain.connect(sharedPreviewCtx.destination);
  source.onended = () => {
    if (activePreviewSource === source) {
      activePreviewSource = null;
      activePreviewGain = null;
    }
  };

  activePreviewSource = source;
  activePreviewGain = gain;
  source.start();
}

export function getSamplePeaks(sampleId: string, bars = 48): number[] {
  const count = Math.max(1, Math.floor(bars));
  const key = sampleId + ":" + count;
  const cached = peaksCache.get(key);
  if (cached) return cached;

  const data = synthesizeSampleData(sampleId, DEFAULT_SAMPLE_RATE);
  const peaks: number[] = new Array(count);
  const step = data.length / count;
  let maxPeak = 0;

  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * step);
    const end = Math.max(start + 1, Math.floor((b + 1) * step));
    let p = 0;
    for (let i = start; i < end && i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > p) p = a;
    }
    peaks[b] = p;
    if (p > maxPeak) maxPeak = p;
  }

  if (maxPeak > 1e-6) {
    for (let b = 0; b < count; b++) {
      peaks[b] = peaks[b] / maxPeak;
    }
  }

  peaksCache.set(key, peaks);
  return peaks;
}
