import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  AudioWaveform,
  FolderSearch,
  Sliders,
  Sparkles,
  Waves,
  X,
} from "lucide-react";

export interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
  onComplete?: () => void;
}

interface TourStep {
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  icon: React.ReactNode;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: "Browser & Synth Presets",
    subtitle: "Step 1 of 4 · Find sounds fast",
    description:
      "Use the left Browser panel to explore categorized SONARA synth presets (Lead, Bass, Pad, Pluck, Keys, FX, Arp), audition sounds with one click, and star favorites for instant recall.",
    highlights: [
      "Search across presets, 82 samples, studio devices, and starter templates",
      "Favorite stars persist automatically across sessions",
      "Launch the House Demo anytime to hear a full groove immediately",
    ],
    icon: (
      <FolderSearch
        style={{ width: 20, height: 20, color: "var(--accent, #a18aff)" }}
      />
    ),
  },
  {
    title: "SONARA 2-OSC Poly Synth",
    subtitle: "Step 2 of 4 · Sculpt your tone",
    description:
      "Craft expressive leads, sub-heavy basses, and lush pads with SONARA's 8-voice polyphonic engine — featuring dual oscillators, sub and noise layers, a resonant multimode filter, dual ADSR envelopes, and dual LFO routing.",
    highlights: [
      "5 oscillator waveforms with octave, semitone, detune, and PWM",
      "12/24 dB resonant filter with drive and envelope modulation",
      "Low-latency 8-voice polyphonic engine built for live playing",
    ],
    icon: (
      <Waves
        style={{ width: 20, height: 20, color: "var(--accent, #a18aff)" }}
      />
    ),
  },
  {
    title: "82-Sample Studio Library",
    subtitle: "Step 3 of 4 · Instant audition & routing",
    description:
      "Explore 82 studio-ready kicks, snares, hi-hats, 808s, synth chords, vocals, foley, and loops across 10 categories — accessible both here and in the SONARA Studio Browser.",
    highlights: [
      "One-click audition with crisp BPM, key, and duration badges",
      "Send any sample straight to Beat Maker or drop onto the Studio timeline",
      "Filter by category, search by tags, and star your go-to sounds",
    ],
    icon: (
      <AudioWaveform
        style={{ width: 20, height: 20, color: "var(--accent, #a18aff)" }}
      />
    ),
  },
  {
    title: "Keyboard, Beat Maker & Top-Bar Switch",
    subtitle: "Step 4 of 4 · Play, sequence, and switch views",
    description:
      "Play live melodies on the 4-octave keyboard or computer keys, program beats on the 8-pad sequencer, and switch between Studio and Synth & Beats anytime right in the SONARA top bar.",
    highlights: [
      "Play live notes with the 4-octave piano keyboard or QWERTY keys",
      "Program drums with 8 playable pads, genre presets, and swing",
      "Toggle Studio and Synth & Beats in the SONARA top bar without losing your work",
    ],
    icon: (
      <Sliders
        style={{ width: 20, height: 20, color: "var(--accent, #a18aff)" }}
      />
    ),
  },
];

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  open,
  onClose,
  onComplete,
}) => {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const step = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const handleFinish = () => {
    onComplete?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ background: "rgba(9, 10, 14, 0.76)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sonara-tour-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl"
        style={{
          background: "#20222b",
          border: "1px solid #30323b",
          color: "#dce0ea",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.6)",
        }}
      >
        {/* Top bar */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{
            background: "#1c1e25",
            borderBottom: "1px solid #30323b",
          }}
        >
          <div
            className="flex items-center gap-2 text-xs font-semibold tracking-wider uppercase"
            style={{ color: "var(--accent, #a18aff)" }}
          >
            <Sparkles style={{ width: 14, height: 14 }} />
            <span>SONARA Quick Tour</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tour"
            className="sonora-btn-icon rounded-md"
            style={{
              width: 28,
              height: 28,
              minHeight: 28,
              padding: 0,
              color: "#afb4c3",
            }}
          >
            <X style={{ width: 16, height: 16 }} />
          </button>
        </div>

        {/* Step body */}
        <div className="px-6 py-5">
          <div className="flex items-start gap-3.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
              style={{
                background:
                  "color-mix(in srgb, var(--accent, #a18aff) 14%, #14161c)",
                border:
                  "1px solid color-mix(in srgb, var(--accent, #a18aff) 38%, transparent)",
              }}
            >
              {step.icon}
            </div>
            <div>
              <div
                className="text-[11px] font-medium"
                style={{ color: "var(--accent, #a18aff)" }}
              >
                {step.subtitle}
              </div>
              <h2
                id="sonara-tour-title"
                className="mt-0.5 text-lg font-semibold"
                style={{ color: "#f3f2ff" }}
              >
                {step.title}
              </h2>
            </div>
          </div>

          <p
            className="mt-4 text-sm leading-relaxed"
            style={{ color: "#cfd3e0" }}
          >
            {step.description}
          </p>

          <ul
            className="mt-4 space-y-2 rounded-lg p-3.5 text-xs"
            style={{
              background: "#14161c",
              border: "1px solid #2b2e38",
              color: "#dce0ea",
            }}
          >
            {step.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: "var(--accent, #a18aff)" }}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{
            background: "#17181e",
            borderTop: "1px solid #2b2e38",
          }}
        >
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => {
              const active = idx === stepIndex;
              return (
                <button
                  key={s.title}
                  type="button"
                  aria-label={`Go to step ${idx + 1}`}
                  onClick={() => setStepIndex(idx)}
                  className="sonora-btn-icon transition-all"
                  style={{
                    width: active ? 24 : 8,
                    height: 8,
                    minHeight: 8,
                    padding: 0,
                    borderRadius: 9999,
                    background: active ? "var(--accent, #a18aff)" : "#3a3e4c",
                  }}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="sonora-btn sonora-btn-ghost"
              style={{
                color: "#aeb3c1",
                fontSize: 12,
                fontWeight: 500,
                minHeight: 30,
                height: 30,
                padding: "0 10px",
                borderRadius: 5,
              }}
            >
              Skip
            </button>
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="sonora-btn sonora-btn-ghost"
                style={{
                  background: "#252833",
                  border: "1px solid #383b45",
                  color: "#e6e9f2",
                  fontSize: 12,
                  fontWeight: 550,
                  minHeight: 30,
                  height: 30,
                  padding: "0 12px",
                  borderRadius: 5,
                  gap: 5,
                }}
              >
                <ArrowLeft style={{ width: 14, height: 14 }} />
                Back
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={handleFinish}
                className="sonora-btn sonora-btn-primary"
                style={{
                  background: "var(--accent, #a18aff)",
                  color: "#12101e",
                  fontSize: 12,
                  fontWeight: 650,
                  minHeight: 30,
                  height: 30,
                  padding: "0 14px",
                  borderRadius: 5,
                }}
              >
                Start making music
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1))
                }
                className="sonora-btn sonora-btn-primary"
                style={{
                  background: "var(--accent, #a18aff)",
                  color: "#12101e",
                  fontSize: 12,
                  fontWeight: 650,
                  minHeight: 30,
                  height: 30,
                  padding: "0 14px",
                  borderRadius: 5,
                  gap: 5,
                }}
              >
                Next
                <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingTour;
