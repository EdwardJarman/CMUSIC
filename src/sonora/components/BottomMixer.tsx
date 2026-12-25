import React, { useRef, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Knob } from "./Knob";

export interface BottomMixerProps {
  synthVol: number;
  synthPan: number;
  masterVol: number;
  onSynthVol: (v: number) => void;
  onSynthPan: (v: number) => void;
  onMasterVol: (v: number) => void;
  meters: {
    synthPeak: number;
    masterPeak: number;
    limiting: boolean;
    running: boolean;
  };
  defaultCollapsed?: boolean;
  compact?: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function formatDb(v: number): string {
  if (v <= 0.001) return "-∞ dB";
  const db = 20 * Math.log10(v);
  return `${db >= 0 ? "+" : ""}${db.toFixed(1)} dB`;
}

function formatPan(v: number): string {
  if (Math.abs(v) < 0.02) return "C";
  const pct = Math.round(Math.abs(v) * 100);
  return v < 0 ? `L${pct}` : `R${pct}`;
}

const VerticalFader: React.FC<{
  label: string;
  value: number;
  defaultValue?: number;
  muted?: boolean;
  accentColor?: string;
  large?: boolean;
  onChange: (v: number) => void;
}> = ({
  label,
  value,
  defaultValue = 0.8,
  muted = false,
  accentColor = "var(--accent, #a18aff)",
  large = false,
  onChange,
}) => {
  const L = large
    ? { h: 90, w: 28, tw: 24, th: 16, mb: 7 }
    : { h: 76, w: 20, tw: 18, th: 11, mb: 6 };
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{ startY: number; startVal: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = { startY: e.clientY, startVal: value };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !trackRef.current) return;
    const height = trackRef.current.clientHeight || 76;
    const dy = draggingRef.current.startY - e.clientY;
    const scale = e.shiftKey ? 0.25 : 1;
    const next = clamp(draggingRef.current.startVal + (dy / height) * scale, 0, 1);
    onChange(Number(next.toFixed(3)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current) {
      draggingRef.current = null;
      setDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.01 : 0.05;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") {
      e.preventDefault();
      onChange(Number(clamp(value + step, 0, 1).toFixed(3)));
    } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
      e.preventDefault();
      onChange(Number(clamp(value - step, 0, 1).toFixed(3)));
    } else if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      onChange(defaultValue);
    }
  };

  const pct = clamp(value, 0, 1) * 100;
  const fillColor = muted ? "#4c5162" : accentColor;

  return (
    <div className="flex flex-col items-center gap-1 select-none" style={{ touchAction: "none" }}>
      <div className="flex items-center gap-1">
        {/* Subtle dB scale tick marks */}
        <div
          aria-hidden="true"
          className="flex flex-col justify-between py-0.5 text-[7.5px] font-mono leading-none text-right"
          style={{
            height: L.h,
            color: "#5b6072",
            fontFamily: 'ui-monospace, "Liberation Mono", monospace',
          }}
        >
          <span>0</span>
          <span>-6</span>
          <span>-18</span>
          <span>-∞</span>
        </div>

        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={value}
          aria-valuetext={formatDb(value)}
          title={`${label}: ${formatDb(value)} — Drag vertically (Shift = fine), double-click to reset`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
          onDoubleClick={() => onChange(defaultValue)}
          className="relative flex items-center justify-center cursor-ns-resize outline-none"
          style={{ touchAction: "none", width: L.w, height: L.h }}
        >
          {/* Recessed fader slot */}
          <div
            className="h-full rounded-full overflow-hidden relative"
            style={{
              width: L.w * 0.22,
              backgroundColor: "#121419",
              border: "1px solid #262832",
              boxShadow: "inset 0 1px 3px rgba(0, 0, 0, 0.7)",
            }}
          >
            <div
              className="absolute bottom-0 left-0 right-0 rounded-full"
              style={{
                height: `${pct}%`,
                background: fillColor,
                opacity: muted ? 0.45 : 0.9,
              }}
            />
          </div>

          {/* Machined fader cap */}
          <div
            className="absolute left-1/2 -translate-x-1/2 flex items-center justify-center"
            style={{
              bottom: `calc(${pct}% - ${L.mb}px)`,
              width: L.tw,
              height: L.th,
              borderRadius: 3,
              background: dragging
                ? "linear-gradient(180deg, #434759 0%, #2a2d3a 100%)"
                : "linear-gradient(180deg, #353847 0%, #20222c 100%)",
              border: dragging ? `1px solid ${fillColor}` : "1px solid #484c5e",
              boxShadow: dragging
                ? `0 0 8px color-mix(in srgb, ${fillColor} 55%, transparent), 0 2px 4px rgba(0,0,0,0.6)`
                : "0 2px 4px rgba(0, 0, 0, 0.55)",
            }}
          >
            <span
              className="block w-2.5 h-[1.5px] rounded-full"
              style={{ backgroundColor: dragging ? "#ffffff" : fillColor }}
            />
          </div>
        </div>
      </div>

      <span
        className="text-[9.5px] font-mono tabular-nums leading-none"
        style={{
          color: muted ? "#6b7084" : "#dce0ea",
          fontFamily: 'ui-monospace, "Liberation Mono", monospace',
        }}
      >
        {formatDb(value)}
      </span>
    </div>
  );
};

const SEGMENT_COUNT = 14;

const SegmentedPeakMeter: React.FC<{ peak: number; stereo?: boolean; large?: boolean }> = ({
  peak,
  stereo = false,
  large = false,
}) => {
  const clamped = clamp(peak, 0, 1);
  const H = large ? 90 : 76;
  const W = large ? 8 : 7;
  const segH = large ? 4 : 3.5;
  const renderBar = (level: number, keyPrefix: string) => {
    const litCount = Math.round(level * SEGMENT_COUNT);
    return (
      <div
        className="flex flex-col-reverse justify-between rounded-sm p-[1.5px]"
        style={{
          height: H,
          width: W,
          backgroundColor: "#101218",
          border: "1px solid #262832",
        }}
      >
        {Array.from({ length: SEGMENT_COUNT }, (_, idx) => {
          const lit = idx < litCount;
          const isRed = idx >= SEGMENT_COUNT - 2;
          const isGold = idx >= SEGMENT_COUNT - 5 && !isRed;
          const litColor = isRed ? "#ff596e" : isGold ? "#ffd46e" : "#49dfaa";
          return (
            <span
              key={`${keyPrefix}-${idx}`}
              className="block w-full rounded-[1px]"
              style={{
                height: segH,
                backgroundColor: lit ? litColor : "#1d202a",
                boxShadow: lit ? `0 0 4px ${litColor}` : "none",
                transition: "background-color 45ms linear",
              }}
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex items-center gap-[2px]" aria-hidden="true">
      {renderBar(clamped, "l")}
      {stereo && renderBar(clamp(clamped * 0.96, 0, 1), "r")}
    </div>
  );
};

export const BottomMixer: React.FC<BottomMixerProps> = ({
  synthVol,
  synthPan,
  masterVol,
  onSynthVol,
  onSynthPan,
  onMasterVol,
  meters,
  defaultCollapsed = false,
  compact = false,
}) => {
  const msSize = compact
    ? { minWidth: 40, minHeight: 30, fontSize: 11, borderRadius: 5, padding: "0 6px" }
    : { width: 18, height: 16, fontSize: 9, borderRadius: 3, padding: 0 };
const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [synthMuted, setSynthMuted] = useState(false);
  const [synthSolo, setSynthSolo] = useState(false);
  const preMuteVolRef = useRef<number>(synthVol > 0.01 ? synthVol : 0.78);

  const handleToggleMute = () => {
    if (!synthMuted) {
      if (synthVol > 0.01) preMuteVolRef.current = synthVol;
      setSynthMuted(true);
      onSynthVol(0);
    } else {
      setSynthMuted(false);
      onSynthVol(preMuteVolRef.current > 0.01 ? preMuteVolRef.current : 0.78);
    }
  };

  const handleSynthVolChange = (next: number) => {
    if (next > 0.01 && synthMuted) {
      setSynthMuted(false);
    }
    if (next > 0.01) {
      preMuteVolRef.current = next;
    }
    onSynthVol(next);
  };

  const statusText = meters.running
    ? "Active · Web Audio 8-voice synth + limiter"
    : "Ready · Press any key or Play to wake audio";

  return (
    <div
      className={"select-none shrink-0 sonora-mixer" + (compact ? " mixer-compact" : "")}
    style={{
        backgroundColor: "#12141a",
        borderTop: "1px solid #30323b",
      }}
    >
      {/* Mixer Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"
        style={{
          backgroundColor: "#1d1f26",
          borderBottom: "1px solid #0c0d12",
        }}
      >
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="sonora-btn mx-headbtn"
          style={{
            minHeight: 0,
            height: compact ? 32 : 22,
            padding: "0 8px",
            gap: 4,
            borderRadius: 4,
            backgroundColor: "transparent",
            color: "var(--accent, #a18aff)",
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.13em",
            textTransform: "uppercase",
          }}
        >
          {collapsed ? (
            <ChevronRight style={{ width: 13, height: 13 }} />
          ) : (
            <ChevronDown style={{ width: 13, height: 13 }} />
          )}
          <span>MIXER</span>
        </button>

        {/* Live Unified Engine Status (matches body status 100%) */}
        <div
          className="flex items-center gap-2 text-[10px] font-mono"
          style={{
            color: meters.running ? "#dce0ea" : "#9196a6",
            fontFamily: 'ui-monospace, "Liberation Mono", monospace',
          }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: meters.running ? "#58e8a3" : "#565b6e",
              boxShadow: meters.running ? "0 0 6px #58e8a3" : "none",
            }}
          />
          <span>{statusText}</span>
        </div>
      </div>

      {/* Mixer Channel Strips */}
      {!collapsed && (
        <div
          className={compact ? "mx-strips flex items-center gap-3 py-2.5" : "flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"}
          style={{ backgroundColor: "#12141a" }}
        >
          <div className={compact ? "mx-strips-inner flex items-stretch gap-3" : "flex flex-wrap items-stretch gap-3"}>
            {/* Synth 1 Channel Strip */}
            <div
              className="mx-strip flex items-center gap-3 rounded-lg px-3 py-2 relative overflow-hidden"
              style={{
                minWidth: compact ? 216 : undefined,
                backgroundColor: "#1c1e25",
                border: "1px solid #30323b",
                boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.03)",
              }}
            >
              <span
                aria-hidden="true"
                className="absolute top-0 left-0 right-0 h-[2px]"
                style={{ backgroundColor: "var(--accent, #a18aff)" }}
              />

              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-1.5 w-full justify-between">
                  <span
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "#f3f2ff" }}
                  >
                    Synth 1
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Mute Synth 1"
                      aria-pressed={synthMuted}
                      onClick={handleToggleMute}
                      className="sonora-btn-icon"
                      style={{
                        ...msSize,
                        fontWeight: 700,
                        fontFamily: 'ui-monospace, "Liberation Mono", monospace',
                        backgroundColor: synthMuted ? "rgba(255, 155, 115, 0.22)" : "#121419",
                        border: synthMuted
                          ? "1px solid rgba(255, 155, 115, 0.65)"
                          : "1px solid #30323b",
                        color: synthMuted ? "#ff9b73" : "#9196a6",
                      }}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      aria-label="Solo Synth 1"
                      aria-pressed={synthSolo}
                      onClick={() => setSynthSolo((s) => !s)}
                      className="sonora-btn-icon"
                      style={{
                        ...msSize,
                        fontWeight: 700,
                        fontFamily: 'ui-monospace, "Liberation Mono", monospace',
                        backgroundColor: synthSolo ? "rgba(255, 212, 110, 0.22)" : "#121419",
                        border: synthSolo
                          ? "1px solid rgba(255, 212, 110, 0.65)"
                          : "1px solid #30323b",
                        color: synthSolo ? "#ffd46e" : "#9196a6",
                      }}
                    >
                      S
                    </button>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <VerticalFader
                    label="Synth 1 Volume"
                    value={synthVol}
                    defaultValue={0.78}
                    muted={synthMuted}
                    large={compact}
                    onChange={handleSynthVolChange}
                  />
                  <SegmentedPeakMeter large={compact} peak={synthMuted ? 0 : meters.synthPeak} />
                </div>
              </div>

              <div
                className="pl-2.5 flex flex-col items-center justify-center self-stretch"
                style={{ borderLeft: "1px solid #262832" }}
              >
                <Knob
                  label="Pan"
                  value={synthPan}
                  min={-1}
                  max={1}
                  step={0.01}
                  defaultValue={0}
                  bipolar
                  size={compact ? 52 : 38}
                  format={formatPan}
                  onChange={onSynthPan}
                />
              </div>
            </div>

            {/* Master Channel Strip */}
            <div
              className="mx-strip flex items-center gap-3 rounded-lg px-3 py-2 relative overflow-hidden"
              style={{
                minWidth: compact ? 216 : undefined,
                backgroundColor: "#1c1e25",
                border: meters.limiting
                  ? "1px solid rgba(255, 212, 110, 0.55)"
                  : "1px solid #30323b",
                boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.03)",
              }}
            >
              <span
                aria-hidden="true"
                className="absolute top-0 left-0 right-0 h-[2px]"
                style={{ backgroundColor: meters.limiting ? "#ffd46e" : "#58e8a3" }}
              />

              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "#f3f2ff" }}
                  >
                    Master
                  </span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[8.5px] font-mono font-bold uppercase tracking-wider transition-all"
                    style={{
                      fontFamily: 'ui-monospace, "Liberation Mono", monospace',
                      backgroundColor: meters.limiting ? "rgba(255, 89, 110, 0.22)" : "#121419",
                      border: meters.limiting
                        ? "1px solid rgba(255, 89, 110, 0.7)"
                        : "1px solid #262832",
                      color: meters.limiting ? "#ff596e" : "#666c80",
                      boxShadow: meters.limiting ? "0 0 8px rgba(255, 89, 110, 0.35)" : "none",
                    }}
                  >
                    LIMIT
                  </span>
                </div>

                <div className="flex items-start gap-2">
                  <VerticalFader
                    label="Master Volume"
                    value={masterVol}
                    defaultValue={0.88}
                    accentColor="#58e8a3"
                    large={compact}
                    onChange={onMasterVol}
                  />
                  <SegmentedPeakMeter large={compact} peak={meters.masterPeak} stereo />
                </div>
              </div>
            </div>
          </div>

          {/* Right Engine & Limiter Readout */}
          <div className="mx-readout flex flex-col items-end gap-1.5 text-right ml-auto">
            <div
              className="inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: "#1c1e25",
                border: "1px solid #30323b",
                color: meters.running ? "#f3f2ff" : "#afb4c3",
              }}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{
                  backgroundColor: meters.running ? "#58e8a3" : "#565b6e",
                  boxShadow: meters.running ? "0 0 7px #58e8a3" : "none",
                }}
              />
              <span>{statusText}</span>
            </div>

            <div
              className="flex flex-wrap items-center justify-end gap-2 text-[10px] font-mono"
              style={{
                color: "#9196a6",
                fontFamily: 'ui-monospace, "Liberation Mono", monospace',
              }}
            >
              <span>
                Peak{" "}
                <strong style={{ color: meters.masterPeak > 0.9 ? "#ff596e" : "#dce0ea" }}>
                  {formatDb(meters.masterPeak)}
                </strong>
              </span>
              <span style={{ color: "#383b45" }}>|</span>
              <span>
                Limiter{" "}
                <strong style={{ color: meters.limiting ? "#ffd46e" : "#58e8a3" }}>
                  {meters.limiting ? "ENGAGED" : "READY"}
                </strong>
              </span>
            </div>

            <p
              className="text-[10px] font-mono"
              style={{
                color: "#767c90",
                fontFamily: 'ui-monospace, "Liberation Mono", monospace',
              }}
            >
              Drag faders/knobs · Shift fine-tune · Double-click dial to reset · Double-click value to type
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default BottomMixer;
