import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Lock, Minus, Music2, Plus, Unlock } from "lucide-react";

export interface KeyboardBarProps {
  onNoteOn: (midi: number) => void;
  onNoteOff: (midi: number) => void;
  activeNotes?: Set<number>;
  defaultOctave?: number;
  onSustainChange?: (on: boolean) => void;
  defaultCollapsed?: boolean;
}

type ChordMode = "single" | "major" | "minor" | "maj7" | "min7";

const CHORD_MODES: { id: ChordMode; label: string; intervals: number[] }[] = [
  { id: "single", label: "Single", intervals: [0] },
  { id: "major", label: "Maj", intervals: [0, 4, 7] },
  { id: "minor", label: "Min", intervals: [0, 3, 7] },
  { id: "maj7", label: "Maj7", intervals: [0, 4, 7, 11] },
  { id: "min7", label: "Min7", intervals: [0, 3, 7, 10] },
];

const KEY_MAP: Record<string, number> = {
  a: 0,  // C
  w: 1,  // C#
  s: 2,  // D
  e: 3,  // D#
  d: 4,  // E
  f: 5,  // F
  t: 6,  // F#
  g: 7,  // G
  y: 8,  // G#
  h: 9,  // A
  u: 10, // A#
  j: 11, // B
  k: 12, // C+1
};

const OFFSET_TO_KEY: Record<number, string> = {
  0: "A",
  1: "W",
  2: "S",
  3: "E",
  4: "D",
  5: "F",
  6: "T",
  7: "G",
  8: "Y",
  9: "H",
  10: "U",
  11: "J",
  12: "K",
};

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

// Realistic acoustic piano black-key centering offsets relative to their left white key
const BLACK_OFFSET_BY_PC: Record<number, number> = {
  1: 0.62,  // C#
  3: 0.74,  // D#
  6: 0.60,  // F#
  8: 0.68,  // G#
  10: 0.76, // A#
};

function midiToName(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const oct = Math.floor(midi / 12) - 1;
  return `${name}${oct}`;
}

function expandChord(rootMidi: number, mode: ChordMode): number[] {
  const def = CHORD_MODES.find((c) => c.id === mode);
  const intervals = def ? def.intervals : [0];
  return intervals
    .map((iv) => rootMidi + iv)
    .filter((m) => m >= 0 && m <= 127);
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export const KeyboardBar: React.FC<KeyboardBarProps> = ({
  onNoteOn,
  onNoteOff,
  activeNotes,
  defaultOctave = 4,
  onSustainChange,
  defaultCollapsed = false,
}) => {
  const clampedDefaultOctave = Math.min(6, Math.max(1, Math.round(defaultOctave)));
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [octave, setOctave] = useState(clampedDefaultOctave);
  const [chordMode, setChordMode] = useState<ChordMode>("single");
  const [hold, setHold] = useState(false);
  const [localActive, setLocalActive] = useState<Set<number>>(() => new Set());

  const holdRef = useRef(false);
  const chordModeRef = useRef<ChordMode>("single");
  const noteCountsRef = useRef<Map<number, number>>(new Map());
  const pointerDownRef = useRef(false);
  const pointerRootRef = useRef<number | null>(null);
  const pointerNotesRef = useRef<number[]>([]);
  const heldKeyToNotesRef = useRef<Map<string, number[]>>(new Map());
  const sustainedNotesRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    holdRef.current = hold;
  }, [hold]);

  useEffect(() => {
    chordModeRef.current = chordMode;
  }, [chordMode]);

  const syncLocalActive = useCallback(() => {
    setLocalActive(new Set(noteCountsRef.current.keys()));
  }, []);

  const acquireNotes = useCallback(
    (notes: number[]) => {
      let changed = false;
      for (const midi of notes) {
        const prev = noteCountsRef.current.get(midi) ?? 0;
        noteCountsRef.current.set(midi, prev + 1);
        if (prev === 0) {
          onNoteOn(midi);
          changed = true;
        }
      }
      if (changed) syncLocalActive();
    },
    [onNoteOn, syncLocalActive]
  );

  const releaseNotes = useCallback(
    (notes: number[]) => {
      let changed = false;
      for (const midi of notes) {
        const prev = noteCountsRef.current.get(midi) ?? 0;
        if (prev <= 1) {
          if (prev === 1) {
            noteCountsRef.current.delete(midi);
            onNoteOff(midi);
            changed = true;
          }
        } else {
          noteCountsRef.current.set(midi, prev - 1);
        }
      }
      if (changed) syncLocalActive();
    },
    [onNoteOff, syncLocalActive]
  );

  const releaseAllSustained = useCallback(() => {
    if (sustainedNotesRef.current.size === 0) return;
    const toRelease = Array.from(sustainedNotesRef.current);
    sustainedNotesRef.current.clear();
    releaseNotes(toRelease);
  }, [releaseNotes]);

  const toggleHold = useCallback(() => {
    setHold((prev) => {
      const next = !prev;
      holdRef.current = next;
      if (!next) {
        releaseAllSustained();
      }
      onSustainChange?.(next);
      return next;
    });
  }, [onSustainChange, releaseAllSustained]);

  // Build 4-octave range C2 (36) .. C6 (84)
  const { whiteKeys, blackKeys } = useMemo(() => {
    const startMidi = 36; // C2
    const endMidi = 84; // C6
    const whites: { midi: number; label: string }[] = [];
    const blacks: { midi: number; pc: number; leftIndex: number }[] = [];
    let whiteIdx = 0;

    for (let midi = startMidi; midi <= endMidi; midi++) {
      const pc = midi % 12;
      if (BLACK_PCS.has(pc)) {
        blacks.push({ midi, pc, leftIndex: whiteIdx - 1 });
      } else {
        const oct = Math.floor(midi / 12) - 1;
        whites.push({ midi, label: pc === 0 ? `C${oct}` : "" });
        whiteIdx++;
      }
    }
    return { whiteKeys: whites, blackKeys: blacks };
  }, []);

  // Computer keyboard listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target)) return;

      const key = e.key.toLowerCase();
      if (key === "z") {
        e.preventDefault();
        setOctave((o) => Math.max(1, o - 1));
        return;
      }
      if (key === "x") {
        e.preventDefault();
        setOctave((o) => Math.min(6, o + 1));
        return;
      }

      const offset = KEY_MAP[key];
      if (offset === undefined) return;
      if (heldKeyToNotesRef.current.has(key)) return;

      e.preventDefault();
      const rootMidi = (octave + 1) * 12 + offset;
      const notes = expandChord(rootMidi, chordModeRef.current);

      if (holdRef.current) {
        // In Hold mode, pressing an already-sustained chord toggles it off
        const allSustained = notes.every((n) => sustainedNotesRef.current.has(n));
        if (allSustained) {
          for (const n of notes) sustainedNotesRef.current.delete(n);
          releaseNotes(notes);
          return;
        }
        const newlySustained = notes.filter((n) => !sustainedNotesRef.current.has(n));
        for (const n of newlySustained) sustainedNotesRef.current.add(n);
        acquireNotes(newlySustained);
        return;
      }

      heldKeyToNotesRef.current.set(key, notes);
      acquireNotes(notes);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const notes = heldKeyToNotesRef.current.get(key);
      if (notes) {
        heldKeyToNotesRef.current.delete(key);
        releaseNotes(notes);
      }
    };

    const releaseHeldComputerKeys = () => {
      for (const notes of heldKeyToNotesRef.current.values()) {
        releaseNotes(notes);
      }
      heldKeyToNotesRef.current.clear();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", releaseHeldComputerKeys);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", releaseHeldComputerKeys);
      releaseHeldComputerKeys();
    };
  }, [octave, acquireNotes, releaseNotes]);

  // Global pointer release
  useEffect(() => {
    const handleWindowPointerUp = () => {
      pointerDownRef.current = false;
      pointerRootRef.current = null;
      if (pointerNotesRef.current.length > 0) {
        const toRelease = pointerNotesRef.current;
        pointerNotesRef.current = [];
        releaseNotes(toRelease);
      }
    };
    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerUp);
    return () => {
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerUp);
    };
  }, [releaseNotes]);

  // Clean up all sustained notes on unmount
  useEffect(() => {
    return () => {
      releaseAllSustained();
    };
  }, [releaseAllSustained]);

  const handleKeyPointerDown = (midi: number, e: React.PointerEvent) => {
    e.preventDefault();
    const notes = expandChord(midi, chordModeRef.current);

    if (holdRef.current) {
      const allSustained = notes.every((n) => sustainedNotesRef.current.has(n));
      if (allSustained) {
        for (const n of notes) sustainedNotesRef.current.delete(n);
        releaseNotes(notes);
      } else {
        const newlySustained = notes.filter((n) => !sustainedNotesRef.current.has(n));
        for (const n of newlySustained) sustainedNotesRef.current.add(n);
        acquireNotes(newlySustained);
      }
      return;
    }

    pointerDownRef.current = true;
    if (pointerNotesRef.current.length > 0 && pointerRootRef.current !== midi) {
      releaseNotes(pointerNotesRef.current);
      pointerNotesRef.current = [];
    }
    pointerRootRef.current = midi;
    pointerNotesRef.current = notes;
    acquireNotes(notes);
  };

  const handleKeyPointerEnter = (midi: number) => {
    if (!pointerDownRef.current || holdRef.current) return;
    if (pointerRootRef.current === midi) return;
    if (pointerNotesRef.current.length > 0) {
      releaseNotes(pointerNotesRef.current);
    }
    const notes = expandChord(midi, chordModeRef.current);
    pointerRootRef.current = midi;
    pointerNotesRef.current = notes;
    acquireNotes(notes);
  };

  const isNoteActive = (midi: number) => localActive.has(midi) || (activeNotes?.has(midi) ?? false);
  const whiteCount = whiteKeys.length;
  const qwertyBaseMidi = (octave + 1) * 12;

  const activeNoteLabels = useMemo(() => {
    const merged = new Set<number>(localActive);
    if (activeNotes) {
      for (const n of activeNotes) merged.add(n);
    }
    return Array.from(merged)
      .sort((a, b) => a - b)
      .slice(0, 6)
      .map(midiToName);
  }, [localActive, activeNotes]);

  const getKeyHint = (midi: number): string | null => {
    const offset = midi - qwertyBaseMidi;
    if (offset < 0 || offset > 12) return null;
    return OFFSET_TO_KEY[offset] ?? null;
  };

  return (
    <div
      className="select-none shrink-0"
      style={{
        backgroundColor: "#12141a",
        borderTop: "1px solid #30323b",
      }}
    >
      {/* Keyboard Header Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"
        style={{
          backgroundColor: "#1d1f26",
          borderBottom: "1px solid #0c0d12",
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* Collapse Toggle */}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="sonora-btn"
            style={{
              minHeight: 0,
              height: 22,
              padding: "0 4px",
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
            <span>KEYBOARD</span>
          </button>

          {/* Octave Stepper */}
          <div
            className="inline-flex items-center gap-0.5 rounded px-1"
            style={{
              height: 22,
              backgroundColor: "#121419",
              border: "1px solid #30323b",
            }}
          >
            <button
              type="button"
              aria-label="Octave down"
              onClick={() => setOctave((o) => Math.max(1, o - 1))}
              className="sonora-btn-icon"
              style={{
                minHeight: 0,
                height: 18,
                width: 18,
                padding: 0,
                borderRadius: 3,
                backgroundColor: "transparent",
                color: octave <= 1 ? "#4c5060" : "#afb4c3",
              }}
            >
              <Minus style={{ width: 11, height: 11 }} />
            </button>
            <span
              className="px-1.5 text-[10px] font-mono font-semibold tabular-nums"
              style={{
                color: "#f3f2ff",
                fontFamily: 'ui-monospace, "Liberation Mono", monospace',
              }}
            >
              OCT {octave}
            </span>
            <button
              type="button"
              aria-label="Octave up"
              onClick={() => setOctave((o) => Math.min(6, o + 1))}
              className="sonora-btn-icon"
              style={{
                minHeight: 0,
                height: 18,
                width: 18,
                padding: 0,
                borderRadius: 3,
                backgroundColor: "transparent",
                color: octave >= 6 ? "#4c5060" : "#afb4c3",
              }}
            >
              <Plus style={{ width: 11, height: 11 }} />
            </button>
          </div>

          {/* Chord Quick-Play Helper */}
          <div
            className="inline-flex items-center gap-0.5 rounded p-0.5"
            role="group"
            aria-label="Chord mode"
            style={{
              height: 22,
              backgroundColor: "#121419",
              border: "1px solid #30323b",
            }}
          >
            <Music2
              style={{ width: 11, height: 11, color: "#9196a6", marginLeft: 4, marginRight: 2 }}
              aria-hidden="true"
            />
            {CHORD_MODES.map((cm) => {
              const selected = chordMode === cm.id;
              return (
                <button
                  key={cm.id}
                  type="button"
                  onClick={() => setChordMode(cm.id)}
                  className="sonora-btn"
                  style={{
                    minHeight: 0,
                    height: 18,
                    padding: "0 6px",
                    gap: 0,
                    borderRadius: 3,
                    fontSize: 10,
                    fontWeight: selected ? 650 : 500,
                    backgroundColor: selected
                      ? "color-mix(in srgb, var(--accent, #a18aff) 24%, #1c1e25)"
                      : "transparent",
                    color: selected ? "#f3f2ff" : "#9196a6",
                    boxShadow: selected
                      ? "inset 0 0 0 1px color-mix(in srgb, var(--accent, #a18aff) 48%, transparent)"
                      : "none",
                  }}
                >
                  {cm.label}
                </button>
              );
            })}
          </div>

          {/* Sustain / Hold Toggle */}
          <button
            type="button"
            onClick={toggleHold}
            aria-pressed={hold}
            title="Sustain / Latch played notes or chords"
            className="sonora-btn"
            style={{
              minHeight: 0,
              height: 22,
              padding: "0 8px",
              gap: 4,
              borderRadius: 4,
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: "0.04em",
              backgroundColor: hold ? "rgba(255, 212, 110, 0.16)" : "#121419",
              border: hold ? "1px solid rgba(255, 212, 110, 0.55)" : "1px solid #30323b",
              color: hold ? "#ffd46e" : "#afb4c3",
            }}
          >
            {hold ? (
              <Lock style={{ width: 10, height: 10 }} />
            ) : (
              <Unlock style={{ width: 10, height: 10 }} />
            )}
            <span>Hold</span>
          </button>
        </div>

        {/* Live Active Note Readout + Computer Keyboard Hint */}
        <div className="flex items-center gap-2.5">
          <div
            className="inline-flex items-center gap-1.5 rounded px-2"
            aria-live="polite"
            style={{
              height: 22,
              minWidth: 74,
              justifyContent: "center",
              backgroundColor: "#121419",
              border:
                activeNoteLabels.length > 0
                  ? "1px solid color-mix(in srgb, var(--accent, #a18aff) 48%, transparent)"
                  : "1px solid #262832",
              fontFamily: 'ui-monospace, "Liberation Mono", monospace',
              fontSize: 10,
              fontWeight: 600,
              color: activeNoteLabels.length > 0 ? "var(--accent, #a18aff)" : "#606578",
            }}
          >
            {activeNoteLabels.length > 0 ? activeNoteLabels.join(" · ") : "C2 – C6"}
          </div>

          <span
            className="hidden sm:inline text-[10px] font-mono"
            style={{
              color: "#9196a6",
              fontFamily: 'ui-monospace, "Liberation Mono", monospace',
            }}
          >
            A–K · W E T Y U · Z/X
          </span>
        </div>
      </div>

      {/* 4-Octave Piano Keybed */}
      {!collapsed && (
        <div
          className="relative w-full px-2 pt-1 pb-2 sonora-keybed"
          style={{
            height: "var(--keybed-height, 112px)",
            backgroundColor: "#0d0f14",
          }}
        >
          {/* Keybed outer housing + top velvet felt accent strip */}
          <div
            className="relative flex flex-col h-full w-full overflow-hidden"
            style={{
              borderRadius: "4px 4px 6px 6px",
              border: "1px solid #262832",
              backgroundColor: "#090a0e",
              boxShadow: "inset 0 2px 6px rgba(0, 0, 0, 0.7)",
            }}
          >
            {/* Subtle hardware keybed felt rail */}
            <div
              className="w-full shrink-0"
              style={{
                height: 3,
                background:
                  "linear-gradient(90deg, rgba(161,138,255,0.45) 0%, rgba(255,212,110,0.32) 50%, rgba(161,138,255,0.45) 100%)",
                boxShadow: "0 1px 2px rgba(0, 0, 0, 0.65)",
              }}
            />

            {/* Keys container */}
            <div className="relative flex flex-1 min-h-0 w-full">
              {whiteKeys.map((wk, idx) => {
                const active = isNoteActive(wk.midi);
                const hint = getKeyHint(wk.midi);
                const isLast = idx === whiteCount - 1;
                const inQwertyOctave = wk.midi >= qwertyBaseMidi && wk.midi <= qwertyBaseMidi + 12;

                return (
                  <button
                    key={wk.midi}
                    type="button"
                    aria-label={`Play ${midiToName(wk.midi)}`}
                    onPointerDown={(e) => handleKeyPointerDown(wk.midi, e)}
                    onPointerEnter={() => handleKeyPointerEnter(wk.midi)}
                    className={`sonora-key sonora-key-white${active ? " is-active" : ""}`}
                    style={{
                      position: "relative",
                      flex: "1 1 0%",
                      minWidth: 0,
                      height: "100%",
                      minHeight: 0,
                      padding: "0 0 5px 0",
                      margin: 0,
                      gap: 1,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      borderRadius: "0 0 4px 4px",
                      border: "none",
                      borderRight: isLast ? "none" : "1px solid #161822",
                      background: active
                        ? "linear-gradient(180deg, color-mix(in srgb, var(--accent, #a18aff) 82%, #ffffff) 0%, var(--accent, #a18aff) 60%, color-mix(in srgb, var(--accent, #a18aff) 72%, #12101e) 100%)"
                        : inQwertyOctave
                          ? "linear-gradient(180deg, #e5e8f5 0%, #f7f8fd 16%, #ffffff 74%, #e2e5f2 94%, #cbd0e2 100%)"
                          : "linear-gradient(180deg, #dce0ea 0%, #f1f3f8 16%, #f8f9fc 74%, #dcdfe8 94%, #c4c9d6 100%)",
                      boxShadow: active
                        ? "inset 0 2px 5px rgba(18, 16, 30, 0.35), 0 0 12px color-mix(in srgb, var(--accent, #a18aff) 55%, transparent)"
                        : "inset 0 2px 3px rgba(0, 0, 0, 0.18), inset 0 -2px 0 rgba(0, 0, 0, 0.14)",
                      transform: active ? "translateY(1.5px)" : "translateY(0)",
                      transition: "transform 40ms ease, background 50ms ease, box-shadow 50ms ease",
                      color: active ? "#12101e" : "#444a5c",
                      cursor: "pointer",
                    }}
                  >
                    {hint && (
                      <span
                        className="pointer-events-none leading-none font-mono"
                        style={{
                          fontSize: 8.5,
                          fontWeight: 700,
                          color: active ? "#12101e" : "color-mix(in srgb, var(--accent, #a18aff) 75%, #2b2d3c)",
                          opacity: active ? 0.95 : 0.78,
                          fontFamily: 'ui-monospace, "Liberation Mono", monospace',
                        }}
                      >
                        {hint}
                      </span>
                    )}
                    {wk.label && (
                      <span
                        className="pointer-events-none leading-none font-mono font-semibold"
                        style={{
                          fontSize: 9,
                          color: active ? "#12101e" : "#3a3f50",
                          fontFamily: 'ui-monospace, "Liberation Mono", monospace',
                        }}
                      >
                        {wk.label}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Sculpted Ebony Black Keys Overlay */}
              {blackKeys.map((bk) => {
                const active = isNoteActive(bk.midi);
                const hint = getKeyHint(bk.midi);
                const offset = BLACK_OFFSET_BY_PC[bk.pc] ?? 0.68;
                const widthPct = (0.62 / whiteCount) * 100;
                const leftPct = ((bk.leftIndex + offset) / whiteCount) * 100;

                return (
                  <button
                    key={bk.midi}
                    type="button"
                    aria-label={`Play ${midiToName(bk.midi)}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      handleKeyPointerDown(bk.midi, e);
                    }}
                    onPointerEnter={() => handleKeyPointerEnter(bk.midi)}
                    className={`sonora-key sonora-key-black${active ? " is-active" : ""}`}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      height: "62%",
                      zIndex: 10,
                      minHeight: 0,
                      padding: "0 0 4px 0",
                      margin: 0,
                      gap: 0,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      borderRadius: "0 0 4px 4px",
                      border: active
                        ? "1px solid color-mix(in srgb, var(--accent, #a18aff) 85%, #ffffff)"
                        : "1px solid #08090d",
                      borderTop: "none",
                      background: active
                        ? "linear-gradient(180deg, color-mix(in srgb, var(--accent, #a18aff) 85%, #ffd46e) 0%, var(--accent, #a18aff) 72%, color-mix(in srgb, var(--accent, #a18aff) 65%, #12101e) 100%)"
                        : "linear-gradient(180deg, #323645 0%, #1c1f28 14%, #0f1117 82%, #1d202a 93%, #08090d 100%)",
                      boxShadow: active
                        ? "0 1px 3px rgba(0, 0, 0, 0.5), 0 0 12px color-mix(in srgb, var(--accent, #a18aff) 65%, transparent), inset 0 1px 1px rgba(255, 255, 255, 0.35)"
                        : "0 4px 7px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 1px 0 0 rgba(255, 255, 255, 0.06), inset -1px 0 0 rgba(255, 255, 255, 0.06), inset 0 -4px 0 rgba(0, 0, 0, 0.55)",
                      transform: active ? "translateY(1.5px)" : "translateY(0)",
                      transition: "transform 40ms ease, background 50ms ease, box-shadow 50ms ease",
                      color: active ? "#12101e" : "#888ea2",
                      cursor: "pointer",
                    }}
                  >
                    {hint && (
                      <span
                        className="pointer-events-none leading-none font-mono"
                        style={{
                          fontSize: 8,
                          fontWeight: 700,
                          color: active ? "#12101e" : "#9aa0b4",
                          fontFamily: 'ui-monospace, "Liberation Mono", monospace',
                        }}
                      >
                        {hint}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KeyboardBar;
