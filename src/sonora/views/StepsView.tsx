import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Square,
  Volume2,
  VolumeX,
  Sparkles,
  Trash2,
  Shuffle,
  X,
  Keyboard,
} from "lucide-react";
import type { SampleCategory, SampleDef } from "../types";
import { SAMPLE_CATEGORIES, SAMPLE_LIBRARY } from "../sampleLibrary";
import { getSampleBuffer } from "../sampleSynth";

export interface StepsViewProps {
  bpm?: number;
  onBpmChange?: (bpm: number) => void;
  onTriggerSample?: (sampleId: string) => void;
  onTriggerNote?: (midi: number, velocity?: number) => void;
  samples?: SampleDef[];
  incomingSample?: { sample: SampleDef; seq: number } | null;
}

interface LaneDef {
  id: string;
  label: string;
  short: string;
  keyHint: string;
  kind: "sample" | "note";
  defaultSampleId?: string;
  midi?: number;
  accentColor: string;
}

const LANES: LaneDef[] = [
  { id: "kick", label: "Kick", short: "KCK", keyHint: "1", kind: "sample", defaultSampleId: "kick-909-punch", accentColor: "#ff777b" },
  { id: "snare", label: "Snare", short: "SNR", keyHint: "2", kind: "sample", defaultSampleId: "snare-909-crisp", accentColor: "#ffa560" },
  { id: "clap", label: "Clap", short: "CLP", keyHint: "3", kind: "sample", defaultSampleId: "clap-909-layered", accentColor: "#f6ce61" },
  { id: "ch", label: "Closed Hat", short: "CHH", keyHint: "4", kind: "sample", defaultSampleId: "hat-909-closed", accentColor: "#55dcab" },
  { id: "oh", label: "Open Hat", short: "OHH", keyHint: "5", kind: "sample", defaultSampleId: "hat-909-open", accentColor: "#42d4dd" },
  { id: "perc", label: "Perc / Rim", short: "PRC", keyHint: "6", kind: "sample", defaultSampleId: "perc-rimshot-dry", accentColor: "#619eff" },
  { id: "bass", label: "808 / Bass", short: "808", keyHint: "7", kind: "sample", defaultSampleId: "bass-808-spinz", accentColor: "#a18aff" },
  { id: "lead", label: "Synth Lead", short: "SYN", keyHint: "8", kind: "note", midi: 60, accentColor: "#eb84c9" },
];

type PresetId = "house" | "trap" | "lofi" | "techno" | "afrobeat" | "dnb";
type GridState = Record<string, number[]>; // 0 = off, 1 = normal, 2 = accent

interface BeatPreset {
  id: PresetId;
  label: string;
  bpm: number;
  swing: number;
  kit: Record<string, string>;
  steps: Record<string, { normal?: number[]; accent?: number[] }>;
}

const BEAT_PRESETS: BeatPreset[] = [
  {
    id: "house",
    label: "House",
    bpm: 124,
    swing: 14,
    kit: {
      kick: "kick-house-thump",
      snare: "snare-909-crisp",
      clap: "clap-909-layered",
      ch: "hat-909-closed",
      oh: "hat-909-open",
      perc: "perc-shaker-16th",
      bass: "bass-fm-donk",
    },
    steps: {
      kick: { accent: [0, 4, 8, 12, 16, 20, 24, 28] },
      snare: { normal: [12, 28, 30] },
      clap: { accent: [4, 12, 20, 28] },
      ch: { normal: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30], accent: [2, 10, 18, 26] },
      oh: { normal: [2, 6, 10, 14, 18, 22, 26, 30] },
      perc: { normal: [3, 7, 11, 15, 19, 23, 27, 31] },
      bass: { normal: [3, 6, 10, 14, 19, 22, 26, 30], accent: [0, 16] },
      lead: { normal: [0, 6, 12, 18, 24, 27, 30] },
    },
  },
  {
    id: "trap",
    label: "Trap",
    bpm: 140,
    swing: 8,
    kit: {
      kick: "kick-trap-hard",
      snare: "snare-trap-tight",
      clap: "clap-808-classic",
      ch: "hat-trap-tick",
      oh: "hat-808-open",
      perc: "perc-rimshot-dry",
      bass: "bass-808-spinz",
    },
    steps: {
      kick: { accent: [0, 10, 16, 26], normal: [7, 23] },
      snare: { accent: [8, 24], normal: [15, 31] },
      clap: { accent: [8, 24] },
      ch: {
        normal: [0, 2, 4, 6, 8, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 26, 27, 28, 29, 30, 31],
        accent: [0, 8, 16, 24],
      },
      oh: { normal: [6, 22] },
      perc: { normal: [3, 14, 19, 29] },
      bass: { accent: [0, 10, 16, 26], normal: [7, 14, 23, 30] },
      lead: { normal: [0, 4, 11, 16, 20, 28] },
    },
  },
  {
    id: "lofi",
    label: "Lo-Fi",
    bpm: 86,
    swing: 28,
    kit: {
      kick: "kick-lofi-dusty",
      snare: "snare-lofi-rim",
      clap: "clap-finger-snap",
      ch: "hat-lofi-shaker",
      oh: "hat-acoustic-pedal",
      perc: "foley-vinyl-needle",
      bass: "bass-sub-sine",
    },
    steps: {
      kick: { accent: [0, 10, 16, 26], normal: [7, 22] },
      snare: { accent: [4, 12, 20, 28], normal: [15] },
      clap: { normal: [12, 28] },
      ch: { normal: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30] },
      oh: { normal: [14, 30] },
      perc: { normal: [0, 16] },
      bass: { normal: [0, 8, 16, 24], accent: [0] },
      lead: { normal: [0, 3, 8, 11, 16, 19, 24, 29] },
    },
  },
  {
    id: "techno",
    label: "Techno",
    bpm: 132,
    swing: 6,
    kit: {
      kick: "kick-techno-rumble",
      snare: "snare-909-crisp",
      clap: "clap-909-layered",
      ch: "hat-909-closed",
      oh: "hat-ride-bell",
      perc: "perc-tom-909-mid",
      bass: "bass-acid-303",
    },
    steps: {
      kick: { accent: [0, 4, 8, 12, 16, 20, 24, 28] },
      snare: { normal: [14, 30] },
      clap: { normal: [4, 12, 20, 28] },
      ch: {
        normal: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19, 21, 22, 23, 25, 26, 27, 29, 30, 31],
        accent: [2, 6, 10, 14, 18, 22, 26, 30],
      },
      oh: { normal: [2, 6, 10, 14, 18, 22, 26, 30] },
      perc: { normal: [3, 11, 19, 27, 30] },
      bass: { normal: [2, 5, 8, 11, 14, 18, 21, 24, 27, 30], accent: [0, 16] },
      lead: { normal: [0, 3, 6, 10, 12, 16, 19, 22, 26, 28] },
    },
  },
  {
    id: "afrobeat",
    label: "Afrobeat",
    bpm: 112,
    swing: 22,
    kit: {
      kick: "kick-vinyl-warm",
      snare: "perc-rimshot-dry",
      clap: "clap-808-classic",
      ch: "perc-shaker-16th",
      oh: "hat-808-open",
      perc: "perc-conga-high",
      bass: "bass-808-zay",
    },
    steps: {
      kick: { accent: [0, 6, 12, 16, 22, 28], normal: [10, 26] },
      snare: { accent: [3, 11, 19, 27], normal: [6, 14, 22, 30] },
      clap: { normal: [4, 12, 20, 28] },
      ch: {
        normal: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31],
        accent: [0, 4, 8, 12, 16, 20, 24, 28],
      },
      oh: { normal: [14, 30] },
      perc: { normal: [2, 5, 9, 13, 18, 21, 25, 29], accent: [5, 21] },
      bass: { accent: [0, 6, 16, 22], normal: [10, 14, 26, 30] },
      lead: { normal: [0, 3, 6, 10, 16, 19, 22, 26] },
    },
  },
  {
    id: "dnb",
    label: "DnB",
    bpm: 172,
    swing: 0,
    kit: {
      kick: "kick-dnb-snap",
      snare: "snare-dnb-neuro",
      clap: "clap-stadium-wide",
      ch: "hat-909-closed",
      oh: "hat-909-open",
      perc: "perc-tambourine-hit",
      bass: "bass-reese-dark",
    },
    steps: {
      kick: { accent: [0, 10, 16, 26], normal: [22] },
      snare: { accent: [4, 12, 20, 28], normal: [7, 9, 15, 23, 25, 31] },
      clap: { normal: [12, 28] },
      ch: { normal: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30], accent: [2, 6, 10, 14, 18, 22, 26, 30] },
      oh: { normal: [6, 14, 22, 30] },
      perc: { normal: [2, 6, 10, 14, 18, 22, 26, 30] },
      bass: { accent: [0, 16], normal: [6, 10, 22, 26] },
      lead: { normal: [0, 6, 10, 16, 22, 28] },
    },
  },
];

const LEAD_SCALES: Record<string, { label: string; notes: number[] }> = {
  cmin: { label: "C Minor", notes: [60, 63, 67, 70, 67, 63, 65, 67, 72, 70, 67, 63, 65, 63, 60, 67] },
  fmin: { label: "F Minor", notes: [53, 56, 60, 63, 60, 56, 58, 60, 65, 63, 60, 56, 58, 56, 53, 60] },
  ddor: { label: "D Dorian", notes: [62, 65, 69, 72, 69, 65, 64, 67, 74, 72, 69, 65, 67, 64, 62, 69] },
  gmin: { label: "G Minor", notes: [55, 58, 62, 65, 62, 58, 60, 62, 67, 65, 62, 58, 60, 58, 55, 62] },
};

function makeEmptyGrid(steps = 32): GridState {
  const g: GridState = {};
  for (const lane of LANES) g[lane.id] = Array(steps).fill(0);
  return g;
}

function buildPresetGrid(preset: BeatPreset): GridState {
  const g = makeEmptyGrid(32);
  for (const lane of LANES) {
    const def = preset.steps[lane.id];
    if (!def) continue;
    for (const i of def.normal ?? []) {
      if (i >= 0 && i < 32) g[lane.id][i] = 1;
    }
    for (const i of def.accent ?? []) {
      if (i >= 0 && i < 32) g[lane.id][i] = 2;
    }
  }
  return g;
}

function makeDefaultKit(): Record<string, string> {
  const kit: Record<string, string> = {};
  for (const lane of LANES) {
    if (lane.defaultSampleId) kit[lane.id] = lane.defaultSampleId;
  }
  return kit;
}

function makeDefaultVolumes(): Record<string, number> {
  const vols: Record<string, number> = {};
  for (const lane of LANES) {
    vols[lane.id] = lane.id === "ch" || lane.id === "perc" ? 76 : 88;
  }
  return vols;
}

function pickLaneForSample(sample: SampleDef, fallbackLaneId: string): string {
  const id = sample.id.toLowerCase();
  const cat = sample.category;
  if (cat === "Kicks") return "kick";
  if (cat === "Snares & Claps") {
    return id.includes("clap") || id.includes("snap") ? "clap" : "snare";
  }
  if (cat === "Hi-Hats") {
    return id.includes("open") || id.includes("ride") ? "oh" : "ch";
  }
  if (cat === "Percussion" || cat === "Foley") return "perc";
  if (cat === "808 & Bass") return "bass";
  return fallbackLaneId === "lead" ? "perc" : fallbackLaneId;
}

export const StepsView: React.FC<StepsViewProps> = ({
  bpm: externalBpm,
  onBpmChange,
  onTriggerSample,
  onTriggerNote,
  samples,
  incomingSample,
}) => {
  const library = useMemo(
    () => (samples && samples.length > 0 ? samples : SAMPLE_LIBRARY),
    [samples]
  );

  const sampleMap = useMemo(() => {
    const m = new Map<string, SampleDef>();
    for (const s of library) m.set(s.id, s);
    return m;
  }, [library]);

  const groupedSamples = useMemo(() => {
    const map = new Map<SampleCategory, SampleDef[]>();
    for (const cat of SAMPLE_CATEGORIES) map.set(cat, []);
    for (const s of library) {
      const list = map.get(s.category);
      if (list) list.push(s);
    }
    return SAMPLE_CATEGORIES.map((cat) => ({
      category: cat,
      items: map.get(cat) ?? [],
    })).filter((g) => g.items.length > 0);
  }, [library]);

  const [stepCount, setStepCount] = useState<16 | 32>(16);
  const [internalBpm, setInternalBpm] = useState<number>(externalBpm ?? 124);
  const [swing, setSwing] = useState<number>(14);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(-1);
  const [activePreset, setActivePreset] = useState<string>("house");
  const [grid, setGrid] = useState<GridState>(() => buildPresetGrid(BEAT_PRESETS[0]));
  const [laneSamples, setLaneSamples] = useState<Record<string, string>>(() => ({
    ...makeDefaultKit(),
    ...BEAT_PRESETS[0].kit,
  }));
  const [laneVolumes, setLaneVolumes] = useState<Record<string, number>>(() => makeDefaultVolumes());
  const [muted, setMuted] = useState<Record<string, boolean>>({});
  const [soloed, setSoloed] = useState<Record<string, boolean>>({});
  const [hitPads, setHitPads] = useState<Record<string, boolean>>({});
  const [selectedLaneId, setSelectedLaneId] = useState<string>("kick");
  const [leadScale, setLeadScale] = useState<string>("cmin");
  const lastIncomingSeqRef = useRef<number>(0);

  const bpm = externalBpm ?? internalBpm;

  const audioCtxRef = useRef<AudioContext | null>(null);
  const hitTimersRef = useRef<Record<string, number>>({});

  const gridRef = useRef(grid);
  gridRef.current = grid;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const soloedRef = useRef(soloed);
  soloedRef.current = soloed;
  const laneSamplesRef = useRef(laneSamples);
  laneSamplesRef.current = laneSamples;
  const laneVolumesRef = useRef(laneVolumes);
  laneVolumesRef.current = laneVolumes;
  const stepCountRef = useRef(stepCount);
  stepCountRef.current = stepCount;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const swingRef = useRef(swing);
  swingRef.current = swing;
  const leadScaleRef = useRef(leadScale);
  leadScaleRef.current = leadScale;
  const triggerSampleRef = useRef(onTriggerSample);
  triggerSampleRef.current = onTriggerSample;
  const triggerNoteRef = useRef(onTriggerNote);
  triggerNoteRef.current = onTriggerNote;

  useEffect(() => {
    return () => {
      for (const timer of Object.values(hitTimersRef.current)) {
        window.clearTimeout(timer);
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close();
      }
    };
  }, []);

  const flashPad = useCallback((laneId: string) => {
    setHitPads((prev) => (prev[laneId] ? prev : { ...prev, [laneId]: true }));
    if (hitTimersRef.current[laneId]) {
      window.clearTimeout(hitTimersRef.current[laneId]);
    }
    hitTimersRef.current[laneId] = window.setTimeout(() => {
      setHitPads((prev) => {
        if (!prev[laneId]) return prev;
        const next = { ...prev };
        delete next[laneId];
        return next;
      });
    }, 150);
  }, []);

  const playPolySample = useCallback((sampleId: string, volume = 0.85) => {
    if (typeof window === "undefined") {
      triggerSampleRef.current?.(sampleId);
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      triggerSampleRef.current?.(sampleId);
      return;
    }
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const buffer = getSampleBuffer(ctx, sampleId);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = Math.max(0.02, Math.min(1.25, volume));
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start();
    } catch {
      triggerSampleRef.current?.(sampleId);
    }
  }, []);

  const triggerLane = useCallback(
    (lane: LaneDef, stepIdx?: number, accent = false) => {
      const vol = (laneVolumesRef.current[lane.id] ?? 85) / 100;
      const vel = accent ? 1.0 : 0.72;
      flashPad(lane.id);
      if (lane.kind === "sample") {
        const sid = laneSamplesRef.current[lane.id] ?? lane.defaultSampleId ?? SAMPLE_LIBRARY[0].id;
        playPolySample(sid, vol * vel);
      } else {
        const notes = LEAD_SCALES[leadScaleRef.current]?.notes ?? LEAD_SCALES.cmin.notes;
        const midi =
          stepIdx !== undefined
            ? notes[stepIdx % notes.length]
            : lane.midi ?? notes[0];
        triggerNoteRef.current?.(midi, Math.min(1, vol * vel));
      }
    },
    [flashPad, playPolySample]
  );

  useEffect(() => {
    if (!isPlaying) {
      setCurrentStep(-1);
      return;
    }

    let cancelled = false;
    let step = 0;
    let timerId: number | undefined;

    const tick = () => {
      if (cancelled) return;
      const total = stepCountRef.current;
      const activeIdx = step % total;
      setCurrentStep(activeIdx);

      const g = gridRef.current;
      const m = mutedRef.current;
      const s = soloedRef.current;
      const anySolo = Object.values(s).some(Boolean);

      for (const lane of LANES) {
        if (m[lane.id]) continue;
        if (anySolo && !s[lane.id]) continue;
        const cell = g[lane.id]?.[activeIdx] ?? 0;
        if (cell > 0) {
          triggerLane(lane, activeIdx, cell === 2);
        }
      }

      const baseMs = (60 / Math.max(40, bpmRef.current) / 4) * 1000;
      const swingFactor = (swingRef.current / 100) * 0.45;
      const delayMs =
        activeIdx % 2 === 0 ? baseMs * (1 + swingFactor) : baseMs * (1 - swingFactor);

      step = (activeIdx + 1) % total;
      timerId = window.setTimeout(tick, Math.max(25, delayMs));
    };

    tick();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [isPlaying, triggerLane]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key >= "1" && e.key <= "8") {
        const idx = Number(e.key) - 1;
        const lane = LANES[idx];
        if (lane) {
          e.preventDefault();
          triggerLane(lane, undefined, e.shiftKey);
        }
      } else if (e.code === "Space" && target?.tagName !== "BUTTON") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerLane]);

  const handleBpm = (next: number) => {
    const clamped = Math.max(60, Math.min(200, next));
    setInternalBpm(clamped);
    onBpmChange?.(clamped);
  };

  const toggleCell = (laneId: string, stepIdx: number, accent = false) => {
    setActivePreset("custom");
    setGrid((prev) => {
      const nextRow = [...(prev[laneId] ?? Array(32).fill(0))];
      if (accent) {
        nextRow[stepIdx] = nextRow[stepIdx] === 2 ? 0 : 2;
      } else {
        nextRow[stepIdx] = nextRow[stepIdx] > 0 ? 0 : 1;
      }
      return { ...prev, [laneId]: nextRow };
    });
  };

  const applyPreset = (preset: BeatPreset) => {
    setGrid(buildPresetGrid(preset));
    setLaneSamples((prev) => ({ ...prev, ...preset.kit }));
    setSwing(preset.swing);
    handleBpm(preset.bpm);
    setActivePreset(preset.id);
  };

  const clearAll = () => {
    setGrid(makeEmptyGrid(32));
    setActivePreset("custom");
  };

  const clearLane = (laneId: string) => {
    setActivePreset("custom");
    setGrid((prev) => ({ ...prev, [laneId]: Array(32).fill(0) }));
  };

  const randomizeFill = () => {
    setActivePreset("custom");
    setGrid((prev) => {
      const next: GridState = {};
      for (const lane of LANES) {
        const row = [...(prev[lane.id] ?? Array(32).fill(0))];
        for (let i = 0; i < 32; i++) {
          const isBarEnd = i % 16 >= 12;
          if (lane.id === "kick") {
            if (i % 4 === 0) row[i] = Math.random() > 0.18 ? 2 : 0;
            else if (i % 2 === 0) row[i] = Math.random() > 0.78 ? 1 : 0;
            else row[i] = Math.random() > 0.9 ? 1 : 0;
          } else if (lane.id === "snare" || lane.id === "clap") {
            if (i % 8 === 4) row[i] = 2;
            else if (isBarEnd && Math.random() > 0.65) row[i] = 1;
            else row[i] = Math.random() > 0.92 ? 1 : 0;
          } else if (lane.id === "ch") {
            row[i] = i % 2 === 0 ? (Math.random() > 0.2 ? 1 : 2) : Math.random() > 0.55 ? 1 : 0;
          } else if (lane.id === "oh") {
            row[i] = i % 4 === 2 && Math.random() > 0.45 ? 1 : 0;
          } else if (lane.id === "perc") {
            row[i] = Math.random() > (isBarEnd ? 0.52 : 0.78) ? (Math.random() > 0.7 ? 2 : 1) : 0;
          } else if (lane.id === "bass") {
            row[i] = i % 4 === 0 || (i % 2 === 1 && Math.random() > 0.72) ? (i % 8 === 0 ? 2 : 1) : 0;
          } else {
            row[i] = Math.random() > 0.74 ? 1 : 0;
          }
        }
        next[lane.id] = row;
      }
      return next;
    });
  };

  const handleSampleSwap = (lane: LaneDef, nextSampleId: string) => {
    setSelectedLaneId(lane.id);
    setLaneSamples((prev) => ({ ...prev, [lane.id]: nextSampleId }));
    flashPad(lane.id);
    const vol = (laneVolumes[lane.id] ?? 85) / 100;
    playPolySample(nextSampleId, vol * 0.85);
  };

  useEffect(() => {
    if (!incomingSample || incomingSample.seq === lastIncomingSeqRef.current) return;
    lastIncomingSeqRef.current = incomingSample.seq;
    const targetLane = pickLaneForSample(incomingSample.sample, selectedLaneId);
    setSelectedLaneId(targetLane);
    setLaneSamples((prev) => ({ ...prev, [targetLane]: incomingSample.sample.id }));
    flashPad(targetLane);
    const vol = (laneVolumesRef.current[targetLane] ?? 85) / 100;
    playPolySample(incomingSample.sample.id, vol * 0.85);
  }, [incomingSample, selectedLaneId, flashPad, playPolySample]);

  const anySolo = useMemo(() => Object.values(soloed).some(Boolean), [soloed]);

  const activeStepsCount = useMemo(() => {
    let count = 0;
    for (const lane of LANES) {
      for (let i = 0; i < stepCount; i++) {
        if ((grid[lane.id]?.[i] ?? 0) > 0) count++;
      }
    }
    return count;
  }, [grid, stepCount]);

  return (
    <div
      className="flex h-full w-full flex-col select-none overflow-hidden"
      style={{ background: "#12141a", color: "#dce0ea" }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5"
        style={{ background: "#1c1e25", borderBottom: "1px solid #30323b" }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className={isPlaying ? "sonora-btn sonora-btn-primary" : "sonora-btn"}
            style={{
              background: isPlaying
                ? "#58e8a3"
                : "color-mix(in srgb, var(--accent, #a18aff) 18%, #22242d)",
              color: isPlaying ? "#0d1612" : "var(--accent, #a18aff)",
              border: isPlaying
                ? "1px solid #58e8a3"
                : "1px solid color-mix(in srgb, var(--accent, #a18aff) 45%, transparent)",
              fontWeight: 650,
              padding: "0 14px",
              height: 30,
              boxShadow: isPlaying ? "0 0 14px rgba(88, 232, 163, 0.35)" : "none",
            }}
          >
            {isPlaying ? (
              <Square style={{ width: 13, height: 13 }} className="fill-current" />
            ) : (
              <Play style={{ width: 13, height: 13 }} className="fill-current" />
            )}
            <span>{isPlaying ? "STOP" : "PLAY BEAT"}</span>
          </button>

          <div
            className="flex items-center gap-2 rounded-md px-2.5 py-1"
            style={{ background: "#12141a", border: "1px solid #30323b" }}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "#9196a6" }}>
              BPM
            </span>
            <input
              type="range"
              min={60}
              max={200}
              value={bpm}
              onChange={(e) => handleBpm(Number(e.target.value))}
              className="sonora-range"
              style={{ width: 78 }}
            />
            <span className="w-8 text-right font-mono text-xs font-semibold" style={{ color: "var(--accent, #a18aff)" }}>
              {bpm}
            </span>
          </div>

          <div
            className="flex items-center gap-2 rounded-md px-2.5 py-1"
            style={{ background: "#12141a", border: "1px solid #30323b" }}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "#9196a6" }}>
              SWING
            </span>
            <input
              type="range"
              min={0}
              max={65}
              value={swing}
              onChange={(e) => setSwing(Number(e.target.value))}
              className="sonora-range"
              style={{ width: 64 }}
            />
            <span className="w-8 text-right font-mono text-xs" style={{ color: "#ffd46e" }}>
              {swing}%
            </span>
          </div>

          <div
            className="flex overflow-hidden rounded-md p-0.5"
            style={{ background: "#12141a", border: "1px solid #30323b" }}
          >
            {([16, 32] as const).map((len) => {
              const active = stepCount === len;
              return (
                <button
                  key={len}
                  type="button"
                  onClick={() => setStepCount(len)}
                  className={active ? "sonora-tab is-active" : "sonora-tab"}
                  style={{
                    minHeight: 22,
                    height: 22,
                    padding: "0 9px",
                    fontSize: 11,
                    fontWeight: 600,
                    borderRadius: 4,
                    background: active
                      ? "color-mix(in srgb, var(--accent, #a18aff) 22%, #22242d)"
                      : "transparent",
                    color: active ? "var(--accent, #a18aff)" : "#9196a6",
                  }}
                >
                  {len} STEPS
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="mr-0.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: "#9196a6" }}
          >
            <Sparkles style={{ width: 12, height: 12, color: "var(--accent, #a18aff)" }} />
            Kits
          </span>
          {BEAT_PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={active ? "sonora-btn sonora-btn-primary" : "sonora-btn"}
                style={{
                  minHeight: 24,
                  height: 24,
                  padding: "0 9px",
                  fontSize: 11,
                  fontWeight: active ? 650 : 500,
                  background: active ? "var(--accent, #a18aff)" : "#20222b",
                  color: active ? "#12101e" : "#dce0ea",
                  border: active ? "1px solid var(--accent, #a18aff)" : "1px solid #30323b",
                }}
              >
                {preset.label}
              </button>
            );
          })}

          <div className="mx-1 h-4 w-px" style={{ background: "#30323b" }} />

          <button
            type="button"
            onClick={randomizeFill}
            className="sonora-btn"
            title="Generate a fresh rhythmic fill"
            style={{
              minHeight: 24,
              height: 24,
              padding: "0 9px",
              fontSize: 11,
              fontWeight: 550,
              background: "#20222b",
              color: "#ffd46e",
              border: "1px solid #30323b",
            }}
          >
            <Shuffle style={{ width: 12, height: 12 }} />
            <span>Fill</span>
          </button>

          <button
            type="button"
            onClick={clearAll}
            className="sonora-btn"
            title="Clear all steps"
            style={{
              minHeight: 24,
              height: 24,
              padding: "0 9px",
              fontSize: 11,
              fontWeight: 550,
              background: "#20222b",
              color: "#ff9b73",
              border: "1px solid #30323b",
            }}
          >
            <Trash2 style={{ width: 12, height: 12 }} />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-3.5">
        <div
          className="rounded-xl p-3"
          style={{ background: "#181a21", border: "1px solid #2b2e39" }}
        >
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="text-[10px] font-bold uppercase tracking-[0.14em]"
                style={{ color: "#f3f2ff" }}
              >
                Live Drum Pads
              </span>
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                style={{ background: "#20222b", color: "var(--accent, #a18aff)", border: "1px solid #30323b" }}
              >
                82-SAMPLE KIT
              </span>
            </div>
            <span
              className="inline-flex items-center gap-1.5 text-[10px]"
              style={{ color: "#9196a6" }}
            >
              <Keyboard style={{ width: 12, height: 12 }} />
              Press keys <span className="font-mono font-semibold" style={{ color: "#dce0ea" }}>1–8</span> or click pads ·{" "}
              <span className="font-mono font-semibold" style={{ color: "#dce0ea" }}>Space</span> Play/Stop
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 xl:grid-cols-8">
            {LANES.map((lane) => {
              const isHit = !!hitPads[lane.id];
              const isMuted = !!muted[lane.id];
              const sampleDef =
                lane.kind === "sample"
                  ? sampleMap.get(laneSamples[lane.id] ?? lane.defaultSampleId ?? "")
                  : undefined;
              const subLabel =
                lane.kind === "sample"
                  ? sampleDef?.name ?? laneSamples[lane.id]
                  : LEAD_SCALES[leadScale]?.label ?? "Poly Synth";
              const catLabel =
                lane.kind === "sample" ? sampleDef?.category ?? "Sample" : "Poly Synth";

              return (
                <button
                  key={lane.id}
                  type="button"
                  onPointerDown={() => {
                    if (lane.kind === "sample") setSelectedLaneId(lane.id);
                    triggerLane(lane, undefined, true);
                  }}
                  className={isHit ? "sonora-pad is-hit" : "sonora-pad"}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "stretch",
                    justifyContent: "space-between",
                    gap: 4,
                    minHeight: 68,
                    padding: "8px 9px",
                    borderRadius: 8,
                    textAlign: "left",
                    opacity: isMuted ? 0.45 : 1,
                    background: isHit
                      ? "linear-gradient(160deg, " + lane.accentColor + "44, " + lane.accentColor + "20)"
                      : "linear-gradient(180deg, #222530 0%, #1a1c24 100%)",
                    border: isHit ? "1px solid " + lane.accentColor : "1px solid #30323b",
                    boxShadow: isHit
                      ? "0 0 18px " + lane.accentColor + "55, inset 0 0 12px " + lane.accentColor + "30"
                      : "inset 0 2px 0 " + lane.accentColor + "aa",
                    transform: isHit ? "scale(0.97)" : "scale(1)",
                    transition: "transform 70ms ease, box-shadow 110ms ease, border-color 110ms ease",
                  }}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none"
                      style={{
                        background: isHit ? lane.accentColor : "#12141a",
                        color: isHit ? "#12101e" : "#dce0ea",
                        border: "1px solid " + (isHit ? lane.accentColor : "#30323b"),
                      }}
                    >
                      {lane.keyHint}
                    </span>
                    <span
                      className="truncate text-[9px] font-medium uppercase tracking-wider"
                      style={{ color: "#9196a6" }}
                    >
                      {catLabel}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div
                      className="truncate text-[12px] font-bold leading-tight"
                      style={{ color: "#f3f2ff" }}
                    >
                      {lane.label}
                    </div>
                    <div
                      className="mt-0.5 truncate text-[10px] leading-tight"
                      style={{ color: isHit ? "#f3f2ff" : "#9ea4b5" }}
                    >
                      {subLabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="min-w-[880px] rounded-xl p-3.5"
          style={{ background: "#181a21", border: "1px solid #2b2e39" }}
        >
          <div className="mb-2 flex items-center gap-3">
            <div
              className="flex w-[276px] shrink-0 items-center justify-between pr-1 text-[10px] font-semibold uppercase tracking-widest"
              style={{ color: "#9196a6" }}
            >
              <span>Lane · Sample Swapper</span>
              <span>M / S · Vol</span>
            </div>
            <div
              className="grid flex-1 gap-1"
              style={{ gridTemplateColumns: "repeat(" + stepCount + ", minmax(0, 1fr))" }}
            >
              {Array.from({ length: stepCount }, (_, i) => {
                const isBarStart = i % 4 === 0;
                const isActive = currentStep === i;
                return (
                  <div
                    key={i}
                    className="flex flex-col items-center justify-center rounded py-0.5 font-mono text-[10px]"
                    style={{
                      background: isActive
                        ? "color-mix(in srgb, var(--accent, #a18aff) 25%, #20222b)"
                        : "transparent",
                      color: isActive ? "#f3f2ff" : isBarStart ? "#dce0ea" : "#686d7d",
                      fontWeight: isActive || isBarStart ? 700 : 500,
                      marginLeft: i > 0 && isBarStart ? 3 : 0,
                    }}
                  >
                    <span>{i + 1}</span>
                    <span
                      className="mt-0.5 h-1 w-1 rounded-full"
                      style={{
                        background: isActive ? "#58e8a3" : isBarStart ? "#383b45" : "transparent",
                        boxShadow: isActive ? "0 0 6px #58e8a3" : "none",
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            {LANES.map((lane) => {
              const isMuted = !!muted[lane.id];
              const isSolo = !!soloed[lane.id];
              const dimmed = isMuted || (anySolo && !isSolo);
              const isHit = !!hitPads[lane.id];
              const vol = laneVolumes[lane.id] ?? 85;
              const currentSampleId = laneSamples[lane.id] ?? lane.defaultSampleId ?? "";

              return (
                <div
                  key={lane.id}
                  className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-opacity"
                  style={{
                    background: "#1c1e25",
                    border: isHit ? "1px solid " + lane.accentColor + "88" : "1px solid #282b36",
                    opacity: dimmed ? 0.45 : 1,
                  }}
                >
                  <div className="flex w-[276px] shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onPointerDown={() => {
                    if (lane.kind === "sample") setSelectedLaneId(lane.id);
                    triggerLane(lane, undefined, true);
                  }}
                      title={"Audition " + lane.label + " (Key " + lane.keyHint + ")"}
                      className="sonora-btn-icon"
                      style={{
                        width: 28,
                        height: 28,
                        minHeight: 28,
                        padding: 0,
                        borderRadius: 6,
                        background: isHit ? lane.accentColor : "#14161c",
                        color: isHit ? "#12101e" : lane.accentColor,
                        border: "1px solid " + lane.accentColor + "66",
                        fontFamily: "ui-monospace, monospace",
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    >
                      {lane.short}
                    </button>

                    <div className="min-w-0 flex-1">
                      {lane.kind === "sample" ? (
                        <select
                          aria-label={lane.label + " sample"}
                          value={currentSampleId}
                          onChange={(e) => handleSampleSwap(lane, e.target.value)}
                          className="sonora-select w-full truncate rounded px-1.5 py-1 text-[11px] font-medium"
                          style={{
                            background: "#12141a",
                            color: "#dce0ea",
                            border: "1px solid #30323b",
                            height: 28,
                          }}
                        >
                          {groupedSamples.map((group) => (
                            <optgroup key={group.category} label={group.category}>
                              {group.items.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.name}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      ) : (
                        <select
                          aria-label="Synth Lead scale"
                          value={leadScale}
                          onChange={(e) => setLeadScale(e.target.value)}
                          className="sonora-select w-full truncate rounded px-1.5 py-1 text-[11px] font-medium"
                          style={{
                            background: "#12141a",
                            color: "#eb84c9",
                            border: "1px solid #30323b",
                            height: 28,
                          }}
                        >
                          {Object.entries(LEAD_SCALES).map(([key, sc]) => (
                            <option key={key} value={key}>
                              Synth · {sc.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setMuted((m) => ({ ...m, [lane.id]: !m[lane.id] }))}
                      title={isMuted ? "Unmute lane" : "Mute lane"}
                      className="sonora-btn-icon"
                      style={{
                        width: 22,
                        height: 24,
                        minHeight: 24,
                        padding: 0,
                        fontSize: 10,
                        fontWeight: 700,
                        borderRadius: 4,
                        background: isMuted ? "#ff9b73" : "#14161c",
                        color: isMuted ? "#1a110d" : "#9196a6",
                        border: isMuted ? "1px solid #ff9b73" : "1px solid #2d303c",
                      }}
                    >
                      {isMuted ? <VolumeX style={{ width: 11, height: 11 }} /> : "M"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSoloed((s) => ({ ...s, [lane.id]: !s[lane.id] }))}
                      title={isSolo ? "Unsolo lane" : "Solo lane"}
                      className="sonora-btn-icon"
                      style={{
                        width: 22,
                        height: 24,
                        minHeight: 24,
                        padding: 0,
                        fontSize: 10,
                        fontWeight: 700,
                        borderRadius: 4,
                        background: isSolo ? "#ffd46e" : "#14161c",
                        color: isSolo ? "#1a1508" : "#9196a6",
                        border: isSolo ? "1px solid #ffd46e" : "1px solid #2d303c",
                      }}
                    >
                      S
                    </button>

                    <div className="flex w-12 items-center" title={"Volume: " + vol + "%"}>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={vol}
                        onChange={(e) =>
                          setLaneVolumes((prev) => ({
                            ...prev,
                            [lane.id]: Number(e.target.value),
                          }))
                        }
                        className="sonora-range"
                        style={{ width: "100%" }}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => clearLane(lane.id)}
                      title={"Clear " + lane.label + " steps"}
                      className="sonora-btn-icon"
                      style={{
                        width: 20,
                        height: 24,
                        minHeight: 24,
                        padding: 0,
                        borderRadius: 4,
                        background: "transparent",
                        color: "#727788",
                      }}
                    >
                      <X style={{ width: 12, height: 12 }} />
                    </button>
                  </div>

                  <div
                    className="grid flex-1 gap-1"
                    style={{ gridTemplateColumns: "repeat(" + stepCount + ", minmax(0, 1fr))" }}
                  >
                    {Array.from({ length: stepCount }, (_, i) => {
                      const val = grid[lane.id]?.[i] ?? 0;
                      const isPlayhead = currentStep === i;
                      const isBarStart = i % 4 === 0;
                      const isEvenBar = Math.floor(i / 4) % 2 === 0;

                      const classes = [
                        "sonora-step",
                        val > 0 ? "is-on" : "",
                        val === 2 ? "is-accent" : "",
                        isPlayhead ? "is-playhead" : "",
                      ]
                        .filter(Boolean)
                        .join(" ");

                      return (
                        <button
                          key={i}
                          type="button"
                          aria-label={lane.label + " step " + (i + 1)}
                          onClick={(e) => toggleCell(lane.id, i, e.shiftKey)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            toggleCell(lane.id, i, true);
                          }}
                          className={classes}
                          style={{
                            position: "relative",
                            height: 32,
                            minHeight: 32,
                            padding: 0,
                            borderRadius: 5,
                            marginLeft: i > 0 && isBarStart ? 3 : 0,
                            background:
                              val === 2
                                ? lane.accentColor
                                : val === 1
                                ? lane.accentColor + "b8"
                                : isEvenBar
                                ? "#232632"
                                : "#161820",
                            border: isPlayhead
                              ? "1px solid #f3f2ff"
                              : val === 2
                              ? "1px solid #ffd46e"
                              : val === 1
                              ? "1px solid " + lane.accentColor
                              : "1px solid #2c2f3b",
                            boxShadow: isPlayhead
                              ? "0 0 10px rgba(243, 242, 255, 0.45)" +
                                (val > 0 ? ", 0 0 12px " + lane.accentColor + "88" : "")
                              : val === 2
                              ? "0 0 10px " + lane.accentColor + "66"
                              : "none",
                          }}
                        >
                          {val === 2 && (
                            <span
                              style={{
                                position: "absolute",
                                left: 4,
                                right: 4,
                                bottom: 3,
                                height: 2.5,
                                borderRadius: 99,
                                background: "#ffd46e",
                                boxShadow: "0 0 4px rgba(255, 212, 110, 0.8)",
                              }}
                            />
                          )}
                          {val === 1 && (
                            <span
                              style={{
                                position: "absolute",
                                left: 6,
                                right: 6,
                                bottom: 4,
                                height: 2,
                                borderRadius: 99,
                                background: "rgba(18, 20, 26, 0.45)",
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]"
            style={{ color: "#9196a6" }}
          >
            <div className="flex items-center gap-4">
              <span>Click cell to toggle · Shift+Click or Right-Click for Accent</span>
              <span className="inline-flex items-center gap-1.5">
                <Volume2 style={{ width: 12, height: 12, color: "#58e8a3" }} />
                Polyphonic 8-lane sample + synth playback
              </span>
            </div>
            <span className="font-mono font-semibold" style={{ color: "var(--accent, #a18aff)" }}>
              {activeStepsCount} active {activeStepsCount === 1 ? "step" : "steps"} · {stepCount}-step loop
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StepsView;
