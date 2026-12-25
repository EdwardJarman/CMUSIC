import React, { useCallback, useEffect, useRef, useState } from "react";
import { Compass, FolderOpen, Play, Square } from "lucide-react";
import "./sonora.css";
import type { LayoutMode, SampleDef, SonoraView, SynthPatch } from "./types";
import { HOUSE_DEMO_NOTES, SONORA_PRESETS } from "./presets";
import { sonoraEngine, type SynthMeters } from "./synthEngine";
import { SAMPLE_LIBRARY } from "./sampleLibrary";
import { getSamplePeaks, previewSample } from "./sampleSynth";
import { SynthPanel } from "./components/SynthPanel";
import { KeyboardBar } from "./components/KeyboardBar";
import { BottomMixer } from "./components/BottomMixer";
import { SonoraBrowser } from "./components/SonoraBrowser";
import { OnboardingTour } from "./components/OnboardingTour";
import { StepsView } from "./views/StepsView";
import { AudioView } from "./views/AudioView";
import { RackView } from "./views/RackView";
import {
  SonoraArrangementView,
  SonoraMixerView,
  SonoraPianoRollView,
} from "./views/SonoraDawViews";

export interface SonoraWorkspaceProps {
  onSwitchLayout?: (mode: LayoutMode) => void;
  embedded?: boolean;
  bpm?: number;
  onBpmChange?: (bpm: number) => void;
  browserOpen?: boolean;
  onToggleBrowser?: () => void;
  onAddSampleToStudio?: (sample: SampleDef) => void;
}

const VIEW_TABS: { id: SonoraView; label: string }[] = [
  { id: "instrument", label: "Synth" },
  { id: "steps", label: "Beat Maker" },
  { id: "piano-roll", label: "Piano Roll" },
  { id: "arrangement", label: "Arrangement" },
  { id: "audio", label: "Audio" },
  { id: "mixer", label: "Mixer" },
  { id: "rack", label: "Rack" },
];

const STEP_SAMPLE_MAP: Record<string, string> = {
  "Deep Kick": "kick-house-thump",
  "Studio Clap": "clap-909-layered",
  "Closed Hat": "hat-909-closed",
  "Open Hat": "hat-909-open",
};

function linearToDb(v: number): number {
  if (v <= 0.001) return -60;
  return Math.max(-60, Math.min(12, 20 * Math.log10(v)));
}

export const SonoraWorkspace: React.FC<SonoraWorkspaceProps> = ({
  bpm: externalBpm,
  onBpmChange,
  browserOpen,
  onToggleBrowser,
  onAddSampleToStudio,
}) => {
  const [activeView, setActiveView] = useState<SonoraView>("instrument");
  const [patch, setPatch] = useState<SynthPatch>(() => SONORA_PRESETS[0]);
  const [internalBpm, setInternalBpm] = useState<number>(externalBpm ?? 124);
  const [browserCollapsed, setBrowserCollapsed] = useState<boolean>(false);
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(
    SAMPLE_LIBRARY[0]?.id ?? null,
  );
  const [beatLoadRequest, setBeatLoadRequest] = useState<{
    sample: SampleDef;
    seq: number;
  } | null>(null);
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [demoPlaying, setDemoPlaying] = useState<boolean>(false);
  const [demoActiveNotes, setDemoActiveNotes] = useState<Set<number>>(
    () => new Set(),
  );
  const [toast, setToast] = useState<string>("");

  const [synthVol, setSynthVol] = useState<number>(0.78);
  const [synthPan, setSynthPan] = useState<number>(0);
  const [masterVol, setMasterVol] = useState<number>(0.88);
  const [meters, setMeters] = useState<SynthMeters>({
    synthPeak: 0,
    masterPeak: 0,
    limiting: false,
    activeVoices: 0,
    running: false,
  });

  const bpm = externalBpm ?? internalBpm;
  const isLandscapePhone =
    typeof window !== "undefined" &&
    window.matchMedia("(orientation: landscape) and (max-height: 520px)").matches;
  const isBrowserCollapsed =
    browserOpen !== undefined ? !browserOpen : browserCollapsed;

  const handleToggleBrowser = useCallback(() => {
    if (onToggleBrowser) {
      onToggleBrowser();
    } else {
      setBrowserCollapsed((c) => !c);
    }
  }, [onToggleBrowser]);

  const handleBpmChange = useCallback(
    (nextBpm: number) => {
      const clamped = Math.max(40, Math.min(260, Math.round(nextBpm)));
      setInternalBpm(clamped);
      onBpmChange?.(clamped);
    },
    [onBpmChange],
  );

  const demoTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 2800);
  }, []);

  useEffect(() => {
    sonoraEngine.setPatch(patch);
  }, [patch]);

  useEffect(() => {
    sonoraEngine.setSynthVolume(linearToDb(synthVol));
  }, [synthVol]);

  useEffect(() => {
    sonoraEngine.setSynthPan(synthPan);
  }, [synthPan]);

  useEffect(() => {
    sonoraEngine.setMasterVolume(linearToDb(masterVol));
  }, [masterVol]);

  useEffect(() => {
    let rafId = 0;
    const poll = () => {
      const m = sonoraEngine.getMeters();
      setMeters((prev) => {
        if (
          Math.abs(prev.synthPeak - m.synthPeak) < 0.004 &&
          Math.abs(prev.masterPeak - m.masterPeak) < 0.004 &&
          prev.limiting === m.limiting &&
          prev.activeVoices === m.activeVoices &&
          prev.running === m.running
        ) {
          return prev;
        }
        return m;
      });
      rafId = requestAnimationFrame(poll);
    };
    rafId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const stopHouseDemo = useCallback(() => {
    for (const t of demoTimersRef.current) clearTimeout(t);
    demoTimersRef.current = [];
    sonoraEngine.allNotesOff();
    setDemoActiveNotes(new Set());
    setDemoPlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      stopHouseDemo();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [stopHouseDemo]);

  const handleLoadHouseDemo = useCallback(() => {
    if (demoPlaying) {
      stopHouseDemo();
      showToast("House Demo stopped");
      return;
    }

    sonoraEngine.init();
    const demoPreset =
      SONORA_PRESETS.find((p) => p.category === "KEYS" || p.category === "PLUCK") ??
      SONORA_PRESETS[0];
    setPatch(demoPreset);
    sonoraEngine.setPatch(demoPreset);
    setDemoPlaying(true);
    showToast(`Playing House Demo · ${demoPreset.name}`);

    const beatMs = (60 / Math.max(60, bpm)) * 1000;
    let maxEndMs = 0;

    for (const note of HOUSE_DEMO_NOTES) {
      const startMs = Math.round(note.startBeat * beatMs);
      const endMs = Math.round((note.startBeat + note.durationBeats) * beatMs);
      if (endMs > maxEndMs) maxEndMs = endMs;

      demoTimersRef.current.push(
        setTimeout(() => {
          sonoraEngine.noteOn(note.midi, note.velocity);
          setDemoActiveNotes((prev) => {
            const next = new Set(prev);
            next.add(note.midi);
            return next;
          });
        }, startMs),
      );
      demoTimersRef.current.push(
        setTimeout(() => {
          sonoraEngine.noteOff(note.midi);
          setDemoActiveNotes((prev) => {
            if (!prev.has(note.midi)) return prev;
            const next = new Set(prev);
            next.delete(note.midi);
            return next;
          });
        }, endMs),
      );
    }

    demoTimersRef.current.push(
      setTimeout(() => {
        setDemoActiveNotes(new Set());
        setDemoPlaying(false);
        demoTimersRef.current = [];
      }, maxEndMs + 350),
    );
  }, [bpm, demoPlaying, showToast, stopHouseDemo]);

  const handleNoteOn = useCallback((midi: number) => {
    sonoraEngine.noteOn(midi, 0.85);
  }, []);

  const handleNoteOff = useCallback((midi: number) => {
    sonoraEngine.noteOff(midi);
  }, []);

  const triggerShortNote = useCallback((midi: number, velocity = 0.82) => {
    sonoraEngine.noteOn(midi, velocity);
    window.setTimeout(() => sonoraEngine.noteOff(midi), 180);
  }, []);

  const handleTriggerStepSample = useCallback((sampleId: string) => {
    const mapped = STEP_SAMPLE_MAP[sampleId] ?? sampleId;
    const exists = SAMPLE_LIBRARY.some((s) => s.id === mapped);
    previewSample(exists ? mapped : SAMPLE_LIBRARY[0].id, 0.85);
  }, []);

  const handleLoadSampleToBeatMaker = useCallback(
    (s: SampleDef) => {
      setBeatLoadRequest((prev) => ({ sample: s, seq: (prev?.seq ?? 0) + 1 }));
      setActiveView("steps");
      showToast(`Loaded "${s.name}" into Beat Maker`);
    },
    [showToast],
  );

  const handleAddSampleFromBrowser = useCallback(
    (s: SampleDef) => {
      if (onAddSampleToStudio) {
        onAddSampleToStudio(s);
        showToast(`Added "${s.name}" to Studio timeline`);
      } else {
        setSelectedSampleId(s.id);
        setActiveView("audio");
        showToast(`Loaded "${s.name}" in Audio Editor`);
      }
    },
    [onAddSampleToStudio, showToast],
  );

  const handleAddSampleFromAudioView = useCallback(
    (s: SampleDef) => {
      if (onAddSampleToStudio) {
        onAddSampleToStudio(s);
        showToast(`Sent "${s.name}" to Studio timeline`);
      }
    },
    [onAddSampleToStudio, showToast],
  );

  const handleSelectPreset = useCallback((p: SynthPatch) => {
    setPatch(p);
    sonoraEngine.setPatch(p);
  }, []);

  const handlePreviewPreset = useCallback((p: SynthPatch) => {
    setPatch(p);
    sonoraEngine.previewPatch(p);
  }, []);

  return (
    <div className="sonora-root">
      {/* Embedded 41px Sub-Bar directly beneath the permanent SONARA top header */}
      <div className="sonora-subbar" role="region" aria-label="Synth and Beats Navigation">
        {/* Left: 7 Sub-View Tabs */}
        <div
          className="sonora-subbar-tabs"
          role="tablist"
          aria-label="Synth and Beats Views"
        >
          {VIEW_TABS.map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveView(tab.id)}
                className={active ? "sonora-tab is-active" : "sonora-tab"}
                style={
                  active
                    ? {
                        background: "var(--accent, #a18aff)",
                        color: "#12101e",
                        fontWeight: 680,
                      }
                    : {
                        color: "#afb4c3",
                      }
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Right: Preset Readout, BPM Sync, House Demo, Tour */}
        <div className="flex shrink-0 items-center gap-2">
          <div
            className="hidden lg:inline-flex items-center gap-2 rounded-md px-2.5"
            style={{
              height: 26,
              background: "#12141a",
              border: "1px solid #30323b",
              fontSize: 11,
              color: "#dce0ea",
            }}
            title="Current Poly Synth Preset"
          >
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{
                background:
                  meters.activeVoices > 0
                    ? "#58e8a3"
                    : "var(--accent, #a18aff)",
                boxShadow:
                  meters.activeVoices > 0
                    ? "0 0 8px rgba(88, 232, 163, 0.85)"
                    : "0 0 6px color-mix(in srgb, var(--accent, #a18aff) 70%, transparent)",
              }}
            />
            <span className="max-w-[148px] truncate font-medium">
              {patch.name}
            </span>
            <span
              className="font-mono text-[10px]"
              style={{ color: "#9196a6" }}
            >
              {meters.activeVoices}/8
            </span>
          </div>

          <div
            className="hidden md:inline-flex items-center gap-1 rounded-md px-2 font-mono text-[11px]"
            style={{
              height: 26,
              background: "#12141a",
              border: "1px solid #30323b",
              color: "#dce0ea",
            }}
            title="Synced with SONARA Project BPM"
          >
            <span style={{ color: "var(--accent, #a18aff)", fontWeight: 650 }}>
              {Math.round(bpm)}
            </span>
            <span style={{ color: "#9196a6", fontSize: 10 }}>BPM</span>
          </div>

          <button
            type="button"
            onClick={handleToggleBrowser}
            className="sonora-btn sonora-mobile-samples"
            title="Open sample browser"
          >
            <FolderOpen style={{ width: 12, height: 12, color: "var(--accent, #a18aff)" }} />
            <span>Samples</span>
          </button>

          <button
            type="button"
            onClick={handleLoadHouseDemo}
            className={demoPlaying ? "sonora-btn is-active" : "sonora-btn"}
            style={
              demoPlaying
                ? {
                    background: "color-mix(in srgb, #58e8a3 18%, #1c1e25)",
                    borderColor: "#58e8a3",
                    color: "#58e8a3",
                  }
                : undefined
            }
            title="Play or stop the SONARA House Demo"
          >
            {demoPlaying ? (
              <Square style={{ width: 11, height: 11 }} className="fill-current" />
            ) : (
              <Play style={{ width: 11, height: 11 }} className="fill-current" />
            )}
            <span>{demoPlaying ? "Stop Demo" : "House Demo"}</span>
          </button>

          <button
            type="button"
            onClick={() => setTourOpen(true)}
            className="sonora-btn"
            title="Open guided tour"
          >
            <Compass style={{ width: 12, height: 12, color: "var(--accent, #a18aff)" }} />
            <span>Tour</span>
          </button>
        </div>
      </div>

      {/* Main Content Area: Left Browser + Center Active Stage (no nested <main>) */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <SonoraBrowser
          presets={SONORA_PRESETS}
          selectedPresetId={patch.id}
          onSelectPreset={handleSelectPreset}
          onPreviewPreset={handlePreviewPreset}
          samples={SAMPLE_LIBRARY}
          onPreviewSample={(id) => previewSample(id, 0.85)}
          onAddSampleToProject={handleAddSampleFromBrowser}
          onLoadSampleToBeatMaker={handleLoadSampleToBeatMaker}
          onStartTour={() => setTourOpen(true)}
          onLoadHouseDemo={handleLoadHouseDemo}
          collapsed={isBrowserCollapsed}
          onToggleCollapse={handleToggleBrowser}
        />

        <div className="sonora-stage" role="region" aria-label="Synth and Beats Stage">
          {activeView === "instrument" && (
            <div className="p-3.5">
              <SynthPanel
                patch={patch}
                onChange={setPatch}
                activeVoices={meters.activeVoices}
                presets={SONORA_PRESETS}
                onSelectPreset={handleSelectPreset}
              />
            </div>
          )}

          {activeView === "piano-roll" && (
            <SonoraPianoRollView bpm={bpm} onTriggerNote={triggerShortNote} />
          )}

          {activeView === "steps" && (
            <StepsView
              bpm={bpm}
              onBpmChange={handleBpmChange}
              onTriggerSample={handleTriggerStepSample}
              onTriggerNote={triggerShortNote}
              samples={SAMPLE_LIBRARY}
              incomingSample={beatLoadRequest}
            />
          )}

          {activeView === "arrangement" && <SonoraArrangementView bpm={bpm} />}

          {activeView === "audio" && (
            <AudioView
              samples={SAMPLE_LIBRARY}
              selectedSampleId={selectedSampleId}
              onSelectSample={setSelectedSampleId}
              getPeaks={(id) => getSamplePeaks(id, 96)}
              onPlaySample={(id, opts) => {
                const vol =
                  opts?.gain !== undefined
                    ? Math.max(0.05, Math.min(1.5, opts.gain))
                    : 0.85;
                previewSample(id, vol);
              }}
              onAddSampleToStudio={
                onAddSampleToStudio ? handleAddSampleFromAudioView : undefined
              }
            />
          )}

          {activeView === "mixer" && <SonoraMixerView />}

          {activeView === "rack" && <RackView />}

          {toast && (
            <div
              className="pointer-events-none fixed bottom-24 right-5 z-40 rounded-lg px-3.5 py-2 text-xs font-medium shadow-xl backdrop-blur"
              style={{
                background: "rgba(28, 30, 37, 0.96)",
                border: "1px solid color-mix(in srgb, var(--accent, #a18aff) 55%, #30323b)",
                color: "#f3f2ff",
              }}
            >
              {toast}
            </div>
          )}
        </div>
      </div>

      {/* Collapsible 4-Octave Studio Piano Keyboard */}
      <KeyboardBar
        onNoteOn={handleNoteOn}
        onNoteOff={handleNoteOff}
        activeNotes={demoActiveNotes}
        defaultCollapsed={isLandscapePhone}
      />

      {/* Bottom Synth & Master Mixer Strip */}
      <BottomMixer
        compact={isLandscapePhone}
        synthVol={synthVol}
        synthPan={synthPan}
        masterVol={masterVol}
        onSynthVol={setSynthVol}
        onSynthPan={setSynthPan}
        onMasterVol={setMasterVol}
        meters={{
          synthPeak: meters.synthPeak,
          masterPeak: meters.masterPeak,
          limiting: meters.limiting,
          running: meters.running,
        }}
        defaultCollapsed={isLandscapePhone}

    />

      {/* Interactive Onboarding Tour */}
      <OnboardingTour
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onComplete={() => setTourOpen(false)}
      />
    </div>
  );
};

export default SonoraWorkspace;
