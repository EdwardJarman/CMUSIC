export type LayoutMode = "classic" | "sonora";
export type SonoraView =
  | "instrument"
  | "piano-roll"
  | "steps"
  | "arrangement"
  | "audio"
  | "mixer"
  | "rack";

export type OscWave = "sine" | "triangle" | "sawtooth" | "square" | "pulse";
export type FilterType = "lowpass" | "highpass" | "bandpass" | "notch";
export type FilterSlope = 12 | 24;
export type LfoShape = "sine" | "triangle" | "sawtooth" | "square" | "sample-hold";
export type LfoDest = "none" | "pitch" | "cutoff" | "amp" | "pwm" | "pan";

export interface AdsrParams {
  attack: number;  // seconds
  decay: number;   // seconds
  sustain: number; // 0..1
  release: number; // seconds
}

export interface OscParams {
  wave: OscWave;
  octave: number;  // -2..2
  semi: number;    // -12..12
  detune: number;  // -100..100 cents
  level: number;   // 0..1
  phase: number;   // 0..360 deg
  pwm?: number;    // 0..1 (for osc2 / pulse)
}

export interface LfoParams {
  rate: number;    // Hz (0.05..20)
  shape: LfoShape;
  sync: boolean;
  dest1: LfoDest;
  amount1: number; // 0..1
  dest2: LfoDest;
  amount2: number; // 0..1
}

export interface SynthPatch {
  id: string;
  name: string;
  category: "LEAD" | "BASS" | "PAD" | "PLUCK" | "KEYS" | "FX" | "ARP";
  osc1: OscParams;
  osc2: OscParams;
  subLevel: number;   // 0..1
  noiseLevel: number; // 0..1
  filter: {
    type: FilterType;
    slope: FilterSlope;
    cutoff: number;   // Hz (20..20000)
    reso: number;     // 0..1
    drive: number;    // 0..1
    envAmt: number;   // -4..4 octaves
  };
  ampEnv: AdsrParams;
  filterEnv: AdsrParams;
  lfo1: LfoParams;
  lfo2: LfoParams;
  voices: number; // default 8
}

export type SampleCategory =
  | "Kicks"
  | "Snares & Claps"
  | "Hi-Hats"
  | "Percussion"
  | "808 & Bass"
  | "Synth & Chords"
  | "FX & Risers"
  | "Vocals & Chops"
  | "Foley"
  | "Loops";

export interface SampleDef {
  id: string;
  name: string;
  category: SampleCategory;
  bpm?: number;
  key?: string;
  duration: number;
  tags: string[];
}
