import React, { useState } from "react";
import { Power, RotateCcw, ArrowRight, Sliders } from "lucide-react";

export interface RackViewProps {
  onDeviceChange?: (deviceId: string, params: Record<string, number | boolean>) => void;
}

interface ParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  defaultValue: number;
}

interface DeviceDef {
  id: string;
  name: string;
  subtitle: string;
  accent: string;
  params: ParamDef[];
}

const DEVICES: DeviceDef[] = [
  {
    id: "sonora-synth",
    name: "Sonora Synth",
    subtitle: "DUAL OSC ENGINE",
    accent: "#a18aff",
    params: [
      { key: "oscMix", label: "Osc Mix", min: 0, max: 100, step: 1, unit: "%", defaultValue: 50 },
      { key: "cutoff", label: "Filter Cutoff", min: 80, max: 16000, step: 10, unit: "Hz", defaultValue: 4200 },
      { key: "reso", label: "Resonance", min: 0, max: 100, step: 1, unit: "%", defaultValue: 22 },
      { key: "drive", label: "Analog Drive", min: 0, max: 100, step: 1, unit: "%", defaultValue: 18 },
      { key: "release", label: "Amp Release", min: 20, max: 2000, step: 10, unit: "ms", defaultValue: 340 },
    ],
  },
  {
    id: "eq-3band",
    name: "3-Band EQ",
    subtitle: "ANALOG CONSOLE",
    accent: "#619eff",
    params: [
      { key: "low", label: "Low Shelf", min: -12, max: 12, step: 0.5, unit: "dB", defaultValue: 1.5 },
      { key: "mid", label: "Mid Bell", min: -12, max: 12, step: 0.5, unit: "dB", defaultValue: -0.5 },
      { key: "midFreq", label: "Mid Freq", min: 200, max: 4000, step: 20, unit: "Hz", defaultValue: 1100 },
      { key: "high", label: "High Shelf", min: -12, max: 12, step: 0.5, unit: "dB", defaultValue: 2.0 },
      { key: "output", label: "Output", min: -12, max: 12, step: 0.5, unit: "dB", defaultValue: 0 },
    ],
  },
  {
    id: "stereo-chorus",
    name: "Stereo Chorus",
    subtitle: "BBD DIMENSION",
    accent: "#42d4dd",
    params: [
      { key: "rate", label: "LFO Rate", min: 0.1, max: 8, step: 0.1, unit: "Hz", defaultValue: 1.2 },
      { key: "depth", label: "Depth", min: 0, max: 100, step: 1, unit: "%", defaultValue: 45 },
      { key: "delay", label: "Delay Offset", min: 2, max: 30, step: 1, unit: "ms", defaultValue: 12 },
      { key: "width", label: "Stereo Width", min: 0, max: 100, step: 1, unit: "%", defaultValue: 82 },
      { key: "mix", label: "Dry / Wet", min: 0, max: 100, step: 1, unit: "%", defaultValue: 35 },
    ],
  },
  {
    id: "ping-pong-delay",
    name: "Ping-Pong Delay",
    subtitle: "STEREO ECHO",
    accent: "#58e8a3",
    params: [
      { key: "time", label: "Delay Time", min: 40, max: 1000, step: 5, unit: "ms", defaultValue: 360 },
      { key: "feedback", label: "Feedback", min: 0, max: 90, step: 1, unit: "%", defaultValue: 42 },
      { key: "highCut", label: "High Cut", min: 800, max: 14000, step: 100, unit: "Hz", defaultValue: 5400 },
      { key: "spread", label: "L/R Spread", min: 0, max: 100, step: 1, unit: "%", defaultValue: 78 },
      { key: "mix", label: "Dry / Wet", min: 0, max: 100, step: 1, unit: "%", defaultValue: 28 },
    ],
  },
  {
    id: "lush-reverb",
    name: "Lush Reverb",
    subtitle: "HALL / SHIMMER",
    accent: "#ff9b73",
    params: [
      { key: "size", label: "Room Size", min: 10, max: 100, step: 1, unit: "%", defaultValue: 74 },
      { key: "decay", label: "Decay Time", min: 0.4, max: 10, step: 0.1, unit: "s", defaultValue: 3.2 },
      { key: "preDelay", label: "Pre-Delay", min: 0, max: 120, step: 1, unit: "ms", defaultValue: 24 },
      { key: "damp", label: "HF Damping", min: 0, max: 100, step: 1, unit: "%", defaultValue: 40 },
      { key: "mix", label: "Dry / Wet", min: 0, max: 100, step: 1, unit: "%", defaultValue: 32 },
    ],
  },
  {
    id: "master-limiter",
    name: "Master Limiter",
    subtitle: "TRUE PEAK",
    accent: "#ffd46e",
    params: [
      { key: "threshold", label: "Threshold", min: -24, max: 0, step: 0.5, unit: "dB", defaultValue: -3.0 },
      { key: "ceiling", label: "Ceiling", min: -6, max: 0, step: 0.1, unit: "dB", defaultValue: -0.3 },
      { key: "release", label: "Release", min: 10, max: 500, step: 5, unit: "ms", defaultValue: 90 },
      { key: "lookahead", label: "Lookahead", min: 0, max: 10, step: 0.5, unit: "ms", defaultValue: 2.5 },
      { key: "gain", label: "Input Trim", min: -6, max: 12, step: 0.5, unit: "dB", defaultValue: 1.5 },
    ],
  },
];

type RackState = Record<string, { enabled: boolean; values: Record<string, number> }>;

function makeInitialRack(): RackState {
  const state: RackState = {};
  for (const dev of DEVICES) {
    const values: Record<string, number> = {};
    for (const p of dev.params) values[p.key] = p.defaultValue;
    state[dev.id] = { enabled: true, values };
  }
  return state;
}

export const RackView: React.FC<RackViewProps> = ({ onDeviceChange }) => {
  const [rack, setRack] = useState<RackState>(() => makeInitialRack());

  const updateParam = (deviceId: string, key: string, val: number) => {
    setRack((prev) => {
      const current = prev[deviceId];
      const nextValues = { ...current.values, [key]: val };
      onDeviceChange?.(deviceId, { ...nextValues, enabled: current.enabled });
      return { ...prev, [deviceId]: { ...current, values: nextValues } };
    });
  };

  const toggleBypass = (deviceId: string) => {
    setRack((prev) => {
      const current = prev[deviceId];
      const nextEnabled = !current.enabled;
      onDeviceChange?.(deviceId, { ...current.values, enabled: nextEnabled });
      return { ...prev, [deviceId]: { ...current, enabled: nextEnabled } };
    });
  };

  const resetDevice = (dev: DeviceDef) => {
    const values: Record<string, number> = {};
    for (const p of dev.params) values[p.key] = p.defaultValue;
    setRack((prev) => ({ ...prev, [dev.id]: { enabled: true, values } }));
    onDeviceChange?.(dev.id, { ...values, enabled: true });
  };

  const resetChain = () => {
    const fresh = makeInitialRack();
    setRack(fresh);
    for (const dev of DEVICES) {
      onDeviceChange?.(dev.id, { ...fresh[dev.id].values, enabled: true });
    }
  };

  const activeCount = DEVICES.filter((d) => rack[d.id]?.enabled).length;

  return (
    <div
      className="flex h-full w-full flex-col select-none overflow-hidden"
      style={{ background: "#12141a", color: "#dce0ea" }}
    >
      {/* Rack Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
        style={{ background: "#1c1e25", borderBottom: "1px solid #30323b" }}
      >
        <div className="flex items-center gap-2.5">
          <Sliders style={{ width: 15, height: 15, color: "var(--accent, #a18aff)" }} />
          <span className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: "#f3f2ff" }}>
            Sonora FX Signal Chain
          </span>
          <span
            className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold"
            style={{
              background: "color-mix(in srgb, var(--accent, #a18aff) 16%, #12141a)",
              color: "var(--accent, #a18aff)",
              border: "1px solid color-mix(in srgb, var(--accent, #a18aff) 36%, transparent)",
            }}
          >
            {activeCount} / {DEVICES.length} ACTIVE
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden md:inline text-[11px]" style={{ color: "#9196a6" }}>
            Double-click any parameter value to reset to default
          </span>
          <button
            type="button"
            onClick={resetChain}
            className="sonora-btn"
            style={{
              height: 26,
              minHeight: 26,
              padding: "0 10px",
              fontSize: 11,
              fontWeight: 550,
              background: "#20222b",
              color: "#dce0ea",
              border: "1px solid #30323b",
            }}
          >
            <RotateCcw style={{ width: 12, height: 12 }} />
            <span>Reset Chain</span>
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Rack */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-5">
        <div className="flex h-full min-h-[380px] items-stretch gap-3">
          {DEVICES.map((dev, idx) => {
            const devState = rack[dev.id];
            const enabled = devState?.enabled ?? true;
            const nextEnabled = idx < DEVICES.length - 1 ? (rack[DEVICES[idx + 1].id]?.enabled ?? true) : false;
            const linkActive = enabled && nextEnabled;
            return (
              <React.Fragment key={dev.id}>
                <div
                  className="flex w-64 shrink-0 flex-col overflow-hidden rounded-xl transition-all"
                  style={{
                    background: enabled ? "#1c1e25" : "#161820",
                    border: enabled ? "1px solid #30323b" : "1px solid #242732",
                    boxShadow: enabled ? "0 10px 28px rgba(0, 0, 0, 0.42)" : "none",
                    opacity: enabled ? 1 : 0.62,
                  }}
                >
                  {/* Colored Hardware Accent Strip */}
                  <div
                    style={{
                      height: 3,
                      width: "100%",
                      background: enabled ? dev.accent : "#383b45",
                      boxShadow: enabled ? "0 0 10px " + dev.accent + "88" : "none",
                    }}
                  />

                  {/* Device Top Plate */}
                  <div
                    className="flex items-center justify-between px-3.5 py-3"
                    style={{ borderBottom: "1px solid #282b36" }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleBypass(dev.id)}
                        title={enabled ? "Bypass device" : "Enable device"}
                        className="sonora-btn-icon"
                        style={{
                          width: 26,
                          height: 26,
                          minHeight: 26,
                          padding: 0,
                          borderRadius: 999,
                          background: enabled ? dev.accent + "24" : "#12141a",
                          color: enabled ? dev.accent : "#626778",
                          border: enabled ? "1px solid " + dev.accent : "1px solid #30323b",
                          boxShadow: enabled ? "0 0 10px " + dev.accent + "55" : "none",
                        }}
                      >
                        <Power style={{ width: 13, height: 13 }} />
                      </button>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold tracking-wide" style={{ color: "#f3f2ff" }}>
                          {dev.name}
                        </div>
                        <div className="font-mono text-[9px] uppercase tracking-widest" style={{ color: "#9196a6" }}>
                          {dev.subtitle}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => resetDevice(dev)}
                      title="Reset device"
                      className="sonora-btn-icon"
                      style={{
                        width: 24,
                        height: 24,
                        minHeight: 24,
                        padding: 0,
                        borderRadius: 5,
                        background: "#14161c",
                        color: "#9196a6",
                        border: "1px solid #2b2e39",
                      }}
                    >
                      <RotateCcw style={{ width: 12, height: 12 }} />
                    </button>
                  </div>

                  {/* Device Parameters */}
                  <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5" style={{ background: "#171920" }}>
                    {dev.params.map((p) => {
                      const val = devState?.values[p.key] ?? p.defaultValue;
                      const pct = ((val - p.min) / (p.max - p.min)) * 100;
                      return (
                        <div key={p.key} className="space-y-1.5">
                          <div
                            className="flex items-center justify-between text-[11px] cursor-pointer"
                            onDoubleClick={() => updateParam(dev.id, p.key, p.defaultValue)}
                            title="Double-click to reset"
                          >
                            <span className="font-medium" style={{ color: "#dce0ea" }}>
                              {p.label}
                            </span>
                            <span
                              className="font-mono text-[11px] font-semibold"
                              style={{ color: enabled ? dev.accent : "#727788" }}
                            >
                              {Number.isInteger(p.step) ? val : val.toFixed(1)} {p.unit}
                            </span>
                          </div>
                          <div className="relative flex items-center">
                            <input
                              type="range"
                              min={p.min}
                              max={p.max}
                              step={p.step}
                              value={val}
                              disabled={!enabled}
                              onChange={(e) => updateParam(dev.id, p.key, Number(e.target.value))}
                              className="sonora-range disabled:opacity-40"
                              style={{ width: "100%", accentColor: dev.accent }}
                            />
                          </div>
                          <div
                            className="h-1 w-full overflow-hidden rounded-full"
                            style={{ background: "#12141a" }}
                          >
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: Math.max(0, Math.min(100, pct)) + "%",
                                backgroundColor: enabled ? dev.accent : "#484d5d",
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Footer Status */}
                  <div
                    className="flex items-center justify-between px-3.5 py-2 font-mono text-[9px] uppercase tracking-wider"
                    style={{ background: "#1c1e25", borderTop: "1px solid #282b36", color: "#9196a6" }}
                  >
                    <span>SLOT 0{idx + 1}</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: enabled ? "#58e8a3" : "#686d7d" }}>
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          background: enabled ? "#58e8a3" : "#4b505e",
                          boxShadow: enabled ? "0 0 6px #58e8a3" : "none",
                        }}
                      />
                      {enabled ? "ONLINE" : "BYPASSED"}
                    </span>
                  </div>
                </div>

                {idx < DEVICES.length - 1 && (
                  <div className="flex shrink-0 items-center justify-center">
                    <div
                      className="flex h-7 w-7 items-center justify-center rounded-full transition"
                      style={{
                        background: "#1c1e25",
                        border: linkActive ? "1px solid color-mix(in srgb, var(--accent, #a18aff) 50%, #30323b)" : "1px solid #282b36",
                        color: linkActive ? "var(--accent, #a18aff)" : "#565b6b",
                      }}
                    >
                      <ArrowRight style={{ width: 13, height: 13 }} />
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default RackView;
