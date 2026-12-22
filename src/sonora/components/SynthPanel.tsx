import React, { useId } from "react";
import { Activity, ChevronLeft, ChevronRight, RotateCcw, Shuffle } from "lucide-react";
import type {
  AdsrParams,
  FilterSlope,
  FilterType,
  LfoDest,
  LfoParams,
  LfoShape,
  OscParams,
  OscWave,
  SynthPatch,
} from "../types";
import { Knob } from "./Knob";

export interface SynthPanelProps {
  patch: SynthPatch;
  onChange: (patch: SynthPatch) => void;
  activeVoices: number;
  presets?: SynthPatch[];
  onSelectPreset?: (patch: SynthPatch) => void;
  onRandomize?: () => void;
}

const OSC_WAVES: { value: OscWave; label: string }[] = [
  { value: "sine", label: "Sine" },
  { value: "triangle", label: "Triangle" },
  { value: "sawtooth", label: "Sawtooth" },
  { value: "square", label: "Square" },
  { value: "pulse", label: "Pulse" },
];

const FILTER_TYPES: { value: FilterType; label: string }[] = [
  { value: "lowpass", label: "Lowpass" },
  { value: "highpass", label: "Highpass" },
  { value: "bandpass", label: "Bandpass" },
  { value: "notch", label: "Notch" },
];

const LFO_SHAPES: { value: LfoShape; label: string }[] = [
  { value: "sine", label: "Sine" },
  { value: "triangle", label: "Triangle" },
  { value: "sawtooth", label: "Saw" },
  { value: "square", label: "Square" },
  { value: "sample-hold", label: "S&H" },
];

const LFO_DESTS: { value: LfoDest; label: string }[] = [
  { value: "none", label: "None" },
  { value: "pitch", label: "Pitch" },
  { value: "cutoff", label: "Cutoff" },
  { value: "amp", label: "Amp" },
  { value: "pwm", label: "PWM" },
  { value: "pan", label: "Pan" },
];

const fmtPct = (v: number) => `${Math.round(v * 100)}%`;
const fmtSignedInt = (v: number) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`);
const fmtCents = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)} ct`;
const fmtDeg = (v: number) => `${Math.round(v)}°`;
const fmtHz = (v: number) =>
  v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)} kHz` : `${Math.round(v)} Hz`;
const fmtTime = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
const fmtOctAmt = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)} oct`;
const fmtRate = (v: number) => (v < 1 ? `${v.toFixed(2)} Hz` : `${v.toFixed(1)} Hz`);

const selectStyle: React.CSSProperties = {
  width: "100%",
  height: 26,
  borderRadius: 5,
  backgroundColor: "#121419",
  border: "1px solid #30323b",
  padding: "0 8px",
  fontSize: 11,
  fontWeight: 500,
  color: "#dce0ea",
  outline: "none",
};

const WaveGlyph: React.FC<{ wave: OscWave | LfoShape; color?: string }> = ({
  wave,
  color = "var(--accent, #a18aff)",
}) => {
  let d = "M 1 9 Q 5 1 9 9 T 17 9 T 25 9";
  if (wave === "triangle") d = "M 1 13 L 7 3 L 13 13 L 19 3 L 25 13";
  else if (wave === "sawtooth") d = "M 1 13 L 9 3 L 9 13 L 17 3 L 17 13 L 25 3";
  else if (wave === "square") d = "M 1 13 L 1 3 L 7 3 L 7 13 L 13 13 L 13 3 L 19 3 L 19 13 L 25 13";
  else if (wave === "pulse") d = "M 1 13 L 1 3 L 5 3 L 5 13 L 13 13 L 13 3 L 17 3 L 17 13 L 25 13";
  else if (wave === "sample-hold")
    d = "M 1 11 H 5 V 4 H 10 V 13 H 15 V 6 H 20 V 10 H 25";

  return (
    <svg
      width={26}
      height={16}
      viewBox="0 0 26 16"
      aria-hidden="true"
      className="shrink-0"
      style={{
        backgroundColor: "#121419",
        border: "1px solid #262832",
        borderRadius: 4,
        padding: 1,
      }}
    >
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const Card: React.FC<{
  title: string;
  accent?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, accent = "var(--accent, #a18aff)", right, children, className = "" }) => (
  <section
    className={`rounded-lg p-2.5 flex flex-col gap-2.5 min-w-0 ${className}`}
    style={{
      backgroundColor: "#1c1e25",
      border: "1px solid #30323b",
      boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.03), 0 2px 6px rgba(0, 0, 0, 0.22)",
    }}
  >
    <div
      className="flex items-center justify-between gap-2 pb-1.5"
      style={{ borderBottom: "1px solid #262832" }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span
          className="h-1.5 w-1.5 rounded-full shrink-0"
          style={{ backgroundColor: accent }}
        />
        <h3
          className="text-[10px] font-semibold uppercase tracking-[0.13em] whitespace-nowrap truncate"
          style={{ color: "#dce0ea" }}
        >
          {title}
        </h3>
      </div>
      {right}
    </div>
    {children}
  </section>
);

const AdsrMiniGraph: React.FC<{
  env: AdsrParams;
  color: string;
  active?: boolean;
}> = ({ env, color, active = false }) => {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, "");
  const fillId = `adsr-fill-${uid}`;

  // Log-like normalized time mapping so ms-range values remain visually expressive
  const normTime = (sec: number, maxSec: number) =>
    Math.min(1, Math.max(0, Math.log1p(sec * 8) / Math.log1p(maxSec * 8)));

  const x0 = 4;
  const yBase = 36;
  const yTop = 5;

  const aSpan = 6 + normTime(env.attack, 5) * 34;
  const dSpan = 6 + normTime(env.decay, 5) * 34;
  const rSpan = 8 + normTime(env.release, 8) * 34;

  const aX = x0 + aSpan;
  const dX = Math.min(118, aX + dSpan);
  const sY = yBase - Math.max(0, Math.min(1, env.sustain)) * (yBase - yTop);
  const rStart = Math.max(dX + 12, 156 - rSpan);
  const xEnd = 156;

  // Smooth exponential-feeling curve for decay & release segments
  const dCtrlX = aX + (dX - aX) * 0.32;
  const rCtrlX = rStart + (xEnd - rStart) * 0.32;

  const strokePath = `M ${x0} ${yBase} L ${aX.toFixed(1)} ${yTop} Q ${dCtrlX.toFixed(1)} ${sY.toFixed(1)} ${dX.toFixed(1)} ${sY.toFixed(1)} L ${rStart.toFixed(1)} ${sY.toFixed(1)} Q ${rCtrlX.toFixed(1)} ${yBase} ${xEnd} ${yBase}`;
  const areaPath = `${strokePath} L ${x0} ${yBase} Z`;

  return (
    <div
      className="relative w-full overflow-hidden rounded"
      style={{
        height: 42,
        backgroundColor: "#121419",
        border: active ? `1px solid color-mix(in srgb, ${color} 45%, #262832)` : "1px solid #262832",
        transition: "border-color 140ms ease",
      }}
    >
      <svg viewBox="0 0 160 40" preserveAspectRatio="none" className="w-full h-full block">
        <defs>
          <linearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={color} stopOpacity={active ? "0.34" : "0.22"} />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Subtle reference grid */}
        <line x1="0" y1="12" x2="160" y2="12" stroke="#1f222c" strokeWidth="0.6" strokeDasharray="2 3" />
        <line x1="0" y1="24" x2="160" y2="24" stroke="#1f222c" strokeWidth="0.6" strokeDasharray="2 3" />
        <line x1={aX} y1="3" x2={aX} y2="37" stroke="#232633" strokeWidth="0.6" />
        <line x1={dX} y1="3" x2={dX} y2="37" stroke="#232633" strokeWidth="0.6" />
        <line x1={rStart} y1="3" x2={rStart} y2="37" stroke="#232633" strokeWidth="0.6" />

        {/* Shaded envelope fill */}
        <path d={areaPath} fill={`url(#${fillId})`} />

        {/* Crisp ADSR curve */}
        <path
          d={strokePath}
          fill="none"
          stroke={color}
          strokeWidth={active ? 2 : 1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={active ? { filter: `drop-shadow(0 0 3px ${color})` } : undefined}
        />

        {/* Control breakpoints */}
        <circle cx={aX} cy={yTop} r={2.2} fill="#f3f2ff" stroke={color} strokeWidth={1.1} />
        <circle cx={dX} cy={sY} r={2.2} fill="#f3f2ff" stroke={color} strokeWidth={1.1} />
        <circle cx={rStart} cy={sY} r={2.0} fill={color} />
      </svg>

      {/* Stage labels */}
      <div
        className="pointer-events-none absolute bottom-0.5 right-1.5 flex items-center gap-1.5 text-[8.5px] font-mono uppercase tracking-wider"
        style={{ color: "#686e82", fontFamily: 'ui-monospace, "Liberation Mono", monospace' }}
      >
        <span>A {fmtTime(env.attack)}</span>
        <span>·</span>
        <span>R {fmtTime(env.release)}</span>
      </div>
    </div>
  );
};

function createInitPatch(current: SynthPatch): SynthPatch {
  return {
    ...current,
    name: "Init Saw",
    osc1: { wave: "sawtooth", octave: 0, semi: 0, detune: 0, level: 0.75, phase: 0 },
    osc2: { wave: "sawtooth", octave: 0, semi: 0, detune: 8, level: 0.35, phase: 0, pwm: 0.5 },
    subLevel: 0.15,
    noiseLevel: 0,
    filter: { type: "lowpass", slope: 24, cutoff: 4200, reso: 0.18, drive: 0.05, envAmt: 1.4 },
    ampEnv: { attack: 0.008, decay: 0.28, sustain: 0.72, release: 0.35 },
    filterEnv: { attack: 0.01, decay: 0.35, sustain: 0.25, release: 0.35 },
    lfo1: { rate: 2.5, shape: "sine", sync: false, dest1: "none", amount1: 0, dest2: "none", amount2: 0 },
    lfo2: { rate: 0.5, shape: "triangle", sync: false, dest1: "none", amount1: 0, dest2: "none", amount2: 0 },
  };
}

export const SynthPanel: React.FC<SynthPanelProps> = ({
  patch,
  onChange,
  activeVoices,
  presets,
  onSelectPreset,
  onRandomize,
}) => {
  const updateOsc = (key: "osc1" | "osc2", partial: Partial<OscParams>) => {
    onChange({ ...patch, [key]: { ...patch[key], ...partial } });
  };

  const updateFilter = (partial: Partial<SynthPatch["filter"]>) => {
    onChange({ ...patch, filter: { ...patch.filter, ...partial } });
  };

  const updateEnv = (key: "ampEnv" | "filterEnv", partial: Partial<AdsrParams>) => {
    onChange({ ...patch, [key]: { ...patch[key], ...partial } });
  };

  const updateLfo = (key: "lfo1" | "lfo2", partial: Partial<LfoParams>) => {
    onChange({ ...patch, [key]: { ...patch[key], ...partial } });
  };

  const presetIndex =
    presets && presets.length > 0 ? presets.findIndex((p) => p.id === patch.id) : -1;

  const cyclePreset = (delta: number) => {
    if (!presets || presets.length === 0 || !onSelectPreset) return;
    const base = presetIndex >= 0 ? presetIndex : 0;
    const nextIdx = (base + delta + presets.length) % presets.length;
    onSelectPreset(presets[nextIdx]);
  };

  const voiceCount = Math.max(1, patch.voices || 8);
  const voiceDots = Array.from({ length: Math.min(8, voiceCount) }, (_, i) => i < activeVoices);

  return (
    <div
      className="flex flex-col gap-3 p-3.5 h-full overflow-y-auto min-w-0"
      style={{ backgroundColor: "#12141a", color: "#dce0ea" }}
    >
      {/* Instrument Header Bar */}
      <div
        role="region"
        aria-label="Poly Synth Header"
        className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg px-3.5 py-2"
        style={{
          backgroundColor: "#1c1e25",
          border: "1px solid #30323b",
          boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.03)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
            style={{
              backgroundColor: "color-mix(in srgb, var(--accent, #a18aff) 16%, #14161c)",
              border: "1px solid color-mix(in srgb, var(--accent, #a18aff) 42%, transparent)",
              color: "var(--accent, #a18aff)",
            }}
          >
            <Activity style={{ width: 15, height: 15 }} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                className="text-[13px] font-semibold tracking-tight leading-tight"
                style={{ color: "#f3f2ff" }}
              >
                Poly Synth
              </h2>
              <span
                className="rounded px-1.5 py-0.5 text-[9px] font-mono font-semibold uppercase tracking-wider"
                style={{
                  backgroundColor: "color-mix(in srgb, var(--accent, #a18aff) 14%, #14161c)",
                  border: "1px solid color-mix(in srgb, var(--accent, #a18aff) 30%, transparent)",
                  color: "var(--accent, #a18aff)",
                  fontFamily: 'ui-monospace, "Liberation Mono", monospace',
                }}
              >
                {patch.category}
              </span>
            </div>
            <p className="text-[11px] leading-tight truncate mt-0.5" style={{ color: "#9196a6" }}>
              {patch.name} · Synth 1
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Optional Preset Quick-Cycle */}
          {presets && presets.length > 0 && onSelectPreset && (
            <div
              className="inline-flex items-center gap-0.5 rounded-md px-1 py-0.5"
              style={{ backgroundColor: "#121419", border: "1px solid #30323b" }}
            >
              <button
                type="button"
                aria-label="Previous preset"
                onClick={() => cyclePreset(-1)}
                className="sonora-btn-icon"
                style={{
                  minHeight: 0,
                  height: 20,
                  width: 20,
                  padding: 0,
                  borderRadius: 4,
                  color: "#afb4c3",
                  backgroundColor: "transparent",
                }}
              >
                <ChevronLeft style={{ width: 13, height: 13 }} />
              </button>
              <span
                className="px-1.5 text-[10px] font-mono truncate max-w-[110px]"
                style={{ color: "#dce0ea", fontFamily: 'ui-monospace, "Liberation Mono", monospace' }}
              >
                {patch.name}
              </span>
              <button
                type="button"
                aria-label="Next preset"
                onClick={() => cyclePreset(1)}
                className="sonora-btn-icon"
                style={{
                  minHeight: 0,
                  height: 20,
                  width: 20,
                  padding: 0,
                  borderRadius: 4,
                  color: "#afb4c3",
                  backgroundColor: "transparent",
                }}
              >
                <ChevronRight style={{ width: 13, height: 13 }} />
              </button>
            </div>
          )}

          {/* Voice Activity LEDs + Polyphony Badge */}
          <div
            className="inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-[10px] font-mono font-medium uppercase tracking-wider"
            style={{
              backgroundColor:
                activeVoices > 0
                  ? "color-mix(in srgb, var(--accent, #a18aff) 14%, #14161c)"
                  : "#14161c",
              border:
                activeVoices > 0
                  ? "1px solid color-mix(in srgb, var(--accent, #a18aff) 48%, transparent)"
                  : "1px solid #30323b",
              color: activeVoices > 0 ? "#f3f2ff" : "#afb4c3",
              fontFamily: 'ui-monospace, "Liberation Mono", monospace',
            }}
          >
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {voiceDots.map((lit, i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 rounded-full transition-all"
                  style={{
                    backgroundColor: lit ? "#58e8a3" : "#2b2e3a",
                    boxShadow: lit ? "0 0 6px #58e8a3" : "none",
                  }}
                />
              ))}
            </div>
            <span>
              POLYPHONIC · {patch.voices} VOICES{activeVoices > 0 ? ` (${activeVoices})` : ""}
            </span>
          </div>

          <span
            className="rounded-md px-2 py-1 text-[10px] font-mono uppercase tracking-wider"
            style={{
              backgroundColor: "#14161c",
              border: "1px solid #262832",
              color: "#9196a6",
              fontFamily: 'ui-monospace, "Liberation Mono", monospace',
            }}
          >
            2 OSC · 2 LFO · 2 ENV
          </span>

          {onRandomize && (
            <button
              type="button"
              onClick={onRandomize}
              title="Randomize synth patch"
              className="sonora-btn"
              style={{
                minHeight: 0,
                height: 24,
                padding: "0 8px",
                gap: 4,
                borderRadius: 5,
                backgroundColor: "#14161c",
                border: "1px solid #30323b",
                color: "#ffd46e",
                fontSize: 10,
                fontWeight: 600,
              }}
            >
              <Shuffle style={{ width: 11, height: 11 }} />
              <span>Rand</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onChange(createInitPatch(patch))}
            title="Reset to clean Init Saw patch"
            className="sonora-btn"
            style={{
              minHeight: 0,
              height: 24,
              padding: "0 8px",
              gap: 4,
              borderRadius: 5,
              backgroundColor: "#14161c",
              border: "1px solid #30323b",
              color: "#afb4c3",
              fontSize: 10,
              fontWeight: 600,
            }}
          >
            <RotateCcw style={{ width: 11, height: 11 }} />
            <span>Init</span>
          </button>
        </div>
      </div>

      {/* Row 1: OSC 1 (3), OSC 2 (4), SUB & NOISE (2), FILTER (3) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3">
        {/* OSCILLATOR 1 */}
        <Card title="OSCILLATOR 1" accent="var(--accent, #a18aff)" className="xl:col-span-3">
          <div className="flex items-center gap-1.5">
            <WaveGlyph wave={patch.osc1.wave} color="var(--accent, #a18aff)" />
            <select
              aria-label="Oscillator 1 waveform"
              value={patch.osc1.wave}
              onChange={(e) => updateOsc("osc1", { wave: e.target.value as OscWave })}
              className="sonora-select"
              style={selectStyle}
            >
              {OSC_WAVES.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-5 gap-1 pt-1">
            <Knob
              label="Oct"
              value={patch.osc1.octave}
              min={-2}
              max={2}
              step={1}
              defaultValue={0}
              bipolar
              size={36}
              format={fmtSignedInt}
              onChange={(v) => updateOsc("osc1", { octave: v })}
            />
            <Knob
              label="Semi"
              value={patch.osc1.semi}
              min={-12}
              max={12}
              step={1}
              defaultValue={0}
              bipolar
              size={36}
              format={fmtSignedInt}
              onChange={(v) => updateOsc("osc1", { semi: v })}
            />
            <Knob
              label="Detune"
              value={patch.osc1.detune}
              min={-100}
              max={100}
              step={1}
              defaultValue={0}
              bipolar
              size={36}
              format={fmtCents}
              onChange={(v) => updateOsc("osc1", { detune: v })}
            />
            <Knob
              label="Level"
              value={patch.osc1.level}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.7}
              size={36}
              format={fmtPct}
              onChange={(v) => updateOsc("osc1", { level: v })}
            />
            <Knob
              label="Phase"
              value={patch.osc1.phase}
              min={0}
              max={360}
              step={1}
              defaultValue={0}
              size={36}
              format={fmtDeg}
              onChange={(v) => updateOsc("osc1", { phase: v })}
            />
          </div>
        </Card>

        {/* OSCILLATOR 2 */}
        <Card title="OSCILLATOR 2" accent="var(--accent, #a18aff)" className="xl:col-span-4">
          <div className="flex items-center gap-1.5">
            <WaveGlyph wave={patch.osc2.wave} color="var(--accent, #a18aff)" />
            <select
              aria-label="Oscillator 2 waveform"
              value={patch.osc2.wave}
              onChange={(e) => updateOsc("osc2", { wave: e.target.value as OscWave })}
              className="sonora-select"
              style={selectStyle}
            >
              {OSC_WAVES.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-6 gap-1 pt-1">
            <Knob
              label="Oct"
              value={patch.osc2.octave}
              min={-2}
              max={2}
              step={1}
              defaultValue={0}
              bipolar
              size={36}
              format={fmtSignedInt}
              onChange={(v) => updateOsc("osc2", { octave: v })}
            />
            <Knob
              label="Semi"
              value={patch.osc2.semi}
              min={-12}
              max={12}
              step={1}
              defaultValue={0}
              bipolar
              size={36}
              format={fmtSignedInt}
              onChange={(v) => updateOsc("osc2", { semi: v })}
            />
            <Knob
              label="Detune"
              value={patch.osc2.detune}
              min={-100}
              max={100}
              step={1}
              defaultValue={0}
              bipolar
              size={36}
              format={fmtCents}
              onChange={(v) => updateOsc("osc2", { detune: v })}
            />
            <Knob
              label="Level"
              value={patch.osc2.level}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.5}
              size={36}
              format={fmtPct}
              onChange={(v) => updateOsc("osc2", { level: v })}
            />
            <Knob
              label="Phase"
              value={patch.osc2.phase}
              min={0}
              max={360}
              step={1}
              defaultValue={0}
              size={36}
              format={fmtDeg}
              onChange={(v) => updateOsc("osc2", { phase: v })}
            />
            <Knob
              label="PWM"
              value={patch.osc2.pwm ?? 0.5}
              min={0.05}
              max={0.95}
              step={0.01}
              defaultValue={0.5}
              size={36}
              accentColor="#ffd46e"
              format={fmtPct}
              onChange={(v) => updateOsc("osc2", { pwm: v })}
            />
          </div>
        </Card>

        {/* SUB & NOISE */}
        <Card title="SUB & NOISE" accent="#619eff" className="xl:col-span-2">
          <div className="grid grid-cols-2 gap-2 items-center flex-1 py-1">
            <Knob
              label="Sub"
              value={patch.subLevel}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0}
              size={40}
              accentColor="#619eff"
              format={fmtPct}
              onChange={(v) => onChange({ ...patch, subLevel: v })}
            />
            <Knob
              label="Noise"
              value={patch.noiseLevel}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0}
              size={40}
              accentColor="#ffd46e"
              format={fmtPct}
              onChange={(v) => onChange({ ...patch, noiseLevel: v })}
            />
          </div>
        </Card>

        {/* FILTER */}
        <Card
          title="FILTER"
          accent="#42d4dd"
          className="xl:col-span-3"
          right={
            <span
              className="text-[9.5px] font-mono tabular-nums"
              style={{
                color: "#42d4dd",
                fontFamily: 'ui-monospace, "Liberation Mono", monospace',
              }}
            >
              {fmtHz(patch.filter.cutoff)}
            </span>
          }
        >
          <div className="grid grid-cols-2 gap-1.5">
            <select
              aria-label="Filter type"
              value={patch.filter.type}
              onChange={(e) => updateFilter({ type: e.target.value as FilterType })}
              className="sonora-select"
              style={selectStyle}
            >
              {FILTER_TYPES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter slope"
              value={patch.filter.slope}
              onChange={(e) => updateFilter({ slope: Number(e.target.value) as FilterSlope })}
              className="sonora-select"
              style={selectStyle}
            >
              <option value={12}>12 dB/oct</option>
              <option value={24}>24 dB/oct</option>
            </select>
          </div>
          <div className="grid grid-cols-4 gap-1 pt-1">
            <Knob
              label="Cutoff"
              value={patch.filter.cutoff}
              min={20}
              max={20000}
              step={1}
              defaultValue={2400}
              logarithmic
              size={38}
              accentColor="#42d4dd"
              format={fmtHz}
              onChange={(v) => updateFilter({ cutoff: v })}
            />
            <Knob
              label="Reso"
              value={patch.filter.reso}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.2}
              size={38}
              accentColor="#42d4dd"
              format={fmtPct}
              onChange={(v) => updateFilter({ reso: v })}
            />
            <Knob
              label="Drive"
              value={patch.filter.drive}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0}
              size={38}
              accentColor="#ff9b73"
              format={fmtPct}
              onChange={(v) => updateFilter({ drive: v })}
            />
            <Knob
              label="Env Amt"
              value={patch.filter.envAmt}
              min={-4}
              max={4}
              step={0.1}
              defaultValue={0}
              bipolar
              size={38}
              accentColor="#ffd46e"
              format={fmtOctAmt}
              onChange={(v) => updateFilter({ envAmt: v })}
            />
          </div>
        </Card>
      </div>

      {/* Row 2: AMP ENV, FILTER ENV, LFO 1, LFO 2 */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* AMP ENVELOPE */}
        <Card
          title="AMP ENVELOPE"
          accent="var(--accent, #a18aff)"
          right={
            <span
              className="text-[9.5px] font-mono tabular-nums"
              style={{
                color: "#9196a6",
                fontFamily: 'ui-monospace, "Liberation Mono", monospace',
              }}
            >
              S {fmtPct(patch.ampEnv.sustain)}
            </span>
          }
        >
          <AdsrMiniGraph
            env={patch.ampEnv}
            color="var(--accent, #a18aff)"
            active={activeVoices > 0}
          />
          <div className="grid grid-cols-4 gap-1">
            <Knob
              label="Attack"
              value={patch.ampEnv.attack}
              min={0.001}
              max={5}
              step={0.001}
              defaultValue={0.01}
              logarithmic
              size={38}
              format={fmtTime}
              onChange={(v) => updateEnv("ampEnv", { attack: v })}
            />
            <Knob
              label="Decay"
              value={patch.ampEnv.decay}
              min={0.005}
              max={5}
              step={0.001}
              defaultValue={0.25}
              logarithmic
              size={38}
              format={fmtTime}
              onChange={(v) => updateEnv("ampEnv", { decay: v })}
            />
            <Knob
              label="Sustain"
              value={patch.ampEnv.sustain}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.7}
              size={38}
              format={fmtPct}
              onChange={(v) => updateEnv("ampEnv", { sustain: v })}
            />
            <Knob
              label="Release"
              value={patch.ampEnv.release}
              min={0.005}
              max={8}
              step={0.001}
              defaultValue={0.4}
              logarithmic
              size={38}
              format={fmtTime}
              onChange={(v) => updateEnv("ampEnv", { release: v })}
            />
          </div>
        </Card>

        {/* FILTER ENVELOPE */}
        <Card
          title="FILTER ENVELOPE"
          accent="#ffd46e"
          right={
            <span
              className="text-[9.5px] font-mono tabular-nums"
              style={{
                color: patch.filter.envAmt !== 0 ? "#ffd46e" : "#9196a6",
                fontFamily: 'ui-monospace, "Liberation Mono", monospace',
              }}
            >
              {fmtOctAmt(patch.filter.envAmt)}
            </span>
          }
        >
          <AdsrMiniGraph
            env={patch.filterEnv}
            color="#ffd46e"
            active={activeVoices > 0 && Math.abs(patch.filter.envAmt) > 0.01}
          />
          <div className="grid grid-cols-4 gap-1">
            <Knob
              label="Attack"
              value={patch.filterEnv.attack}
              min={0.001}
              max={5}
              step={0.001}
              defaultValue={0.01}
              logarithmic
              size={38}
              accentColor="#ffd46e"
              format={fmtTime}
              onChange={(v) => updateEnv("filterEnv", { attack: v })}
            />
            <Knob
              label="Decay"
              value={patch.filterEnv.decay}
              min={0.005}
              max={5}
              step={0.001}
              defaultValue={0.35}
              logarithmic
              size={38}
              accentColor="#ffd46e"
              format={fmtTime}
              onChange={(v) => updateEnv("filterEnv", { decay: v })}
            />
            <Knob
              label="Sustain"
              value={patch.filterEnv.sustain}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.3}
              size={38}
              accentColor="#ffd46e"
              format={fmtPct}
              onChange={(v) => updateEnv("filterEnv", { sustain: v })}
            />
            <Knob
              label="Release"
              value={patch.filterEnv.release}
              min={0.005}
              max={8}
              step={0.001}
              defaultValue={0.4}
              logarithmic
              size={38}
              accentColor="#ffd46e"
              format={fmtTime}
              onChange={(v) => updateEnv("filterEnv", { release: v })}
            />
          </div>
        </Card>

        {/* LFO 1 & LFO 2 */}
        {(["lfo1", "lfo2"] as const).map((lfoKey, idx) => {
          const lfo = patch[lfoKey];
          const lfoAccent = idx === 0 ? "var(--accent, #a18aff)" : "#ff9b73";
          return (
            <Card
              key={lfoKey}
              title={`LFO ${idx + 1}`}
              accent={lfoAccent}
              right={
                <button
                  type="button"
                  onClick={() => updateLfo(lfoKey, { sync: !lfo.sync })}
                  className="sonora-btn"
                  style={{
                    minHeight: 0,
                    height: 20,
                    padding: "0 7px",
                    borderRadius: 4,
                    fontSize: 9.5,
                    fontWeight: 600,
                    fontFamily: 'ui-monospace, "Liberation Mono", monospace',
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    backgroundColor: lfo.sync
                      ? `color-mix(in srgb, ${lfoAccent} 20%, #14161c)`
                      : "#121419",
                    border: lfo.sync
                      ? `1px solid color-mix(in srgb, ${lfoAccent} 55%, transparent)`
                      : "1px solid #30323b",
                    color: lfo.sync ? "#f3f2ff" : "#9196a6",
                  }}
                >
                  Sync {lfo.sync ? "ON" : "OFF"}
                </button>
              }
            >
              <div className="flex items-center gap-2.5">
                <Knob
                  label="Rate"
                  value={lfo.rate}
                  min={0.05}
                  max={20}
                  step={0.01}
                  defaultValue={2}
                  logarithmic
                  size={40}
                  accentColor={lfoAccent}
                  format={fmtRate}
                  onChange={(v) => updateLfo(lfoKey, { rate: v })}
                />
                <div className="flex-1 flex flex-col gap-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[9.5px] uppercase tracking-wider font-medium"
                      style={{ color: "#9196a6" }}
                    >
                      Shape
                    </span>
                    <WaveGlyph wave={lfo.shape} color={lfoAccent} />
                  </div>
                  <select
                    aria-label={`LFO ${idx + 1} shape`}
                    value={lfo.shape}
                    onChange={(e) => updateLfo(lfoKey, { shape: e.target.value as LfoShape })}
                    className="sonora-select"
                    style={selectStyle}
                  >
                    {LFO_SHAPES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div
                className="grid grid-cols-2 gap-2 pt-2"
                style={{ borderTop: "1px solid #262832" }}
              >
                <div className="flex flex-col items-center gap-1.5 min-w-0">
                  <select
                    aria-label={`LFO ${idx + 1} Destination 1`}
                    value={lfo.dest1}
                    onChange={(e) => updateLfo(lfoKey, { dest1: e.target.value as LfoDest })}
                    className="sonora-select"
                    style={selectStyle}
                  >
                    {LFO_DESTS.map((d) => (
                      <option key={d.value} value={d.value}>
                        D1: {d.label}
                      </option>
                    ))}
                  </select>
                  <Knob
                    label="Amt 1"
                    value={lfo.amount1}
                    min={0}
                    max={1}
                    step={0.01}
                    defaultValue={0}
                    size={36}
                    accentColor={lfo.dest1 !== "none" ? lfoAccent : "#6c7286"}
                    format={fmtPct}
                    onChange={(v) => updateLfo(lfoKey, { amount1: v })}
                  />
                </div>
                <div className="flex flex-col items-center gap-1.5 min-w-0">
                  <select
                    aria-label={`LFO ${idx + 1} Destination 2`}
                    value={lfo.dest2}
                    onChange={(e) => updateLfo(lfoKey, { dest2: e.target.value as LfoDest })}
                    className="sonora-select"
                    style={selectStyle}
                  >
                    {LFO_DESTS.map((d) => (
                      <option key={d.value} value={d.value}>
                        D2: {d.label}
                      </option>
                    ))}
                  </select>
                  <Knob
                    label="Amt 2"
                    value={lfo.amount2}
                    min={0}
                    max={1}
                    step={0.01}
                    defaultValue={0}
                    size={36}
                    accentColor={lfo.dest2 !== "none" ? lfoAccent : "#6c7286"}
                    format={fmtPct}
                    onChange={(v) => updateLfo(lfoKey, { amount2: v })}
                  />
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
};

export default SynthPanel;
