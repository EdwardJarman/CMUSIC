import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Disc3,
  Drum,
  FolderOpen,
  Music2,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { SAMPLE_CATEGORIES } from "../sampleLibrary";
import type { SampleCategory, SampleDef, SynthPatch } from "../types";

export interface SonoraBrowserProps {
  presets: SynthPatch[];
  selectedPresetId: string;
  onSelectPreset: (p: SynthPatch) => void;
  onPreviewPreset: (p: SynthPatch) => void;
  samples: SampleDef[];
  onPreviewSample: (id: string) => void;
  onAddSampleToProject?: (s: SampleDef) => void;
  onLoadSampleToBeatMaker?: (s: SampleDef) => void;
  onStartTour: () => void;
  onLoadHouseDemo: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

type BrowserTab = "presets" | "samples" | "devices" | "projects";

const PRESET_CATEGORIES: SynthPatch["category"][] = [
  "LEAD",
  "BASS",
  "PAD",
  "PLUCK",
  "KEYS",
  "FX",
  "ARP",
];

interface DeviceItem {
  id: string;
  name: string;
  kind: string;
  description: string;
}

const SONARA_DEVICES: DeviceItem[] = [
  {
    id: "sonora-synth",
    name: "SONARA Synth",
    kind: "Instrument",
    description: "Dual-oscillator 8-voice polyphonic synth with multimode filter, ADSR & dual LFOs",
  },
  {
    id: "3-band-eq",
    name: "3-Band EQ",
    kind: "EQ",
    description: "Low, mid, and high shelf/bell tone shaper for every channel",
  },
  {
    id: "stereo-chorus",
    name: "Stereo Chorus",
    kind: "Modulation",
    description: "Lush dual-voice stereo widener for synths, keys, and pads",
  },
  {
    id: "ping-pong-delay",
    name: "Ping-Pong Delay",
    kind: "Delay",
    description: "Tempo-synced stereo echo with feedback and high-cut damping",
  },
  {
    id: "lush-reverb",
    name: "Lush Reverb",
    kind: "Space",
    description: "Algorithmic hall and ambient tail for depth and atmosphere",
  },
  {
    id: "master-limiter",
    name: "Master Limiter",
    kind: "Dynamics",
    description: "Transparent peak ceiling and loudness maximizer on the master bus",
  },
];

interface ProjectTemplate {
  id: string;
  name: string;
  bpm: number;
  musicalKey: string;
  description: string;
  isHouseDemo?: boolean;
}

const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: "house-demo",
    name: "House Demo",
    bpm: 124,
    musicalKey: "Am",
    description: "Four-on-the-floor groove with rolling bass, chords, and crisp hats",
    isHouseDemo: true,
  },
  {
    id: "techno-sketch",
    name: "Techno Sketch",
    bpm: 132,
    musicalKey: "Fm",
    description: "Driving warehouse kick, hypnotic acid bassline, and dark percussion",
  },
  {
    id: "lofi-beat",
    name: "Lo-Fi Beat",
    bpm: 84,
    musicalKey: "Cmaj7",
    description: "Dusty swung drums, warm electric keys, and mellow tape atmosphere",
  },
  {
    id: "blank-sonara",
    name: "Blank SONARA Project",
    bpm: 120,
    musicalKey: "C",
    description: "Clean empty session with SONARA Synth initialized and ready",
  },
];

const FAV_PRESETS_KEY = "sonora:browser:favPresets";
const FAV_SAMPLES_KEY = "sonora:browser:favSamples";
const WELCOME_DISMISSED_KEY = "sonora:browser:welcomeDismissed";

function readStoredSet(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === "string"));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function writeStoredSet(key: string, set: Set<string>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {
    // ignore storage errors
  }
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0.0s";
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  return `${Math.round(seconds)}s`;
}

export const SonoraBrowser: React.FC<SonoraBrowserProps> = ({
  presets,
  selectedPresetId,
  onSelectPreset,
  onPreviewPreset,
  samples,
  onPreviewSample,
  onAddSampleToProject,
  onLoadSampleToBeatMaker,
  onStartTour,
  onLoadHouseDemo,
  collapsed = false,
  onToggleCollapse,
}) => {
  const [activeTab, setActiveTab] = useState<BrowserTab>("presets");
  const [query, setQuery] = useState("");
  const [selectedSampleCat, setSelectedSampleCat] = useState<
    SampleCategory | "All" | "Favorites"
  >("All");
  const [showFavPresetsOnly, setShowFavPresetsOnly] = useState(false);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [favPresets, setFavPresets] = useState<Set<string>>(() =>
    readStoredSet(FAV_PRESETS_KEY),
  );
  const [favSamples, setFavSamples] = useState<Set<string>>(() =>
    readStoredSet(FAV_SAMPLES_KEY),
  );
  const [welcomeDismissed, setWelcomeDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(WELCOME_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [activeTemplateNotice, setActiveTemplateNotice] = useState<string | null>(null);
  const [auditioningId, setAuditioningId] = useState<string | null>(null);
  const [loadedBeatId, setLoadedBeatId] = useState<string | null>(null);
  const [sampleNotice, setSampleNotice] = useState<string | null>(null);

  const auditionTimerRef = useRef<number | null>(null);
  const beatNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (auditionTimerRef.current !== null) clearTimeout(auditionTimerRef.current);
      if (beatNoticeTimerRef.current !== null) clearTimeout(beatNoticeTimerRef.current);
    };
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const handleAuditionSample = (sample: SampleDef) => {
    onPreviewSample(sample.id);
    setAuditioningId(sample.id);
    if (auditionTimerRef.current !== null) clearTimeout(auditionTimerRef.current);
    auditionTimerRef.current = window.setTimeout(
      () => setAuditioningId((cur) => (cur === sample.id ? null : cur)),
      Math.min(1800, Math.max(260, Math.round(sample.duration * 1000))),
    );
  };

  const handleLoadToBeatMaker = (sample: SampleDef) => {
    if (onLoadSampleToBeatMaker) {
      onLoadSampleToBeatMaker(sample);
    } else {
      onPreviewSample(sample.id);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("sonora:load-beat-sample", { detail: sample }),
        );
      }
    }
    setLoadedBeatId(sample.id);
    setSampleNotice(`Loaded "${sample.name}" to Beat Maker`);
    if (beatNoticeTimerRef.current !== null) clearTimeout(beatNoticeTimerRef.current);
    beatNoticeTimerRef.current = window.setTimeout(() => {
      setLoadedBeatId((cur) => (cur === sample.id ? null : cur));
      setSampleNotice(null);
    }, 1800);
  };

  const toggleFavPreset = (id: string) => {
    setFavPresets((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeStoredSet(FAV_PRESETS_KEY, next);
      return next;
    });
  };

  const toggleFavSample = (id: string) => {
    setFavSamples((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeStoredSet(FAV_SAMPLES_KEY, next);
      return next;
    });
  };

  const dismissWelcome = () => {
    setWelcomeDismissed(true);
    try {
      window.localStorage.setItem(WELCOME_DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  const toggleCategory = (cat: string) => {
    setCollapsedCats((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const groupedPresets = useMemo(() => {
    const groups = new Map<SynthPatch["category"], SynthPatch[]>();
    for (const cat of PRESET_CATEGORIES) {
      groups.set(cat, []);
    }
    for (const preset of presets) {
      if (showFavPresetsOnly && !favPresets.has(preset.id)) continue;
      if (
        normalizedQuery &&
        !preset.name.toLowerCase().includes(normalizedQuery) &&
        !preset.category.toLowerCase().includes(normalizedQuery)
      ) {
        continue;
      }
      const list = groups.get(preset.category);
      if (list) list.push(preset);
      else groups.set(preset.category, [preset]);
    }
    return groups;
  }, [presets, normalizedQuery, showFavPresetsOnly, favPresets]);

  const filteredSamples = useMemo(() => {
    return samples.filter((s) => {
      if (selectedSampleCat === "Favorites" && !favSamples.has(s.id)) return false;
      if (
        selectedSampleCat !== "All" &&
        selectedSampleCat !== "Favorites" &&
        s.category !== selectedSampleCat
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      const inName = s.name.toLowerCase().includes(normalizedQuery);
      const inCat = s.category.toLowerCase().includes(normalizedQuery);
      const inKey = s.key ? s.key.toLowerCase().includes(normalizedQuery) : false;
      const inBpm = s.bpm !== undefined ? `${s.bpm} bpm`.includes(normalizedQuery) : false;
      const inTags = s.tags.some((t) => t.toLowerCase().includes(normalizedQuery));
      return inName || inCat || inKey || inBpm || inTags;
    });
  }, [samples, selectedSampleCat, favSamples, normalizedQuery]);

  const filteredDevices = useMemo(() => {
    if (!normalizedQuery) return SONARA_DEVICES;
    return SONARA_DEVICES.filter(
      (d) =>
        d.name.toLowerCase().includes(normalizedQuery) ||
        d.kind.toLowerCase().includes(normalizedQuery) ||
        d.description.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const filteredProjects = useMemo(() => {
    if (!normalizedQuery) return PROJECT_TEMPLATES;
    return PROJECT_TEMPLATES.filter(
      (p) =>
        p.name.toLowerCase().includes(normalizedQuery) ||
        p.description.toLowerCase().includes(normalizedQuery) ||
        p.musicalKey.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  if (collapsed) {
    return (
      <div
        role="complementary"
        aria-label="Synth & Beats Browser"
        className="sonora-sidebar sonora-browser is-collapsed flex h-full shrink-0 flex-col items-center py-2.5 select-none"
        style={{
          width: 40,
          flex: "0 0 40px",
          background: "#191b22",
          borderRight: "1px solid #0b0c10",
          boxShadow: "inset -1px 0 #262832",
          color: "#dce0ea",
        }}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand Browser"
          className="sonora-btn-icon rounded transition"
          style={{
            width: 26,
            height: 26,
            minHeight: 26,
            padding: 0,
            color: "#afb4c3",
          }}
        >
          <PanelLeftOpen style={{ width: 15, height: 15 }} />
        </button>
        <div
          className="mt-4 text-[10px] font-semibold tracking-[0.2em] uppercase"
          style={{
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            color: "#7f8599",
          }}
        >
          BROWSER
        </div>
      </div>
    );
  }

  return (
    <div
      role="complementary"
      aria-label="Synth & Beats Browser"
      className="sonora-sidebar sonora-browser flex h-full shrink-0 flex-col select-none"
      style={{
        width: 272,
        flex: "0 0 272px",
        minHeight: 0,
        background: "#191b22",
        borderRight: "1px solid #0b0c10",
        boxShadow: "inset -1px 0 #262832",
        color: "#dce0ea",
      }}
    >
      {/* Header bar matching SONARA .bar */}
      <div
        className="flex shrink-0 items-center justify-between px-3.5"
        style={{
          height: 41,
          minHeight: 41,
          background: "#1d1f26",
          borderBottom: "1px solid #0c0d12",
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="text-[11px] font-semibold tracking-[0.14em] uppercase"
            style={{ color: "#e6e9f2" }}
          >
            Browser
          </span>
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[10px]"
            style={{
              background: "#14161c",
              border: "1px solid #2b2e38",
              color: "#9196a6",
            }}
          >
            {activeTab === "presets"
              ? presets.length
              : activeTab === "samples"
                ? samples.length
                : activeTab === "devices"
                  ? SONARA_DEVICES.length
                  : PROJECT_TEMPLATES.length}
          </span>
        </div>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse Browser"
            className="sonora-btn-icon rounded transition"
            style={{
              width: 26,
              height: 26,
              minHeight: 26,
              padding: 0,
              color: "#afb4c3",
            }}
          >
            <PanelLeftClose style={{ width: 15, height: 15 }} />
          </button>
        )}
      </div>

      {/* Search */}
      <div className="shrink-0 px-3 pt-2.5 pb-2">
        <div
          className="relative flex items-center rounded-[5px] transition"
          style={{
            background: "#12141a",
            border: "1px solid #30323b",
            minHeight: 31,
          }}
        >
          <Search
            className="pointer-events-none absolute left-2.5"
            style={{ width: 13, height: 13, color: "#828899" }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search presets, samples, devices..."
            className="w-full bg-transparent py-1.5 pr-7 pl-8 text-xs outline-none"
            style={{ color: "#f3f2ff" }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="sonora-btn-icon absolute right-1.5 rounded"
              style={{
                width: 20,
                height: 20,
                minHeight: 20,
                padding: 0,
                color: "#9196a6",
              }}
            >
              <X style={{ width: 12, height: 12 }} />
            </button>
          )}
        </div>
      </div>

      {/* Tabs (div with role="tablist", never bare <nav>) */}
      <div
        role="tablist"
        aria-label="Browser Categories"
        className="grid shrink-0 grid-cols-4 px-2 text-[11px]"
        style={{ borderBottom: "1px solid #262832" }}
      >
        {(
          [
            ["presets", "Presets"],
            ["samples", "Samples"],
            ["devices", "Devices"],
            ["projects", "Projects"],
          ] as [BrowserTab, string][]
        ).map(([tabKey, label]) => {
          const active = activeTab === tabKey;
          return (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tabKey)}
              className={`sonora-tab ${active ? "is-active" : ""}`}
              style={{
                minHeight: 31,
                height: 31,
                padding: "0 4px",
                borderRadius: 0,
                background: "transparent",
                borderBottom: active
                  ? "2px solid var(--accent, #a18aff)"
                  : "2px solid transparent",
                color: active ? "var(--accent, #a18aff)" : "#9196a6",
                fontWeight: active ? 600 : 500,
                fontSize: 11,
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Dismissible New here? card */}
      {!welcomeDismissed && (
        <div
          className="mx-2.5 mt-2.5 shrink-0 rounded-lg p-2.5"
          style={{
            background:
              "linear-gradient(180deg, color-mix(in srgb, var(--accent, #a18aff) 12%, #1c1e25), #1c1e25)",
            border:
              "1px solid color-mix(in srgb, var(--accent, #a18aff) 38%, #30323b)",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div
              className="flex items-center gap-1.5 text-xs font-semibold"
              style={{ color: "#f3f2ff" }}
            >
              <Sparkles
                style={{
                  width: 13,
                  height: 13,
                  color: "var(--accent, #a18aff)",
                  flexShrink: 0,
                }}
              />
              <span>New here?</span>
            </div>
            <button
              type="button"
              onClick={dismissWelcome}
              aria-label="Dismiss welcome card"
              className="sonora-btn-icon rounded"
              style={{
                width: 20,
                height: 20,
                minHeight: 20,
                padding: 0,
                color: "#9196a6",
              }}
            >
              <X style={{ width: 13, height: 13 }} />
            </button>
          </div>
          <p
            className="mt-1 text-[11px] leading-relaxed"
            style={{ color: "#b6bccb" }}
          >
            Take a 1-minute SONARA tour or launch the House Demo to hear something immediately.
          </p>
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onStartTour}
              className="sonora-btn sonora-btn-primary flex-1"
              style={{
                background: "var(--accent, #a18aff)",
                color: "#12101e",
                fontWeight: 650,
                fontSize: 11,
                minHeight: 27,
                height: 27,
                padding: "0 10px",
                borderRadius: 5,
              }}
            >
              Start tour
            </button>
            <button
              type="button"
              onClick={onLoadHouseDemo}
              className="sonora-btn sonora-btn-ghost flex-1"
              style={{
                background: "#252833",
                border: "1px solid #383b45",
                color: "#e6e9f2",
                fontWeight: 550,
                fontSize: 11,
                minHeight: 27,
                height: 27,
                padding: "0 10px",
                borderRadius: 5,
              }}
            >
              House demo
            </button>
          </div>
        </div>
      )}

      {/* Tab Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
        {activeTab === "presets" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1 pb-1">
              <span
                className="text-[10px] font-semibold tracking-wider uppercase"
                style={{ color: "#828899" }}
              >
                {presets.length} synth presets
              </span>
              <button
                type="button"
                onClick={() => setShowFavPresetsOnly((v) => !v)}
                className="sonora-btn"
                style={{
                  minHeight: 21,
                  height: 21,
                  padding: "0 8px",
                  borderRadius: 9999,
                  fontSize: 10,
                  fontWeight: 600,
                  gap: 4,
                  background: showFavPresetsOnly
                    ? "color-mix(in srgb, #ffd46e 20%, #1c1e25)"
                    : "#20222b",
                  border: showFavPresetsOnly
                    ? "1px solid color-mix(in srgb, #ffd46e 50%, transparent)"
                    : "1px solid #2e313b",
                  color: showFavPresetsOnly ? "#ffd46e" : "#afb4c3",
                }}
              >
                <Star
                  style={{ width: 10, height: 10 }}
                  fill={showFavPresetsOnly ? "#ffd46e" : "none"}
                />
                Favorites
              </button>
            </div>

            {PRESET_CATEGORIES.map((category) => {
              const items = groupedPresets.get(category) ?? [];
              if (items.length === 0) return null;
              const isCollapsed = !!collapsedCats[category];
              return (
                <div key={category} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleCategory(category)}
                    className="sonora-btn-ghost flex w-full items-center justify-between rounded px-1.5 text-[10px] font-semibold tracking-wider uppercase"
                    style={{
                      justifyContent: "space-between",
                      minHeight: 24,
                      height: 24,
                      padding: "0 6px",
                      color: "#9aa0b2",
                    }}
                  >
                    <span className="flex items-center gap-1">
                      {isCollapsed ? (
                        <ChevronRight style={{ width: 12, height: 12 }} />
                      ) : (
                        <ChevronDown style={{ width: 12, height: 12 }} />
                      )}
                      {category}
                    </span>
                    <span
                      className="font-mono text-[10px]"
                      style={{ color: "#72788a" }}
                    >
                      {items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="space-y-0.5">
                      {items.map((preset) => {
                        const selected = preset.id === selectedPresetId;
                        const isFav = favPresets.has(preset.id);
                        return (
                          <div
                            key={preset.id}
                            onClick={() => onSelectPreset(preset)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                onSelectPreset(preset);
                              }
                            }}
                            className="group flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs transition hover:bg-white/[0.06]"
                            style={{
                              background: selected
                                ? "color-mix(in srgb, var(--accent, #a18aff) 16%, #1c1e25)"
                                : undefined,
                              boxShadow: selected
                                ? "inset 0 0 0 1px color-mix(in srgb, var(--accent, #a18aff) 42%, transparent)"
                                : "none",
                              color: selected ? "#f3f2ff" : "#cfd3e0",
                            }}
                          >
                            <span className="flex min-w-0 items-center gap-2 pr-2">
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{
                                  background: selected
                                    ? "var(--accent, #a18aff)"
                                    : "#3b3f4e",
                                }}
                              />
                              <span className="truncate font-medium">
                                {preset.name}
                              </span>
                            </span>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                title={`Preview ${preset.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPreviewPreset(preset);
                                }}
                                className="sonora-btn-icon rounded"
                                style={{
                                  width: 22,
                                  height: 22,
                                  minHeight: 22,
                                  padding: 0,
                                  color: selected
                                    ? "var(--accent, #a18aff)"
                                    : "#9196a6",
                                }}
                              >
                                <Play
                                  style={{ width: 11, height: 11 }}
                                  fill="currentColor"
                                />
                              </button>
                              <button
                                type="button"
                                title={
                                  isFav ? "Remove favorite" : "Favorite preset"
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavPreset(preset.id);
                                }}
                                className="sonora-btn-icon rounded"
                                style={{
                                  width: 22,
                                  height: 22,
                                  minHeight: 22,
                                  padding: 0,
                                  color: isFav ? "#ffd46e" : "#6c7285",
                                }}
                              >
                                <Star
                                  style={{ width: 11, height: 11 }}
                                  fill={isFav ? "#ffd46e" : "none"}
                                />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {Array.from(groupedPresets.values()).every(
              (arr) => arr.length === 0,
            ) && (
              <div
                className="px-2 py-6 text-center text-xs"
                style={{ color: "#828899" }}
              >
                No presets match your filter.
              </div>
            )}
          </div>
        )}

        {activeTab === "samples" && (
          <div className="space-y-2">
            {/* Category pills */}
            <div className="flex flex-wrap gap-1 px-0.5">
              {(["All", "Favorites", ...SAMPLE_CATEGORIES] as const).map(
                (cat) => {
                  const active = selectedSampleCat === cat;
                  const isFavCat = cat === "Favorites";
                  const activeBg = isFavCat
                    ? "#ffd46e"
                    : "var(--accent, #a18aff)";
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedSampleCat(cat)}
                      className="sonora-btn"
                      style={{
                        minHeight: 21,
                        height: 21,
                        padding: "0 8px",
                        borderRadius: 9999,
                        fontSize: 10,
                        fontWeight: active ? 650 : 500,
                        background: active ? activeBg : "#20222b",
                        border: active
                          ? `1px solid ${activeBg}`
                          : "1px solid #2d303a",
                        color: active ? "#12101e" : "#afb4c3",
                      }}
                    >
                      {cat}
                    </button>
                  );
                },
              )}
            </div>

            {sampleNotice && (
              <div
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-medium"
                style={{
                  background: "color-mix(in srgb, #58e8a3 14%, #1c1e25)",
                  border: "1px solid color-mix(in srgb, #58e8a3 38%, transparent)",
                  color: "#65ecad",
                }}
              >
                <Check style={{ width: 12, height: 12, flexShrink: 0 }} />
                <span className="truncate">{sampleNotice}</span>
              </div>
            )}

            <div
              className="flex items-center justify-between px-1 text-[10px]"
              style={{ color: "#828899" }}
            >
              <span>
                Showing {filteredSamples.length} of {samples.length} samples
              </span>
            </div>

            <div className="space-y-1">
              {filteredSamples.map((sample) => {
                const isFav = favSamples.has(sample.id);
                const isAuditioning = auditioningId === sample.id;
                const isLoadedBeat = loadedBeatId === sample.id;
                return (
                  <div
                    key={sample.id}
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("sound", "sonora:" + sample.id)
                    }
                    className="group flex items-center justify-between gap-1.5 rounded-md px-2 py-1.5 transition"
                    style={{
                      background: isAuditioning
                        ? "color-mix(in srgb, var(--accent, #a18aff) 12%, #1c1e25)"
                        : "#1c1e25",
                      border: isAuditioning
                        ? "1px solid color-mix(in srgb, var(--accent, #a18aff) 42%, transparent)"
                        : "1px solid #282b35",
                    }}
                  >
                    <button
                      type="button"
                      title={`Audition ${sample.name}`}
                      onClick={() => handleAuditionSample(sample)}
                      className="sonora-btn-icon shrink-0 rounded-full"
                      style={{
                        width: 24,
                        height: 24,
                        minHeight: 24,
                        padding: 0,
                        borderRadius: 9999,
                        background: isAuditioning
                          ? "#58e8a3"
                          : "color-mix(in srgb, var(--accent, #a18aff) 18%, #252833)",
                        color: isAuditioning
                          ? "#102419"
                          : "var(--accent, #a18aff)",
                      }}
                    >
                      <Play
                        style={{ width: 11, height: 11 }}
                        fill="currentColor"
                      />
                    </button>

                    <div
                      className="min-w-0 flex-1 cursor-pointer"
                      onClick={() => handleAuditionSample(sample)}
                    >
                      <div
                        className="truncate text-xs font-medium"
                        style={{ color: "#e6e9f2" }}
                      >
                        {sample.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
                        <span
                          className="rounded px-1 font-mono"
                          style={{
                            background: "#14161c",
                            color: "#9196a6",
                          }}
                        >
                          {formatDuration(sample.duration)}
                        </span>
                        {sample.bpm !== undefined && (
                          <span
                            className="rounded px-1 font-mono"
                            style={{
                              background:
                                "color-mix(in srgb, #58e8a3 14%, #14161c)",
                              color: "#65ecad",
                            }}
                          >
                            {sample.bpm} BPM
                          </span>
                        )}
                        {sample.key && (
                          <span
                            className="rounded px-1 font-mono"
                            style={{
                              background:
                                "color-mix(in srgb, #619eff 16%, #14161c)",
                              color: "#8ab8ff",
                            }}
                          >
                            {sample.key}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        title={isFav ? "Remove favorite" : "Favorite sample"}
                        onClick={() => toggleFavSample(sample.id)}
                        className="sonora-btn-icon rounded"
                        style={{
                          width: 22,
                          height: 22,
                          minHeight: 22,
                          padding: 0,
                          color: isFav ? "#ffd46e" : "#6c7285",
                        }}
                      >
                        <Star
                          style={{ width: 11, height: 11 }}
                          fill={isFav ? "#ffd46e" : "none"}
                        />
                      </button>
                      <button
                        type="button"
                        title={`Load ${sample.name} to Beat Maker`}
                        onClick={() => handleLoadToBeatMaker(sample)}
                        className="sonora-btn-icon rounded"
                        style={{
                          width: 22,
                          height: 22,
                          minHeight: 22,
                          padding: 0,
                          color: isLoadedBeat ? "#58e8a3" : "#ff9b73",
                          background: isLoadedBeat
                            ? "color-mix(in srgb, #58e8a3 16%, transparent)"
                            : "transparent",
                        }}
                      >
                        {isLoadedBeat ? (
                          <Check style={{ width: 12, height: 12 }} />
                        ) : (
                          <Drum style={{ width: 12, height: 12 }} />
                        )}
                      </button>
                      {onAddSampleToProject && (
                        <button
                          type="button"
                          title={`Add ${sample.name} to project`}
                          onClick={() => onAddSampleToProject(sample)}
                          className="sonora-btn-icon rounded"
                          style={{
                            width: 22,
                            height: 22,
                            minHeight: 22,
                            padding: 0,
                            color: "#afb4c3",
                          }}
                        >
                          <Plus style={{ width: 13, height: 13 }} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredSamples.length === 0 && (
                <div
                  className="px-2 py-6 text-center text-xs"
                  style={{ color: "#828899" }}
                >
                  No samples match your filter.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "devices" && (
          <div className="space-y-1.5">
            {filteredDevices.map((device) => (
              <div
                key={device.id}
                className="rounded-lg p-2.5 transition"
                style={{
                  background: "#1c1e25",
                  border: "1px solid #30323b",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 text-xs font-semibold"
                    style={{ color: "#f3f2ff" }}
                  >
                    {device.id === "sonora-synth" ? (
                      <Music2
                        style={{
                          width: 14,
                          height: 14,
                          color: "var(--accent, #a18aff)",
                        }}
                      />
                    ) : (
                      <Cpu
                        style={{
                          width: 14,
                          height: 14,
                          color: "#619eff",
                        }}
                      />
                    )}
                    <span>{device.name}</span>
                  </div>
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                    style={{
                      background: "#14161c",
                      border: "1px solid #2b2e38",
                      color: "#afb4c3",
                    }}
                  >
                    {device.kind}
                  </span>
                </div>
                <p
                  className="mt-1 text-[11px] leading-snug"
                  style={{ color: "#9196a6" }}
                >
                  {device.description}
                </p>
              </div>
            ))}
            {filteredDevices.length === 0 && (
              <div
                className="px-2 py-6 text-center text-xs"
                style={{ color: "#828899" }}
              >
                No devices match your search.
              </div>
            )}
          </div>
        )}

        {activeTab === "projects" && (
          <div className="space-y-1.5">
            {activeTemplateNotice && (
              <div
                className="rounded-md px-2.5 py-1.5 text-[11px] font-medium"
                style={{
                  background:
                    "color-mix(in srgb, var(--accent, #a18aff) 15%, #1c1e25)",
                  border:
                    "1px solid color-mix(in srgb, var(--accent, #a18aff) 38%, transparent)",
                  color: "#e6e0ff",
                }}
              >
                {activeTemplateNotice}
              </div>
            )}
            {filteredProjects.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-lg p-2.5 transition"
                style={{
                  background: "#1c1e25",
                  border: "1px solid #30323b",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 text-xs font-semibold"
                    style={{ color: "#f3f2ff" }}
                  >
                    {tpl.isHouseDemo ? (
                      <Disc3
                        style={{
                          width: 14,
                          height: 14,
                          color: "var(--accent, #a18aff)",
                        }}
                      />
                    ) : (
                      <FolderOpen
                        style={{ width: 14, height: 14, color: "#65c8fa" }}
                      />
                    )}
                    <span>{tpl.name}</span>
                  </div>
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                    style={{
                      background: "#14161c",
                      border: "1px solid #2b2e38",
                      color: "#afb4c3",
                    }}
                  >
                    {tpl.bpm} BPM · {tpl.musicalKey}
                  </span>
                </div>
                <p
                  className="mt-1 text-[11px] leading-snug"
                  style={{ color: "#9196a6" }}
                >
                  {tpl.description}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (tpl.isHouseDemo) {
                      setActiveTemplateNotice("Loaded House Demo project.");
                      onLoadHouseDemo();
                    } else {
                      setActiveTemplateNotice(
                        `Loaded ${tpl.name} (${tpl.bpm} BPM).`,
                      );
                      onLoadHouseDemo();
                    }
                  }}
                  className="sonora-btn sonora-btn-ghost mt-2 w-full"
                  style={{
                    background: "#252833",
                    border: "1px solid #383b45",
                    color: "#e6e9f2",
                    fontSize: 11,
                    fontWeight: 550,
                    minHeight: 27,
                    height: 27,
                    borderRadius: 5,
                  }}
                >
                  Open template
                </button>
              </div>
            ))}
            {filteredProjects.length === 0 && (
              <div
                className="px-2 py-6 text-center text-xs"
                style={{ color: "#828899" }}
              >
                No project templates match your search.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SonoraBrowser;
