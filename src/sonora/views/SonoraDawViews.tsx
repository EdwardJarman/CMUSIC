import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play, Square, Volume2, VolumeX, Sparkles, Trash2, RotateCcw } from "lucide-react";

/* ============================================================================
 * 1. SonoraPianoRollView
 * ========================================================================== */

export interface SonoraPianoRollViewProps {
  onTriggerNote?: (midi: number, velocity?: number) => void;
  bpm?: number;
}

interface PianoNote {
  id: string;
  midi: number;
  step: number;
  length: number;
}

const PIANO_KEYS: { midi: number; label: string; isBlack: boolean; inScale: boolean }[] = (() => {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  // C Minor scale pitch classes: C, D, D#, F, G, G#, A#
  const cMinor = new Set([0, 2, 3, 5, 7, 8, 10]);
  const list: { midi: number; label: string; isBlack: boolean; inScale: boolean }[] = [];
  for (let midi = 72; midi >= 48; midi--) {
    const pc = midi % 12;
    const name = names[pc];
    const oct = Math.floor(midi / 12) - 1;
    list.push({
      midi,
      label: name + oct,
      isBlack: name.includes("#"),
      inScale: cMinor.has(pc),
    });
  }
  return list;
})();

const PIANO_PRESETS: Record<"house" | "trap" | "lofi", { label: string; notes: PianoNote[] }> = {
  house: {
    label: "House Chords",
    notes: [
      { id: "h1", midi: 60, step: 0, length: 3 },
      { id: "h2", midi: 63, step: 0, length: 3 },
      { id: "h3", midi: 67, step: 0, length: 3 },
      { id: "h4", midi: 70, step: 0, length: 3 },
      { id: "h5", midi: 65, step: 4, length: 2 },
      { id: "h6", midi: 68, step: 4, length: 2 },
      { id: "h7", midi: 72, step: 4, length: 2 },
      { id: "h8", midi: 62, step: 8, length: 3 },
      { id: "h9", midi: 67, step: 8, length: 3 },
      { id: "h10", midi: 70, step: 8, length: 3 },
      { id: "h11", midi: 60, step: 12, length: 2 },
      { id: "h12", midi: 63, step: 12, length: 2 },
      { id: "h13", midi: 67, step: 12, length: 2 },
      { id: "h14", midi: 70, step: 14, length: 2 },
    ],
  },
  trap: {
    label: "Trap Arp",
    notes: [
      { id: "t1", midi: 60, step: 0, length: 1 },
      { id: "t2", midi: 63, step: 1, length: 1 },
      { id: "t3", midi: 67, step: 2, length: 1 },
      { id: "t4", midi: 68, step: 3, length: 1 },
      { id: "t5", midi: 67, step: 4, length: 2 },
      { id: "t6", midi: 63, step: 6, length: 1 },
      { id: "t7", midi: 62, step: 7, length: 1 },
      { id: "t8", midi: 60, step: 8, length: 1 },
      { id: "t9", midi: 67, step: 9, length: 1 },
      { id: "t10", midi: 70, step: 10, length: 1 },
      { id: "t11", midi: 72, step: 11, length: 2 },
      { id: "t12", midi: 68, step: 13, length: 1 },
      { id: "t13", midi: 67, step: 14, length: 2 },
      { id: "t14", midi: 48, step: 0, length: 4 },
      { id: "t15", midi: 55, step: 8, length: 4 },
    ],
  },
  lofi: {
    label: "Lo-Fi Keys",
    notes: [
      { id: "l1", midi: 53, step: 0, length: 4 },
      { id: "l2", midi: 60, step: 0, length: 4 },
      { id: "l3", midi: 63, step: 0, length: 4 },
      { id: "l4", midi: 67, step: 0, length: 4 },
      { id: "l5", midi: 70, step: 2, length: 2 },
      { id: "l6", midi: 51, step: 6, length: 4 },
      { id: "l7", midi: 58, step: 6, length: 4 },
      { id: "l8", midi: 62, step: 6, length: 4 },
      { id: "l9", midi: 67, step: 6, length: 4 },
      { id: "l10", midi: 48, step: 12, length: 4 },
      { id: "l11", midi: 55, step: 12, length: 4 },
      { id: "l12", midi: 62, step: 12, length: 4 },
      { id: "l13", midi: 63, step: 12, length: 4 },
    ],
  },
};

export const SonoraPianoRollView: React.FC<SonoraPianoRollViewProps> = ({
  onTriggerNote,
  bpm = 124,
}) => {
  const [notes, setNotes] = useState<PianoNote[]>(PIANO_PRESETS.house.notes);
  const [activePreset, setActivePreset] = useState<string>("house");
  const [noteLen, setNoteLen] = useState<1 | 2 | 4>(2);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playStep, setPlayStep] = useState(-1);
  const totalSteps = 16;

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const triggerRef = useRef(onTriggerNote);
  triggerRef.current = onTriggerNote;

  useEffect(() => {
    if (!isPlaying) {
      setPlayStep(-1);
      return;
    }
    let step = 0;
    const ms = (60 / Math.max(40, bpm) / 4) * 1000;
    const fire = () => {
      const current = step % totalSteps;
      setPlayStep(current);
      for (const n of notesRef.current) {
        if (n.step === current) triggerRef.current?.(n.midi, 0.8);
      }
      step = (current + 1) % totalSteps;
    };
    fire();
    const id = window.setInterval(fire, ms);
    return () => window.clearInterval(id);
  }, [isPlaying, bpm]);

  const toggleNote = (midi: number, step: number) => {
    setActivePreset("custom");
    setNotes((prev) => {
      const exists = prev.find(
        (n) => n.midi === midi && step >= n.step && step < n.step + n.length
      );
      if (exists) return prev.filter((n) => n.id !== exists.id);
      onTriggerNote?.(midi, 0.85);
      const clampedLen = Math.min(noteLen, totalSteps - step);
      return [
        ...prev,
        { id: midi + "-" + step + "-" + Date.now(), midi, step, length: clampedLen },
      ];
    });
  };

  const loadPreset = (id: "house" | "trap" | "lofi") => {
    setNotes(PIANO_PRESETS[id].notes);
    setActivePreset(id);
  };

  return (
    <div
      className="flex h-full w-full flex-col select-none overflow-hidden"
      style={{ background: "#12141a", color: "#dce0ea" }}
    >
      {/* Header Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5"
        style={{ background: "#1c1e25", borderBottom: "1px solid #30323b" }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className={isPlaying ? "sonora-btn sonora-btn-primary" : "sonora-btn"}
            style={{
              height: 30,
              padding: "0 14px",
              fontSize: 12,
              fontWeight: 650,
              background: isPlaying
                ? "#58e8a3"
                : "color-mix(in srgb, var(--accent, #a18aff) 18%, #22242d)",
              color: isPlaying ? "#0d1612" : "var(--accent, #a18aff)",
              border: isPlaying
                ? "1px solid #58e8a3"
                : "1px solid color-mix(in srgb, var(--accent, #a18aff) 45%, transparent)",
              boxShadow: isPlaying ? "0 0 12px rgba(88, 232, 163, 0.35)" : "none",
            }}
          >
            {isPlaying ? (
              <Square style={{ width: 13, height: 13 }} className="fill-current" />
            ) : (
              <Play style={{ width: 13, height: 13 }} className="fill-current" />
            )}
            <span>{isPlaying ? "STOP" : "PLAY"}</span>
          </button>

          <span className="font-mono text-xs" style={{ color: "#9196a6" }}>
            C Minor Scale · 16 Steps · <span style={{ color: "var(--accent, #a18aff)" }}>{bpm} BPM</span>
          </span>

          {/* Note Draw Length */}
          <div
            className="flex items-center gap-0.5 rounded-md p-0.5"
            style={{ background: "#12141a", border: "1px solid #30323b" }}
          >
            {([
              { len: 1 as const, label: "1/16" },
              { len: 2 as const, label: "1/8" },
              { len: 4 as const, label: "1/4" },
            ]).map((opt) => {
              const active = noteLen === opt.len;
              return (
                <button
                  key={opt.len}
                  type="button"
                  onClick={() => setNoteLen(opt.len)}
                  className={active ? "sonora-tab is-active" : "sonora-tab"}
                  style={{
                    minHeight: 20,
                    height: 20,
                    padding: "0 7px",
                    fontSize: 10,
                    fontWeight: 600,
                    borderRadius: 4,
                    background: active
                      ? "color-mix(in srgb, var(--accent, #a18aff) 22%, #22242d)"
                      : "transparent",
                    color: active ? "var(--accent, #a18aff)" : "#9196a6",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Sparkles style={{ width: 12, height: 12, color: "var(--accent, #a18aff)" }} />
          {(["house", "trap", "lofi"] as const).map((id) => {
            const active = activePreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => loadPreset(id)}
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
                {PIANO_PRESETS[id].label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setNotes([]);
              setActivePreset("custom");
            }}
            className="sonora-btn"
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

      {/* Piano Roll Grid */}
      <div className="flex-1 overflow-auto">
        <div className="min-w-[760px]">
          {/* Step Header Ruler */}
          <div
            className="sticky top-0 z-10 flex"
            style={{ background: "#191b22", borderBottom: "1px solid #30323b" }}
          >
            <div
              className="flex w-16 shrink-0 items-center justify-center py-1.5 font-mono text-[9px] font-bold uppercase tracking-widest"
              style={{ borderRight: "1px solid #30323b", color: "#9196a6" }}
            >
              NOTE
            </div>
            <div
              className="grid flex-1"
              style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}
            >
              {Array.from({ length: totalSteps }, (_, i) => {
                const isBar = i % 4 === 0;
                const isHead = playStep === i;
                return (
                  <div
                    key={i}
                    className="py-1.5 text-center font-mono text-[10px]"
                    style={{
                      borderRight: "1px solid #262934",
                      background: isHead
                        ? "color-mix(in srgb, var(--accent, #a18aff) 26%, #1c1e25)"
                        : "transparent",
                      color: isHead ? "#f3f2ff" : isBar ? "#dce0ea" : "#686d7d",
                      fontWeight: isHead || isBar ? 700 : 500,
                    }}
                  >
                    {i + 1}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pitch Rows */}
          {PIANO_KEYS.map((k) => {
            const isC = k.midi % 12 === 0;
            return (
              <div
                key={k.midi}
                className="flex h-6"
                style={{ borderBottom: isC ? "1px solid #30323b" : "1px solid #1d2029" }}
              >
                <button
                  type="button"
                  onClick={() => onTriggerNote?.(k.midi, 0.85)}
                  className="sonora-btn-ghost"
                  style={{
                    width: 64,
                    height: "100%",
                    minHeight: 0,
                    padding: "0 8px",
                    borderRadius: 0,
                    justifyContent: "space-between",
                    borderRight: "1px solid #30323b",
                    fontFamily: "ui-monospace, monospace",
                    fontSize: 10,
                    fontWeight: isC ? 700 : 500,
                    background: k.isBlack ? "#14161c" : "#222530",
                    color: isC ? "var(--accent, #a18aff)" : k.isBlack ? "#848999" : "#dce0ea",
                  }}
                >
                  <span>{k.label}</span>
                  {k.inScale && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: "color-mix(in srgb, var(--accent, #a18aff) 55%, transparent)" }}
                    />
                  )}
                </button>
                <div
                  className="grid flex-1"
                  style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}
                >
                  {Array.from({ length: totalSteps }, (_, step) => {
                    const note = notes.find(
                      (n) => n.midi === k.midi && step >= n.step && step < n.step + n.length
                    );
                    const hasNote = !!note;
                    const isStart = note?.step === step;
                    const isPlayhead = playStep === step;
                    const isBeat = step % 4 === 0;

                    const baseBg = k.inScale
                      ? isBeat
                        ? "#1c1f29"
                        : "#171922"
                      : isBeat
                      ? "#14161d"
                      : "#111319";

                    return (
                      <button
                        key={step}
                        type="button"
                        aria-label={k.label + " step " + (step + 1)}
                        onClick={() => toggleNote(k.midi, step)}
                        style={{
                          height: "100%",
                          minHeight: 0,
                          padding: 0,
                          borderRadius: 0,
                          borderRight: isBeat ? "1px solid #2b2f3c" : "1px solid #1e212b",
                          background: hasNote
                            ? isStart
                              ? "var(--accent, #a18aff)"
                              : "color-mix(in srgb, var(--accent, #a18aff) 76%, #1c1e25)"
                            : isPlayhead
                            ? "rgba(88, 232, 163, 0.12)"
                            : baseBg,
                          boxShadow: hasNote
                            ? isStart
                              ? "inset 3px 0 0 #f3f2ff, inset 0 0 0 1px rgba(243,242,255,0.28)"
                              : "inset 0 1px 0 rgba(243,242,255,0.18), inset 0 -1px 0 rgba(18,20,26,0.45)"
                            : isPlayhead
                            ? "inset 0 0 0 1px rgba(88, 232, 163, 0.45)"
                            : "none",
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. SonoraArrangementView
 * ========================================================================== */

export interface SonoraArrangementViewProps {
  bpm?: number;
}

interface ArrTrack {
  id: string;
  name: string;
  tag: string;
  color: string;
  muted: boolean;
  solo: boolean;
  clips: boolean[]; // 16 bars
}

const INITIAL_ARR_TRACKS: ArrTrack[] = [
  { id: "t1", name: "Kick", tag: "DRUM", color: "#ff777b", muted: false, solo: false, clips: [true, true, true, true, true, true, true, true, false, false, true, true, true, true, true, true] },
  { id: "t2", name: "Snare / Clap", tag: "DRUM", color: "#ffa560", muted: false, solo: false, clips: [false, false, true, true, true, true, true, true, false, false, true, true, true, true, true, true] },
  { id: "t3", name: "Hi-Hats", tag: "PERC", color: "#f6ce61", muted: false, solo: false, clips: [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true] },
  { id: "t4", name: "Sub Bass", tag: "BASS", color: "#55dcab", muted: false, solo: false, clips: [false, false, false, false, true, true, true, true, false, false, true, true, true, true, true, true] },
  { id: "t5", name: "Sonora Lead", tag: "SYNTH", color: "#619eff", muted: false, solo: false, clips: [false, false, false, false, true, true, true, true, true, true, true, true, true, true, false, false] },
  { id: "t6", name: "Ambient Pad", tag: "CHORD", color: "#a18aff", muted: false, solo: false, clips: [true, true, true, true, false, false, false, false, true, true, true, true, false, false, true, true] },
];

const SECTION_LABELS: Record<number, string> = {
  0: "INTRO",
  4: "BUILD",
  8: "BREAK",
  12: "DROP",
};

export const SonoraArrangementView: React.FC<SonoraArrangementViewProps> = ({ bpm = 124 }) => {
  const [tracks, setTracks] = useState<ArrTrack[]>(INITIAL_ARR_TRACKS);
  const [isPlaying, setIsPlaying] = useState(false);
  const [bar, setBar] = useState(-1);

  useEffect(() => {
    if (!isPlaying) {
      setBar(-1);
      return;
    }
    let idx = 0;
    const ms = (60 / Math.max(40, bpm)) * 1000;
    setBar(0);
    idx = 1;
    const id = window.setInterval(() => {
      setBar(idx % 16);
      idx = (idx + 1) % 16;
    }, ms);
    return () => window.clearInterval(id);
  }, [isPlaying, bpm]);

  const toggleClip = (trackId: string, barIdx: number) => {
    setTracks((prev) =>
      prev.map((t) =>
        t.id === trackId
          ? { ...t, clips: t.clips.map((c, i) => (i === barIdx ? !c : c)) }
          : t
      )
    );
  };

  const toggleMute = (trackId: string) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, muted: !t.muted } : t))
    );
  };

  const toggleSolo = (trackId: string) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, solo: !t.solo } : t))
    );
  };

  const anySolo = useMemo(() => tracks.some((t) => t.solo), [tracks]);

  return (
    <div
      className="flex h-full w-full flex-col select-none overflow-hidden"
      style={{ background: "#12141a", color: "#dce0ea" }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5"
        style={{ background: "#1c1e25", borderBottom: "1px solid #30323b" }}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className={isPlaying ? "sonora-btn sonora-btn-primary" : "sonora-btn"}
            style={{
              height: 30,
              padding: "0 14px",
              fontSize: 12,
              fontWeight: 650,
              background: isPlaying
                ? "#58e8a3"
                : "color-mix(in srgb, var(--accent, #a18aff) 18%, #22242d)",
              color: isPlaying ? "#0d1612" : "var(--accent, #a18aff)",
              border: isPlaying
                ? "1px solid #58e8a3"
                : "1px solid color-mix(in srgb, var(--accent, #a18aff) 45%, transparent)",
              boxShadow: isPlaying ? "0 0 12px rgba(88, 232, 163, 0.35)" : "none",
            }}
          >
            {isPlaying ? (
              <Square style={{ width: 13, height: 13 }} className="fill-current" />
            ) : (
              <Play style={{ width: 13, height: 13 }} className="fill-current" />
            )}
            <span>{isPlaying ? "STOP" : "PLAY"}</span>
          </button>
          <span className="font-mono text-xs" style={{ color: "#9196a6" }}>
            16-Bar Arrangement · <span style={{ color: "var(--accent, #a18aff)" }}>{bpm} BPM</span> ·{" "}
            <span style={{ color: bar >= 0 ? "#58e8a3" : "#9196a6" }}>
              {bar >= 0 ? "Bar " + (bar + 1) : "Stopped"}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:inline text-[11px]" style={{ color: "#9196a6" }}>
            Click any bar cell to toggle clip region
          </span>
          <button
            type="button"
            onClick={() => setTracks(INITIAL_ARR_TRACKS)}
            className="sonora-btn"
            style={{
              height: 24,
              minHeight: 24,
              padding: "0 9px",
              fontSize: 11,
              background: "#20222b",
              color: "#dce0ea",
              border: "1px solid #30323b",
            }}
          >
            <RotateCcw style={{ width: 11, height: 11 }} />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        <div
          className="min-w-[840px] rounded-xl overflow-hidden"
          style={{ background: "#181a21", border: "1px solid #30323b" }}
        >
          {/* Section & Bar Ruler */}
          <div
            className="flex"
            style={{ background: "#1c1e25", borderBottom: "1px solid #30323b" }}
          >
            <div
              className="flex w-52 shrink-0 items-center px-3 py-2 text-[10px] font-bold uppercase tracking-widest"
              style={{ borderRight: "1px solid #30323b", color: "#9196a6" }}
            >
              Track Lane
            </div>
            <div
              className="grid flex-1"
              style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}
            >
              {Array.from({ length: 16 }, (_, i) => {
                const sec = SECTION_LABELS[i];
                const isHead = bar === i;
                return (
                  <div
                    key={i}
                    className="flex flex-col items-center justify-center py-1.5 font-mono text-[10px]"
                    style={{
                      borderRight: i % 4 === 3 ? "1px solid #383b45" : "1px solid #262934",
                      background: isHead
                        ? "color-mix(in srgb, var(--accent, #a18aff) 24%, #20222b)"
                        : "transparent",
                      color: isHead ? "#f3f2ff" : i % 4 === 0 ? "#dce0ea" : "#787d8d",
                      fontWeight: isHead || i % 4 === 0 ? 700 : 500,
                    }}
                  >
                    <span className="text-[8px] tracking-widest" style={{ color: sec ? "var(--accent, #a18aff)" : "transparent" }}>
                      {sec ?? "."}
                    </span>
                    <span>{i + 1}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Track Rows */}
          {tracks.map((t) => {
            const dimmed = t.muted || (anySolo && !t.solo);
            return (
              <div
                key={t.id}
                className="flex transition-opacity"
                style={{ borderBottom: "1px solid #252834", opacity: dimmed ? 0.42 : 1 }}
              >
                <div
                  className="flex w-52 shrink-0 items-center justify-between gap-2 px-3 py-2.5"
                  style={{ background: "#1a1c24", borderRight: "1px solid #30323b" }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-6 w-1 rounded-full shrink-0"
                      style={{ background: t.color, boxShadow: "0 0 8px " + t.color + "77" }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold" style={{ color: "#f3f2ff" }}>
                        {t.name}
                      </div>
                      <div className="font-mono text-[9px] tracking-wider" style={{ color: "#9196a6" }}>
                        {t.tag}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleMute(t.id)}
                      title={t.muted ? "Unmute" : "Mute"}
                      className="sonora-btn-icon"
                      style={{
                        width: 22,
                        height: 22,
                        minHeight: 22,
                        padding: 0,
                        borderRadius: 4,
                        background: t.muted ? "#ff9b73" : "#12141a",
                        color: t.muted ? "#1a110d" : "#9196a6",
                        border: t.muted ? "1px solid #ff9b73" : "1px solid #30323b",
                      }}
                    >
                      {t.muted ? (
                        <VolumeX style={{ width: 11, height: 11 }} />
                      ) : (
                        <Volume2 style={{ width: 11, height: 11 }} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSolo(t.id)}
                      title={t.solo ? "Unsolo" : "Solo"}
                      className="sonora-btn-icon"
                      style={{
                        width: 22,
                        height: 22,
                        minHeight: 22,
                        padding: 0,
                        fontSize: 10,
                        fontWeight: 700,
                        borderRadius: 4,
                        background: t.solo ? "#ffd46e" : "#12141a",
                        color: t.solo ? "#1a1508" : "#9196a6",
                        border: t.solo ? "1px solid #ffd46e" : "1px solid #30323b",
                      }}
                    >
                      S
                    </button>
                  </div>
                </div>
                <div
                  className="grid flex-1"
                  style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}
                >
                  {t.clips.map((hasClip, i) => {
                    const isHead = bar === i;
                    const isEvenSection = Math.floor(i / 4) % 2 === 0;
                    return (
                      <button
                        key={i}
                        type="button"
                        aria-label={t.name + " bar " + (i + 1)}
                        onClick={() => toggleClip(t.id, i)}
                        style={{
                          position: "relative",
                          height: 48,
                          minHeight: 48,
                          padding: 4,
                          borderRadius: 0,
                          borderRight: i % 4 === 3 ? "1px solid #323542" : "1px solid #20232e",
                          background: isHead
                            ? "rgba(88, 232, 163, 0.12)"
                            : isEvenSection
                            ? "#15171f"
                            : "#12141a",
                        }}
                      >
                        {hasClip && (
                          <div
                            className="flex h-full w-full flex-col justify-between overflow-hidden rounded"
                            style={{
                              background: t.color + "30",
                              border: "1px solid " + t.color + "aa",
                              borderTop: "2px solid " + t.color,
                            }}
                          >
                            <div className="flex flex-1 items-end gap-0.5 px-1 pb-1 pt-1.5">
                              {[0.45, 0.85, 0.55, 0.95, 0.65].map((amp, bIdx) => (
                                <span
                                  key={bIdx}
                                  className="flex-1 rounded-xs"
                                  style={{
                                    height: Math.round(amp * 100) + "%",
                                    background: t.color + "aa",
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. SonoraMixerView
 * ========================================================================== */

export interface SonoraMixerViewProps {
  onChannelChange?: (
    channelId: string,
    state: { volume: number; pan: number; mute: boolean; solo: boolean }
  ) => void;
}

interface MixerChannel {
  id: string;
  name: string;
  color: string;
  volume: number; // 0..100
  pan: number; // -50..50
  mute: boolean;
  solo: boolean;
  send: number; // 0..100
  peak: number; // 0..100
}

const INITIAL_CHANNELS: MixerChannel[] = [
  { id: "ch1", name: "Kick", color: "#ff777b", volume: 82, pan: 0, mute: false, solo: false, send: 8, peak: 84 },
  { id: "ch2", name: "Snare", color: "#ffa560", volume: 74, pan: -4, mute: false, solo: false, send: 24, peak: 76 },
  { id: "ch3", name: "Hi-Hats", color: "#f6ce61", volume: 65, pan: 18, mute: false, solo: false, send: 15, peak: 62 },
  { id: "ch4", name: "Sub Bass", color: "#55dcab", volume: 78, pan: 0, mute: false, solo: false, send: 5, peak: 80 },
  { id: "ch5", name: "Sonora Synth", color: "#42d4dd", volume: 72, pan: -12, mute: false, solo: false, send: 42, peak: 72 },
  { id: "ch6", name: "Keys", color: "#619eff", volume: 68, pan: 14, mute: false, solo: false, send: 38, peak: 64 },
  { id: "ch7", name: "Pad", color: "#a18aff", volume: 60, pan: 0, mute: false, solo: false, send: 62, peak: 54 },
  { id: "ch8", name: "FX Bus", color: "#eb84c9", volume: 56, pan: 0, mute: false, solo: false, send: 0, peak: 48 },
];

const METER_SEGMENTS = 14;

function formatDb(vol: number): string {
  if (vol <= 0) return "-∞";
  const db = 20 * Math.log10(vol / 80);
  return (db >= 0 ? "+" : "") + db.toFixed(1) + " dB";
}

const SegmentedMeter: React.FC<{ level: number; wide?: boolean }> = ({ level, wide }) => {
  const litCount = Math.round((Math.max(0, Math.min(100, level)) / 100) * METER_SEGMENTS);
  return (
    <div
      className="flex flex-col-reverse justify-between rounded p-0.5"
      style={{
        height: 152,
        width: wide ? 14 : 11,
        background: "#101217",
        border: "1px solid #262934",
        gap: 2,
      }}
    >
      {Array.from({ length: METER_SEGMENTS }, (_, idx) => {
        const lit = idx < litCount;
        const segColor =
          idx >= METER_SEGMENTS - 2
            ? "#ff596e"
            : idx >= METER_SEGMENTS - 5
            ? "#ffd46e"
            : "#58e8a3";
        return (
          <span
            key={idx}
            className="w-full flex-1 rounded-[1px]"
            style={{
              background: lit ? segColor : "#1d2029",
              boxShadow: lit ? "0 0 5px " + segColor + "66" : "none",
            }}
          />
        );
      })}
    </div>
  );
};

export const SonoraMixerView: React.FC<SonoraMixerViewProps> = ({ onChannelChange }) => {
  const [channels, setChannels] = useState<MixerChannel[]>(INITIAL_CHANNELS);
  const [masterVol, setMasterVol] = useState(84);

  const anySolo = useMemo(() => channels.some((c) => c.solo), [channels]);

  const updateChannel = (id: string, patch: Partial<MixerChannel>) => {
    setChannels((prev) =>
      prev.map((ch) => {
        if (ch.id !== id) return ch;
        const next = { ...ch, ...patch };
        onChannelChange?.(id, {
          volume: next.volume / 100,
          pan: next.pan / 50,
          mute: next.mute,
          solo: next.solo,
        });
        return next;
      })
    );
  };

  const masterMeter = useMemo(() => {
    let maxLvl = 0;
    for (const ch of channels) {
      if (ch.mute || (anySolo && !ch.solo)) continue;
      const lvl = (ch.peak * ch.volume) / 100;
      if (lvl > maxLvl) maxLvl = lvl;
    }
    return Math.round((maxLvl * masterVol) / 100);
  }, [channels, anySolo, masterVol]);

  return (
    <div
      className="flex h-full w-full flex-col select-none overflow-hidden"
      style={{ background: "#12141a", color: "#dce0ea" }}
    >
      <div
        className="flex items-center justify-between px-4 py-2.5"
        style={{ background: "#1c1e25", borderBottom: "1px solid #30323b" }}
      >
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: "#f3f2ff" }}>
            Sonora Console Mixer
          </span>
          <span
            className="rounded px-2 py-0.5 font-mono text-[10px]"
            style={{ background: "#12141a", color: "var(--accent, #a18aff)", border: "1px solid #30323b" }}
          >
            8 CHANNELS + MASTER
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setChannels(INITIAL_CHANNELS);
            setMasterVol(84);
          }}
          className="sonora-btn"
          style={{
            height: 24,
            minHeight: 24,
            padding: "0 9px",
            fontSize: 11,
            background: "#20222b",
            color: "#dce0ea",
            border: "1px solid #30323b",
          }}
        >
          <RotateCcw style={{ width: 11, height: 11 }} />
          <span>Reset Mix</span>
        </button>
      </div>

      <div className="flex-1 overflow-x-auto p-4">
        <div className="flex h-full min-h-[380px] gap-2.5">
          {channels.map((ch) => {
            const silenced = ch.mute || (anySolo && !ch.solo);
            const effectivePeak = silenced ? 0 : Math.round((ch.peak * ch.volume) / 100);
            return (
              <div
                key={ch.id}
                className="flex w-[116px] shrink-0 flex-col justify-between overflow-hidden rounded-xl"
                style={{
                  background: "#1c1e25",
                  border: "1px solid #30323b",
                  opacity: silenced ? 0.6 : 1,
                }}
              >
                {/* Track Color Strip */}
                <div style={{ height: 3, width: "100%", background: ch.color }} />

                <div className="flex flex-1 flex-col justify-between p-2.5">
                  <div className="text-center">
                    <div className="truncate text-xs font-bold" style={{ color: "#f3f2ff" }}>
                      {ch.name}
                    </div>
                    <div className="mt-1 font-mono text-[10px] font-semibold" style={{ color: ch.color }}>
                      {ch.pan === 0 ? "C" : ch.pan < 0 ? "L" + Math.abs(ch.pan) : "R" + ch.pan}
                    </div>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={ch.pan}
                      onChange={(e) => updateChannel(ch.id, { pan: Number(e.target.value) })}
                      className="sonora-range mt-1.5"
                      style={{ width: "100%" }}
                    />
                  </div>

                  {/* Segmented LED Peak Meter + Vertical Fader */}
                  <div className="my-3 flex flex-1 items-center justify-center gap-3">
                    <SegmentedMeter level={effectivePeak} />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={ch.volume}
                      onChange={(e) => updateChannel(ch.id, { volume: Number(e.target.value) })}
                      className="sonora-vrange"
                      style={{
                        width: 24,
                        height: 148,
                        writingMode: "vertical-lr",
                        direction: "rtl",
                        accentColor: ch.color,
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    <div
                      className="rounded py-0.5 text-center font-mono text-[10px] font-semibold"
                      style={{ background: "#12141a", color: "#dce0ea", border: "1px solid #282b36" }}
                    >
                      {formatDb(ch.volume)}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => updateChannel(ch.id, { mute: !ch.mute })}
                        className="sonora-btn-icon"
                        style={{
                          height: 24,
                          minHeight: 24,
                          padding: 0,
                          fontSize: 10,
                          fontWeight: 700,
                          borderRadius: 4,
                          background: ch.mute ? "#ff9b73" : "#14161c",
                          color: ch.mute ? "#1a110d" : "#9196a6",
                          border: ch.mute ? "1px solid #ff9b73" : "1px solid #2d303c",
                        }}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => updateChannel(ch.id, { solo: !ch.solo })}
                        className="sonora-btn-icon"
                        style={{
                          height: 24,
                          minHeight: 24,
                          padding: 0,
                          fontSize: 10,
                          fontWeight: 700,
                          borderRadius: 4,
                          background: ch.solo ? "#ffd46e" : "#14161c",
                          color: ch.solo ? "#1a1508" : "#9196a6",
                          border: ch.solo ? "1px solid #ffd46e" : "1px solid #2d303c",
                        }}
                      >
                        S
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Master Bus Strip */}
          <div
            className="flex w-36 shrink-0 flex-col justify-between overflow-hidden rounded-xl"
            style={{
              background: "#20222b",
              border: "1px solid color-mix(in srgb, var(--accent, #a18aff) 55%, #30323b)",
              boxShadow: "0 0 20px rgba(161, 138, 255, 0.12)",
            }}
          >
            <div style={{ height: 3, width: "100%", background: "var(--accent, #a18aff)" }} />
            <div className="flex flex-1 flex-col justify-between p-3">
              <div className="text-center">
                <div className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: "var(--accent, #a18aff)" }}>
                  MASTER
                </div>
                <div className="mt-0.5 font-mono text-[9px] uppercase tracking-wider" style={{ color: "#9196a6" }}>
                  STEREO OUT
                </div>
              </div>

              <div className="my-3 flex flex-1 items-center justify-center gap-3">
                <div className="flex gap-1">
                  <SegmentedMeter level={masterMeter} />
                  <SegmentedMeter level={Math.max(0, masterMeter - 3)} />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={masterVol}
                  onChange={(e) => setMasterVol(Number(e.target.value))}
                  className="sonora-vrange"
                  style={{
                    width: 24,
                    height: 148,
                    writingMode: "vertical-lr",
                    direction: "rtl",
                    accentColor: "var(--accent, #a18aff)",
                  }}
                />
              </div>

              <div
                className="rounded py-1 text-center font-mono text-xs font-bold"
                style={{
                  background: "#12141a",
                  color: "var(--accent, #a18aff)",
                  border: "1px solid #30323b",
                }}
              >
                {formatDb(masterVol)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
