import type { LfoDest, LfoParams, OscParams, OscWave, SynthPatch } from "./types";
import { SONORA_PRESETS } from "./presets";

export interface SynthMeters {
  synthPeak: number;
  masterPeak: number;
  limiting: boolean;
  activeVoices: number;
  running: boolean;
}

interface OscBundle {
  oscs: OscillatorNode[];
  pwmDelay?: DelayNode;
  baseFreq: number;
  gain: GainNode;
}

interface ActiveVoice {
  id: number;
  midi: number;
  startedAt: number;
  released: boolean;
  stopTimer: ReturnType<typeof setTimeout> | null;
  oscBundles: OscBundle[];
  subOsc: OscillatorNode;
  subGain: GainNode;
  noiseSource: AudioBufferSourceNode | null;
  noiseGain: GainNode;
  lfoSources: Array<OscillatorNode | AudioBufferSourceNode>;
  filters: BiquadFilterNode[];
  tremoloGain: GainNode;
  ampGain: GainNode;
  panner: StereoPannerNode;
  nodesToDisconnect: AudioNode[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function dbToGain(db: number): number {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

function createDriveCurve(drive: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const amount = 1 + clamp(drive, 0, 1) * 24;
  const norm = Math.tanh(amount);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = drive <= 0.001 ? x : Math.tanh(x * amount) / norm;
  }
  return curve;
}

function createPhasePeriodicWave(
  ctx: AudioContext,
  wave: Exclude<OscWave, "pulse">,
  phaseDeg: number
): PeriodicWave {
  const harmonics = 32;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  const phi = (phaseDeg * Math.PI) / 180;

  for (let n = 1; n <= harmonics; n++) {
    let amp = 0;
    if (wave === "sine") {
      amp = n === 1 ? 1 : 0;
    } else if (wave === "sawtooth") {
      amp = (n % 2 === 1 ? 1 : -1) * (2 / (n * Math.PI));
    } else if (wave === "square") {
      amp = n % 2 === 1 ? 4 / (n * Math.PI) : 0;
    } else if (wave === "triangle") {
      if (n % 2 === 1) {
        const sign = ((n - 1) / 2) % 2 === 0 ? 1 : -1;
        amp = sign * (8 / (Math.PI * Math.PI * n * n));
      }
    }
    if (amp !== 0) {
      real[n] = amp * Math.sin(n * phi);
      imag[n] = amp * Math.cos(n * phi);
    }
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Paul Kellet pink-tinted white noise blend for musical warmth
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    data[i] = clamp(pink * 0.65 + white * 0.35, -1, 1);
  }
  return buffer;
}

function createSampleHoldBuffer(ctx: AudioContext): AudioBuffer {
  const steps = 64;
  const samplesPerStep = 256;
  const length = steps * samplesPerStep;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let s = 0; s < steps; s++) {
    const val = Math.random() * 2 - 1;
    const offset = s * samplesPerStep;
    for (let i = 0; i < samplesPerStep; i++) {
      data[offset + i] = val;
    }
  }
  return buffer;
}

function clonePatch(patch: SynthPatch): SynthPatch {
  return {
    ...patch,
    osc1: { ...patch.osc1 },
    osc2: { ...patch.osc2 },
    filter: { ...patch.filter },
    ampEnv: { ...patch.ampEnv },
    filterEnv: { ...patch.filterEnv },
    lfo1: { ...patch.lfo1 },
    lfo2: { ...patch.lfo2 },
  };
}

export class SonoraSynthEngine {
  private ctx: AudioContext | null = null;
  private patch: SynthPatch = clonePatch(SONORA_PRESETS[0]);
  private voices: ActiveVoice[] = [];
  private nextVoiceId = 1;

  private synthGain: GainNode | null = null;
  private synthPan: StereoPannerNode | null = null;
  private synthAnalyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private sampleHoldBuffer: AudioBuffer | null = null;
  private meterBuffer: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(256 * 4));

  private synthVolumeDb = -3;
  private synthPanValue = 0;
  private masterVolumeDb = 0;

  private previewTimers: Array<ReturnType<typeof setTimeout>> = [];

  public init(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.synthGain = this.ctx.createGain();
      this.synthGain.gain.value = dbToGain(this.synthVolumeDb);

      this.synthPan = this.ctx.createStereoPanner();
      this.synthPan.pan.value = this.synthPanValue;

      this.synthAnalyser = this.ctx.createAnalyser();
      this.synthAnalyser.fftSize = 256;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = dbToGain(this.masterVolumeDb);

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1.0;
      this.limiter.knee.value = 3.0;
      this.limiter.ratio.value = 12.0;
      this.limiter.attack.value = 0.002;
      this.limiter.release.value = 0.1;

      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 256;

      this.synthGain.connect(this.synthPan);
      this.synthPan.connect(this.synthAnalyser);
      this.synthAnalyser.connect(this.masterGain);
      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.masterAnalyser);
      this.masterAnalyser.connect(this.ctx.destination);

      this.noiseBuffer = createNoiseBuffer(this.ctx);
      this.sampleHoldBuffer = createSampleHoldBuffer(this.ctx);
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  public setPatch(patch: SynthPatch): void {
    this.patch = clonePatch(patch);
  }

  public getPatch(): SynthPatch {
    return clonePatch(this.patch);
  }

  public setSynthVolume(db: number): void {
    this.synthVolumeDb = clamp(db, -60, 12);
    if (this.ctx && this.synthGain) {
      this.synthGain.gain.setTargetAtTime(dbToGain(this.synthVolumeDb), this.ctx.currentTime, 0.015);
    }
  }

  public setSynthPan(pan: number): void {
    this.synthPanValue = clamp(pan, -1, 1);
    if (this.ctx && this.synthPan) {
      this.synthPan.pan.setTargetAtTime(this.synthPanValue, this.ctx.currentTime, 0.015);
    }
  }

  public setMasterVolume(db: number): void {
    this.masterVolumeDb = clamp(db, -60, 12);
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(dbToGain(this.masterVolumeDb), this.ctx.currentTime, 0.015);
    }
  }

  public noteOn(midi: number, velocity = 0.85): void {
    const ctx = this.init();
    if (!this.synthGain) return;

    const vel = clamp(velocity, 0.05, 1);
    const maxVoices = clamp(Math.round(this.patch.voices || 8), 1, 16);

    // Retrigger same MIDI note cleanly if already held
    const existing = this.voices.find((v) => v.midi === midi && !v.released);
    if (existing) {
      this.releaseVoice(existing, 0.02);
    }

    // Steal oldest voice if at polyphony limit
    while (this.voices.length >= maxVoices) {
      const oldest = this.voices[0];
      if (oldest) {
        this.destroyVoice(oldest);
      } else {
        break;
      }
    }

    const now = ctx.currentTime;
    const p = this.patch;
    const nodesToDisconnect: AudioNode[] = [];

    // Voice mixer -> Drive -> Filter(s) -> Tremolo -> Amp -> Panner -> Synth Channel
    const voiceMix = ctx.createGain();
    voiceMix.gain.value = 0.42;
    nodesToDisconnect.push(voiceMix);

    const driveShaper = ctx.createWaveShaper();
    driveShaper.curve = createDriveCurve(p.filter.drive);
    driveShaper.oversample = p.filter.drive > 0.15 ? "2x" : "none";
    nodesToDisconnect.push(driveShaper);

    const filters: BiquadFilterNode[] = [];
    const stageCount = p.filter.slope === 24 ? 2 : 1;
    const baseCutoff = clamp(p.filter.cutoff, 20, 20000);
    const stageQ = stageCount === 2 ? 0.5 + clamp(p.filter.reso, 0, 1) * 11 : 0.5 + clamp(p.filter.reso, 0, 1) * 18;

    for (let i = 0; i < stageCount; i++) {
      const f = ctx.createBiquadFilter();
      f.type = p.filter.type;
      f.frequency.setValueAtTime(baseCutoff, now);
      f.Q.setValueAtTime(stageQ, now);
      filters.push(f);
      nodesToDisconnect.push(f);
    }

    // Filter ADSR envelope
    const fEnv = p.filterEnv;
    const fAttack = Math.max(0.002, fEnv.attack);
    const fDecay = Math.max(0.005, fEnv.decay);
    const fSustain = clamp(fEnv.sustain, 0, 1);
    const envOctaves = clamp(p.filter.envAmt, -4, 4);
    const peakCutoff = clamp(baseCutoff * Math.pow(2, envOctaves), 20, 20000);
    const sustainCutoff = clamp(baseCutoff * Math.pow(2, envOctaves * fSustain), 20, 20000);

    for (const f of filters) {
      f.frequency.cancelScheduledValues(now);
      f.frequency.setValueAtTime(baseCutoff, now);
      f.frequency.linearRampToValueAtTime(peakCutoff, now + fAttack);
      f.frequency.exponentialRampToValueAtTime(Math.max(20, sustainCutoff), now + fAttack + fDecay);
    }

    const tremoloGain = ctx.createGain();
    tremoloGain.gain.value = 1.0;
    nodesToDisconnect.push(tremoloGain);

    const ampGain = ctx.createGain();
    const aEnv = p.ampEnv;
    const aAttack = Math.max(0.002, aEnv.attack);
    const aDecay = Math.max(0.005, aEnv.decay);
    const aSustain = clamp(aEnv.sustain, 0, 1);

    ampGain.gain.setValueAtTime(0.0001, now);
    ampGain.gain.linearRampToValueAtTime(vel, now + aAttack);
    ampGain.gain.linearRampToValueAtTime(Math.max(0.0001, vel * aSustain), now + aAttack + aDecay);
    nodesToDisconnect.push(ampGain);

    const panner = ctx.createStereoPanner();
    panner.pan.value = 0;
    nodesToDisconnect.push(panner);

    // Connect main voice chain
    voiceMix.connect(driveShaper);
    driveShaper.connect(filters[0]);
    if (filters.length === 2) {
      filters[0].connect(filters[1]);
      filters[1].connect(tremoloGain);
    } else {
      filters[0].connect(tremoloGain);
    }
    tremoloGain.connect(ampGain);
    ampGain.connect(panner);
    panner.connect(this.synthGain);

    // Oscillators 1 & 2
    const oscBundles: OscBundle[] = [];
    oscBundles.push(this.createOscBundle(ctx, midi, p.osc1, now, voiceMix, nodesToDisconnect));
    oscBundles.push(this.createOscBundle(ctx, midi, p.osc2, now, voiceMix, nodesToDisconnect));

    // Sub oscillator (1 octave below fundamental)
    const subOsc = ctx.createOscillator();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(midiToFreq(midi - 12), now);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(clamp(p.subLevel, 0, 1) * 0.65, now);
    subOsc.connect(subGain);
    subGain.connect(voiceMix);
    subOsc.start(now);
    nodesToDisconnect.push(subOsc, subGain);

    // Noise generator
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(clamp(p.noiseLevel, 0, 1) * 0.45, now);
    let noiseSource: AudioBufferSourceNode | null = null;
    if (this.noiseBuffer && p.noiseLevel > 0.001) {
      noiseSource = ctx.createBufferSource();
      noiseSource.buffer = this.noiseBuffer;
      noiseSource.loop = true;
      noiseSource.connect(noiseGain);
      noiseGain.connect(voiceMix);
      noiseSource.start(now);
      nodesToDisconnect.push(noiseSource);
    }
    nodesToDisconnect.push(noiseGain);

    // LFO 1 & LFO 2
    const lfoSources: Array<OscillatorNode | AudioBufferSourceNode> = [];
    this.attachLfo(ctx, p.lfo1, now, oscBundles, filters, tremoloGain, panner, lfoSources, nodesToDisconnect);
    this.attachLfo(ctx, p.lfo2, now, oscBundles, filters, tremoloGain, panner, lfoSources, nodesToDisconnect);

    const voice: ActiveVoice = {
      id: this.nextVoiceId++,
      midi,
      startedAt: now,
      released: false,
      stopTimer: null,
      oscBundles,
      subOsc,
      subGain,
      noiseSource,
      noiseGain,
      lfoSources,
      filters,
      tremoloGain,
      ampGain,
      panner,
      nodesToDisconnect,
    };

    this.voices.push(voice);
  }

  public noteOff(midi: number): void {
    for (const voice of this.voices) {
      if (voice.midi === midi && !voice.released) {
        this.releaseVoice(voice, this.patch.ampEnv.release);
      }
    }
  }

  public allNotesOff(): void {
    for (const t of this.previewTimers) {
      clearTimeout(t);
    }
    this.previewTimers = [];

    const snapshot = [...this.voices];
    for (const voice of snapshot) {
      this.releaseVoice(voice, 0.04);
    }
  }

  public getMeters(): SynthMeters {
    const running = this.ctx !== null && this.ctx.state === "running";
    if (!running || !this.synthAnalyser || !this.masterAnalyser || !this.limiter) {
      return {
        synthPeak: 0,
        masterPeak: 0,
        limiting: false,
        activeVoices: this.voices.length,
        running,
      };
    }

    const synthPeak = this.readPeak(this.synthAnalyser);
    const masterPeak = this.readPeak(this.masterAnalyser);
    const limiting = this.limiter.reduction < -0.5;

    return {
      synthPeak,
      masterPeak,
      limiting,
      activeVoices: this.voices.length,
      running,
    };
  }

  public previewPatch(patch: SynthPatch): void {
    this.init();
    this.setPatch(patch);
    this.allNotesOff();

    const notes =
      patch.category === "PAD" || patch.category === "KEYS"
        ? [57, 60, 64, 67] // Am7 chord
        : patch.category === "BASS"
          ? [45] // A2
          : patch.category === "FX"
            ? [60] // C4
            : [60, 64, 67]; // C major triad

    const holdMs = patch.category === "PAD" || patch.category === "FX" ? 750 : 380;

    for (const midi of notes) {
      this.noteOn(midi, 0.78);
    }

    const timer = setTimeout(() => {
      for (const midi of notes) {
        this.noteOff(midi);
      }
    }, holdMs);
    this.previewTimers.push(timer);
  }

  private createOscBundle(
    ctx: AudioContext,
    midi: number,
    params: OscParams,
    now: number,
    dest: AudioNode,
    nodesToDisconnect: AudioNode[]
  ): OscBundle {
    const effectiveMidi = midi + params.octave * 12 + params.semi;
    const baseFreq = midiToFreq(effectiveMidi);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(clamp(params.level, 0, 1) * 0.7, now);
    gain.connect(dest);
    nodesToDisconnect.push(gain);

    if (params.wave === "pulse") {
      // Classic dual-sawtooth PWM simulation: saw1 - delayed(saw2)
      const duty = clamp(params.pwm ?? 0.5, 0.06, 0.94);
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = "sawtooth";
      oscB.type = "sawtooth";
      oscA.frequency.setValueAtTime(baseFreq, now);
      oscB.frequency.setValueAtTime(baseFreq, now);
      oscA.detune.setValueAtTime(params.detune, now);
      oscB.detune.setValueAtTime(params.detune, now);

      const invertGain = ctx.createGain();
      invertGain.gain.value = -1;

      const pwmDelay = ctx.createDelay(0.1);
      const period = 1 / Math.max(20, baseFreq);
      pwmDelay.delayTime.setValueAtTime(clamp(duty * period, 0.0001, 0.095), now);

      oscA.connect(gain);
      oscB.connect(invertGain);
      invertGain.connect(pwmDelay);
      pwmDelay.connect(gain);

      oscA.start(now);
      oscB.start(now);

      nodesToDisconnect.push(oscA, oscB, invertGain, pwmDelay);
      return { oscs: [oscA, oscB], pwmDelay, baseFreq, gain };
    }

    const osc = ctx.createOscillator();
    if (params.phase && Math.abs(params.phase) > 0.5) {
      osc.setPeriodicWave(createPhasePeriodicWave(ctx, params.wave, params.phase));
    } else {
      osc.type = params.wave;
    }
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.detune.setValueAtTime(params.detune, now);
    osc.connect(gain);
    osc.start(now);
    nodesToDisconnect.push(osc);

    return { oscs: [osc], baseFreq, gain };
  }

  private attachLfo(
    ctx: AudioContext,
    lfo: LfoParams,
    now: number,
    oscBundles: OscBundle[],
    filters: BiquadFilterNode[],
    tremoloGain: GainNode,
    panner: StereoPannerNode,
    lfoSources: Array<OscillatorNode | AudioBufferSourceNode>,
    nodesToDisconnect: AudioNode[]
  ): void {
    const active1 = lfo.dest1 !== "none" && lfo.amount1 > 0.001;
    const active2 = lfo.dest2 !== "none" && lfo.amount2 > 0.001;
    if (!active1 && !active2) return;

    const rate = clamp(lfo.rate, 0.05, 20);
    let source: OscillatorNode | AudioBufferSourceNode;

    if (lfo.shape === "sample-hold" && this.sampleHoldBuffer) {
      const bufSrc = ctx.createBufferSource();
      bufSrc.buffer = this.sampleHoldBuffer;
      bufSrc.loop = true;
      // 64 steps per buffer; playbackRate scales step rate to lfo.rate
      const stepsPerSecAt1x = ctx.sampleRate / 256;
      bufSrc.playbackRate.setValueAtTime(rate / stepsPerSecAt1x, now);
      bufSrc.start(now);
      source = bufSrc;
    } else {
      const osc = ctx.createOscillator();
      osc.type = lfo.shape === "sample-hold" ? "square" : lfo.shape;
      osc.frequency.setValueAtTime(rate, now);
      osc.start(now);
      source = osc;
    }

    lfoSources.push(source);
    nodesToDisconnect.push(source);

    if (active1) {
      this.routeLfoDest(ctx, source, lfo.dest1, lfo.amount1, oscBundles, filters, tremoloGain, panner, nodesToDisconnect);
    }
    if (active2) {
      this.routeLfoDest(ctx, source, lfo.dest2, lfo.amount2, oscBundles, filters, tremoloGain, panner, nodesToDisconnect);
    }
  }

  private routeLfoDest(
    ctx: AudioContext,
    source: AudioNode,
    dest: LfoDest,
    amount: number,
    oscBundles: OscBundle[],
    filters: BiquadFilterNode[],
    tremoloGain: GainNode,
    panner: StereoPannerNode,
    nodesToDisconnect: AudioNode[]
  ): void {
    const amt = clamp(amount, 0, 1);
    if (dest === "none" || amt <= 0.001) return;

    if (dest === "pitch") {
      const g = ctx.createGain();
      g.gain.value = amt * 180; // cents
      source.connect(g);
      for (const b of oscBundles) {
        for (const osc of b.oscs) {
          g.connect(osc.detune);
        }
      }
      nodesToDisconnect.push(g);
    } else if (dest === "cutoff") {
      const g = ctx.createGain();
      g.gain.value = amt * 2400; // cents (±2 octaves)
      source.connect(g);
      for (const f of filters) {
        g.connect(f.detune);
      }
      nodesToDisconnect.push(g);
    } else if (dest === "amp") {
      const g = ctx.createGain();
      g.gain.value = amt * 0.45;
      source.connect(g);
      g.connect(tremoloGain.gain);
      nodesToDisconnect.push(g);
    } else if (dest === "pwm") {
      for (const b of oscBundles) {
        if (b.pwmDelay) {
          const g = ctx.createGain();
          const period = 1 / Math.max(20, b.baseFreq);
          g.gain.value = clamp(period * 0.32 * amt, 0, 0.03);
          source.connect(g);
          g.connect(b.pwmDelay.delayTime);
          nodesToDisconnect.push(g);
        }
      }
    } else if (dest === "pan") {
      const g = ctx.createGain();
      g.gain.value = amt * 0.85;
      source.connect(g);
      g.connect(panner.pan);
      nodesToDisconnect.push(g);
    }
  }

  private releaseVoice(voice: ActiveVoice, releaseSec: number): void {
    if (!this.ctx || voice.released) return;
    voice.released = true;

    const now = this.ctx.currentTime;
    const rel = Math.max(0.015, releaseSec);
    const fRel = Math.max(0.015, this.patch.filterEnv.release);

    voice.ampGain.gain.cancelScheduledValues(now);
    voice.ampGain.gain.setValueAtTime(Math.max(0.0001, voice.ampGain.gain.value), now);
    voice.ampGain.gain.exponentialRampToValueAtTime(0.0001, now + rel);

    const baseCutoff = clamp(this.patch.filter.cutoff, 20, 20000);
    for (const f of voice.filters) {
      f.frequency.cancelScheduledValues(now);
      f.frequency.setValueAtTime(Math.max(20, f.frequency.value), now);
      f.frequency.exponentialRampToValueAtTime(baseCutoff, now + fRel);
    }

    const cleanupDelayMs = Math.ceil((rel + 0.06) * 1000);
    voice.stopTimer = setTimeout(() => {
      this.destroyVoice(voice);
    }, cleanupDelayMs);
  }

  private destroyVoice(voice: ActiveVoice): void {
    if (voice.stopTimer !== null) {
      clearTimeout(voice.stopTimer);
      voice.stopTimer = null;
    }

    const idx = this.voices.indexOf(voice);
    if (idx !== -1) {
      this.voices.splice(idx, 1);
    }

    for (const b of voice.oscBundles) {
      for (const osc of b.oscs) {
        try {
          osc.stop();
        } catch {
          // already stopped
        }
      }
    }
    try {
      voice.subOsc.stop();
    } catch {
      // already stopped
    }
    if (voice.noiseSource) {
      try {
        voice.noiseSource.stop();
      } catch {
        // already stopped
      }
    }
    for (const lfo of voice.lfoSources) {
      try {
        lfo.stop();
      } catch {
        // already stopped
      }
    }
    for (const node of voice.nodesToDisconnect) {
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    }
  }

  private readPeak(analyser: AnalyserNode): number {
    analyser.getFloatTimeDomainData(this.meterBuffer);
    let peak = 0;
    for (let i = 0; i < this.meterBuffer.length; i++) {
      const abs = Math.abs(this.meterBuffer[i]);
      if (abs > peak) peak = abs;
    }
    return clamp(peak, 0, 1);
  }
}

export const sonoraEngine = new SonoraSynthEngine();
