import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Square,
  Repeat,
  RotateCcw,
  Search,
  Volume2,
  Scissors,
  Plus,
  SlidersHorizontal,
  TrendingUp,
} from "lucide-react";
import type { SampleCategory, SampleDef } from "../types";
import { SAMPLE_CATEGORIES } from "../sampleLibrary";
import { getSampleBuffer } from "../sampleSynth";

export interface AudioViewProps {
  samples: SampleDef[];
  selectedSampleId?: string | null;
  onSelectSample?: (id: string) => void;
  getPeaks: (id: string) => number[];
  onPlaySample?: (
    id: string,
    options?: {
      trimStart?: number;
      trimEnd?: number;
      pitch?: number;
      gain?: number;
      reverse?: boolean;
      loop?: boolean;
      fadeIn?: number;
      fadeOut?: number;
    }
  ) => void;
  onStopSample?: () => void;
  onAddSampleToStudio?: (sample: SampleDef) => void;
}

export const AudioView: React.FC<AudioViewProps> = ({
  samples,
  selectedSampleId,
  onSelectSample,
  getPeaks,
  onPlaySample,
  onStopSample,
  onAddSampleToStudio,
}) => {
  const [internalSelected, setInternalSelected] = useState<string | null>(
    selectedSampleId ?? samples[0]?.id ?? null
  );
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<SampleCategory | "All">("All");
  const [trimStart, setTrimStart] = useState(0); // 0..1
  const [trimEnd, setTrimEnd] = useState(1); // 0..1
  const [pitch, setPitch] = useState(0); // -12..+12 semitones
  const [gainDb, setGainDb] = useState(0); // -24..+6 dB
  const [fadeInMs, setFadeInMs] = useState(0); // 0..300 ms
  const [fadeOutMs, setFadeOutMs] = useState(15); // 0..500 ms
  const [reverse, setReverse] = useState(false);
  const [loop, setLoop] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [draggingHandle, setDraggingHandle] = useState<"start" | "end" | null>(null);
  const [canvasTick, setCanvasTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const localCtxRef = useRef<AudioContext | null>(null);
  const localSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const pendingAuditionRef = useRef<string | null>(null);

  const activeId = selectedSampleId ?? internalSelected ?? samples[0]?.id ?? null;
  const activeSample = useMemo(
    () => samples.find((s) => s.id === activeId) ?? samples[0] ?? null,
    [samples, activeId]
  );

  const availableCategories = useMemo(() => {
    const present = new Set(samples.map((s) => s.category));
    return SAMPLE_CATEGORIES.filter((c) => present.has(c));
  }, [samples]);

  const filteredSamples = useMemo(() => {
    const q = search.trim().toLowerCase();
    return samples.filter((s) => {
      if (selectedCategory !== "All" && s.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.key && s.key.toLowerCase().includes(q)) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [samples, search, selectedCategory]);

  const rawPeaks = useMemo(() => {
    if (!activeSample) return [];
    const p = getPeaks(activeSample.id);
    return p && p.length > 0
      ? p
      : Array.from({ length: 96 }, (_, i) => Math.abs(Math.sin(i * 0.22)) * 0.75 + 0.1);
  }, [activeSample, getPeaks]);

  const displayPeaks = useMemo(
    () => (reverse ? [...rawPeaks].reverse() : rawPeaks),
    [rawPeaks, reverse]
  );

  const stopLocalPlayback = useCallback(() => {
    if (localSourceRef.current) {
      try {
        localSourceRef.current.stop();
        localSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      localSourceRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopLocalPlayback();
      if (localCtxRef.current && localCtxRef.current.state !== "closed") {
        void localCtxRef.current.close();
      }
    };
  }, [stopLocalPlayback]);

  // Reset trim when sample changes
  useEffect(() => {
    setTrimStart(0);
    setTrimEnd(1);
    if (pendingAuditionRef.current && pendingAuditionRef.current === activeSample?.id) {
      pendingAuditionRef.current = null;
      setPlayhead(0);
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
      setPlayhead(0);
      stopLocalPlayback();
    }
  }, [activeSample?.id, stopLocalPlayback]);

  // Redraw canvas crisply on resize
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setCanvasTick((t) => t + 1));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  // Playhead sweep animation when auditioning
  useEffect(() => {
    if (!isPlaying || !activeSample) return;
    const rate = Math.pow(2, pitch / 12);
    const regionDur = Math.max(0.08, activeSample.duration * (trimEnd - trimStart)) / rate;
    const startTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const progress = elapsed / regionDur;
      if (progress >= 1) {
        if (loop) {
          setPlayhead(trimStart + (progress % 1) * (trimEnd - trimStart));
          rafId = requestAnimationFrame(frame);
        } else {
          setIsPlaying(false);
          setPlayhead(trimStart);
        }
      } else {
        setPlayhead(trimStart + progress * (trimEnd - trimStart));
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeSample, trimStart, trimEnd, pitch, loop]);

  // Render SONARA-aligned waveform canvas with fade envelopes & trim handles
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const mid = h / 2;
    const accent = getComputedStyle(canvas).getPropertyValue("--accent").trim() || "#a18aff";

    // Floor background
    ctx.fillStyle = "#12141a";
    ctx.fillRect(0, 0, w, h);

    // Subtle beat grid & center line
    ctx.strokeStyle = "#1e212b";
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const x = Math.round((w / 8) * i) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.strokeStyle = "#262936";
    ctx.beginPath();
    ctx.moveTo(0, Math.round(mid) + 0.5);
    ctx.lineTo(w, Math.round(mid) + 0.5);
    ctx.stroke();

    // Active region subtle tint
    ctx.fillStyle = "rgba(161, 138, 255, 0.05)";
    ctx.fillRect(trimStart * w, 0, Math.max(0, (trimEnd - trimStart) * w), h);

    // Waveform bars with linear gain + fade envelope preview
    const gainScale = Math.pow(10, gainDb / 20);
    const totalDurMs = Math.max(40, (activeSample?.duration ?? 1) * 1000);
    const regionStartMs = trimStart * totalDurMs;
    const regionEndMs = trimEnd * totalDurMs;
    const barCount = displayPeaks.length;
    const barW = w / Math.max(1, barCount);

    for (let i = 0; i < barCount; i++) {
      const normX = (i + 0.5) / barCount;
      const inRegion = normX >= trimStart && normX <= trimEnd;
      let fadeMult = 1;
      if (inRegion) {
        const posMs = normX * totalDurMs;
        if (fadeInMs > 0 && posMs - regionStartMs < fadeInMs) {
          fadeMult *= Math.max(0.04, (posMs - regionStartMs) / fadeInMs);
        }
        if (fadeOutMs > 0 && regionEndMs - posMs < fadeOutMs) {
          fadeMult *= Math.max(0.04, (regionEndMs - posMs) / fadeOutMs);
        }
      }
      const amp = Math.min(1, Math.abs(displayPeaks[i]) * gainScale * fadeMult);
      const barH = Math.max(2, amp * (h * 0.82));
      const x = i * barW;
      const drawW = Math.max(1.8, barW - 1.4);

      ctx.fillStyle = inRegion ? accent : "#353947";
      ctx.fillRect(x + 0.6, mid - barH / 2, drawW, barH);

      if (inRegion && barH > 10) {
        ctx.fillStyle = "rgba(243, 242, 255, 0.22)";
        ctx.fillRect(x + 0.6, mid - barH * 0.22, drawW, barH * 0.44);
      }
    }

    // Trimmed-out dark overlays
    ctx.fillStyle = "rgba(10, 11, 16, 0.64)";
    ctx.fillRect(0, 0, trimStart * w, h);
    ctx.fillRect(trimEnd * w, 0, (1 - trimEnd) * w, h);

    // Fade In / Fade Out envelope guide lines
    const regionSpanPx = Math.max(1, (trimEnd - trimStart) * w);
    const regionDurMs = Math.max(20, (trimEnd - trimStart) * totalDurMs);
    if (fadeInMs > 0) {
      const fiPx = Math.min(regionSpanPx * 0.5, (fadeInMs / regionDurMs) * regionSpanPx);
      ctx.strokeStyle = "#58e8a3";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(trimStart * w, h - 8);
      ctx.lineTo(trimStart * w + fiPx, 18);
      ctx.stroke();
    }
    if (fadeOutMs > 0) {
      const foPx = Math.min(regionSpanPx * 0.5, (fadeOutMs / regionDurMs) * regionSpanPx);
      ctx.strokeStyle = "#ff9b73";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(trimEnd * w - foPx, 18);
      ctx.lineTo(trimEnd * w, h - 8);
      ctx.stroke();
    }

    // Trim handles
    const drawHandle = (norm: number, label: string, color: string) => {
      const x = Math.max(12, Math.min(w - 12, norm * w));
      const lineX = norm * w;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lineX, 0);
      ctx.lineTo(lineX, h);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.fillRect(x - 13, 0, 26, 17);
      ctx.fillStyle = "#12101e";
      ctx.font = "bold 9px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = "center";
      ctx.fillText(label, x, 11.5);
    };

    drawHandle(trimStart, "IN", accent);
    drawHandle(trimEnd, "OUT", "#ffd46e");

    // Playhead
    if (isPlaying) {
      const px = playhead * w;
      ctx.strokeStyle = "#58e8a3";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
  }, [
    displayPeaks,
    trimStart,
    trimEnd,
    gainDb,
    fadeInMs,
    fadeOutMs,
    isPlaying,
    playhead,
    activeSample?.duration,
    canvasTick,
  ]);

  const linearGain = useMemo(
    () => Math.max(0.06, Math.min(2.0, Math.pow(10, gainDb / 20))),
    [gainDb]
  );

  const playSampleById = useCallback(
    (id: string, useCurrentEdits: boolean) => {
      const opts = useCurrentEdits
        ? {
            trimStart,
            trimEnd,
            pitch,
            gain: linearGain,
            reverse,
            loop,
            fadeIn: fadeInMs / 1000,
            fadeOut: fadeOutMs / 1000,
          }
        : { gain: 0.85 };

      if (onPlaySample) {
        onPlaySample(id, opts);
        return;
      }

      // Fallback local Web Audio playback if onPlaySample is not supplied
      if (typeof window === "undefined") return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      stopLocalPlayback();
      try {
        if (!localCtxRef.current || localCtxRef.current.state === "closed") {
          localCtxRef.current = new AudioCtx();
        }
        const ctx = localCtxRef.current;
        if (ctx.state === "suspended") void ctx.resume();
        const rawBuf = getSampleBuffer(ctx, id);
        const buf = ctx.createBuffer(1, rawBuf.length, rawBuf.sampleRate);
        const srcData = rawBuf.getChannelData(0);
        const dstData = buf.getChannelData(0);
        if (useCurrentEdits && reverse) {
          for (let i = 0; i < srcData.length; i++) {
            dstData[i] = srcData[srcData.length - 1 - i];
          }
        } else {
          dstData.set(srcData);
        }
        const source = ctx.createBufferSource();
        source.buffer = buf;
        source.playbackRate.value = useCurrentEdits ? Math.pow(2, pitch / 12) : 1;
        source.loop = useCurrentEdits ? loop : false;
        const gainNode = ctx.createGain();
        const startSec = useCurrentEdits ? trimStart * buf.duration : 0;
        const endSec = useCurrentEdits ? trimEnd * buf.duration : buf.duration;
        const durSec = Math.max(0.02, endSec - startSec);
        if (source.loop) {
          source.loopStart = startSec;
          source.loopEnd = endSec;
        }
        const targetGain = Math.min(1.5, opts.gain ?? 0.85);
        const now = ctx.currentTime;
        const fi = useCurrentEdits ? Math.min(durSec * 0.45, fadeInMs / 1000) : 0;
        const fo = useCurrentEdits ? Math.min(durSec * 0.45, fadeOutMs / 1000) : 0;
        if (fi > 0.002) {
          gainNode.gain.setValueAtTime(0.0001, now);
          gainNode.gain.linearRampToValueAtTime(targetGain, now + fi);
        } else {
          gainNode.gain.setValueAtTime(targetGain, now);
        }
        if (!source.loop && fo > 0.002) {
          const playDur = durSec / source.playbackRate.value;
          gainNode.gain.setValueAtTime(targetGain, now + Math.max(fi, playDur - fo));
          gainNode.gain.linearRampToValueAtTime(0.0001, now + playDur);
        }
        source.connect(gainNode);
        gainNode.connect(ctx.destination);
        localSourceRef.current = source;
        source.start(now, startSec, source.loop ? undefined : durSec);
      } catch {
        // ignore audio errors
      }
    },
    [
      onPlaySample,
      trimStart,
      trimEnd,
      pitch,
      linearGain,
      reverse,
      loop,
      fadeInMs,
      fadeOutMs,
      stopLocalPlayback,
    ]
  );

  const handleAudition = () => {
    if (!activeSample) return;
    if (isPlaying) {
      setIsPlaying(false);
      stopLocalPlayback();
      onStopSample?.();
      return;
    }
    setIsPlaying(true);
    setPlayhead(trimStart);
    playSampleById(activeSample.id, true);
  };

  const handleCanvasPointer = (
    clientX: number,
    target: HTMLCanvasElement,
    mode: "down" | "move"
  ) => {
    const rect = target.getBoundingClientRect();
    const norm = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    if (mode === "down") {
      const distStart = Math.abs(norm - trimStart);
      const distEnd = Math.abs(norm - trimEnd);
      if (distStart <= distEnd && distStart < 0.08) {
        setDraggingHandle("start");
      } else if (distEnd < 0.08) {
        setDraggingHandle("end");
      } else if (activeSample) {
        setIsPlaying(true);
        setPlayhead(trimStart);
        playSampleById(activeSample.id, true);
      }
    } else if (draggingHandle === "start") {
      setTrimStart(Math.min(norm, trimEnd - 0.03));
    } else if (draggingHandle === "end") {
      setTrimEnd(Math.max(norm, trimStart + 0.03));
    }
  };

  const selectSample = (id: string, auditionNow = false) => {
    if (auditionNow && id !== activeSample?.id) {
      pendingAuditionRef.current = id;
    } else {
      pendingAuditionRef.current = null;
    }
    setInternalSelected(id);
    onSelectSample?.(id);
    if (auditionNow) {
      setIsPlaying(true);
      setPlayhead(0);
      playSampleById(id, false);
    }
  };

  const resetEdits = () => {
    setTrimStart(0);
    setTrimEnd(1);
    setPitch(0);
    setGainDb(0);
    setFadeInMs(0);
    setFadeOutMs(15);
    setReverse(false);
    setLoop(false);
  };

  const trimmedDuration = activeSample
    ? Math.max(0.01, activeSample.duration * (trimEnd - trimStart))
    : 0;

  return (
    <div
      className="flex h-full w-full select-none overflow-hidden"
      style={{ background: "#12141a", color: "#dce0ea" }}
    >
      {/* Left 82-Sample Library Picker */}
      <div
        role="region"
        aria-label="Audio Sample Picker"
        className="flex w-72 shrink-0 flex-col"
        style={{ background: "#191b22", borderRight: "1px solid #2b2e39" }}
      >
        <div className="space-y-2 p-3" style={{ borderBottom: "1px solid #2b2e39" }}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: "#f3f2ff" }}>
              Sample Library
            </span>
            <span
              className="rounded px-1.5 py-0.5 font-mono text-[10px]"
              style={{ background: "#12141a", color: "var(--accent, #a18aff)", border: "1px solid #30323b" }}
            >
              {filteredSamples.length} / {samples.length}
            </span>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-2"
              style={{ width: 13, height: 13, color: "#727788" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 82 samples, tags, key..."
              className="w-full rounded-md py-1.5 pl-8 pr-2.5 text-xs focus:outline-none"
              style={{
                background: "#12141a",
                color: "#dce0ea",
                border: "1px solid #30323b",
              }}
            />
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1 pt-0.5">
            {(["All", ...availableCategories] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={active ? "sonora-tab is-active" : "sonora-tab"}
                  style={{
                    minHeight: 20,
                    height: 20,
                    padding: "0 7px",
                    fontSize: 10,
                    fontWeight: active ? 650 : 500,
                    borderRadius: 4,
                    background: active ? "var(--accent, #a18aff)" : "#14161c",
                    color: active ? "#12101e" : "#9ea4b5",
                    border: active ? "1px solid var(--accent, #a18aff)" : "1px solid #2b2e39",
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredSamples.map((s) => {
            const selected = s.id === activeSample?.id;
            return (
              <div
                key={s.id}
                className="flex items-center gap-1.5 rounded-md px-2 py-1.5 transition"
                style={{
                  background: selected
                    ? "color-mix(in srgb, var(--accent, #a18aff) 16%, #20222b)"
                    : "#1c1e25",
                  border: selected
                    ? "1px solid color-mix(in srgb, var(--accent, #a18aff) 55%, transparent)"
                    : "1px solid #262934",
                }}
              >
                <button
                  type="button"
                  onClick={() => selectSample(s.id, true)}
                  title={"Audition " + s.name}
                  className="sonora-btn-icon"
                  style={{
                    width: 24,
                    height: 24,
                    minHeight: 24,
                    padding: 0,
                    borderRadius: 5,
                    background: selected ? "var(--accent, #a18aff)" : "#14161c",
                    color: selected ? "#12101e" : "#9ea4b5",
                    border: "1px solid #30323b",
                  }}
                >
                  <Play style={{ width: 11, height: 11 }} className="fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => selectSample(s.id, false)}
                  onDoubleClick={() => selectSample(s.id, true)}
                  className="sonora-btn-ghost flex-1 min-w-0"
                  style={{
                    display: "block",
                    textAlign: "left",
                    minHeight: 0,
                    padding: "2px 4px",
                    background: "transparent",
                    color: selected ? "#f3f2ff" : "#dce0ea",
                  }}
                >
                  <div className="truncate text-xs font-semibold leading-tight">{s.name}</div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px]" style={{ color: "#9196a6" }}>
                    <span className="truncate">{s.category}</span>
                    <span className="font-mono shrink-0 ml-1">
                      {s.key ? s.key + " · " : ""}
                      {s.duration.toFixed(2)}s
                    </span>
                  </div>
                </button>
              </div>
            );
          })} 
          {filteredSamples.length === 0 && (
            <div className="p-4 text-center text-xs" style={{ color: "#9196a6" }}>
              No matching samples
            </div>
          )}
        </div>
      </div>

      {/* Right Waveform Editor */}
      <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
        {/* Header Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
          style={{ background: "#1c1e25", borderBottom: "1px solid #30323b" }}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-bold" style={{ color: "#f3f2ff" }}>
                {activeSample?.name ?? "No Sample Selected"}
              </span>
              {activeSample?.category && (
                <span
                  className="rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                  style={{
                    background: "color-mix(in srgb, var(--accent, #a18aff) 18%, #20222b)",
                    color: "var(--accent, #a18aff)",
                    border: "1px solid color-mix(in srgb, var(--accent, #a18aff) 38%, transparent)",
                  }}
                >
                  {activeSample.category}
                </span>
              )}
              {activeSample?.key && (
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                  style={{ background: "#12141a", color: "#ffd46e", border: "1px solid #30323b" }}
                >
                  KEY {activeSample.key}
                </span>
              )}
              {activeSample?.bpm && (
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                  style={{ background: "#12141a", color: "#58e8a3", border: "1px solid #30323b" }}
                >
                  {activeSample.bpm} BPM
                </span>
              )}
            </div>
            <div className="mt-0.5 font-mono text-[11px]" style={{ color: "#9196a6" }}>
              Region: {(trimStart * 100).toFixed(0)}% – {(trimEnd * 100).toFixed(0)}% ·{" "}
              {trimmedDuration.toFixed(2)}s · Gain {(linearGain * 100).toFixed(0)}%
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAudition}
              disabled={!activeSample}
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
                opacity: activeSample ? 1 : 0.45,
              }}
            >
              {isPlaying ? (
                <Square style={{ width: 13, height: 13 }} className="fill-current" />
              ) : (
                <Play style={{ width: 13, height: 13 }} className="fill-current" />
              )}
              <span>{isPlaying ? "STOP" : "AUDITION"}</span>
            </button>

            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              className={loop ? "sonora-btn is-active" : "sonora-btn"}
              style={{
                height: 28,
                padding: "0 10px",
                fontSize: 11,
                fontWeight: 550,
                background: loop
                  ? "color-mix(in srgb, var(--accent, #a18aff) 20%, #20222b)"
                  : "#20222b",
                color: loop ? "var(--accent, #a18aff)" : "#dce0ea",
                border: loop
                  ? "1px solid color-mix(in srgb, var(--accent, #a18aff) 55%, transparent)"
                  : "1px solid #30323b",
              }}
            >
              <Repeat style={{ width: 13, height: 13 }} />
              <span>Loop</span>
            </button>

            <button
              type="button"
              onClick={() => setReverse((r) => !r)}
              className={reverse ? "sonora-btn is-active" : "sonora-btn"}
              style={{
                height: 28,
                padding: "0 10px",
                fontSize: 11,
                fontWeight: 550,
                background: reverse
                  ? "color-mix(in srgb, var(--accent, #a18aff) 20%, #20222b)"
                  : "#20222b",
                color: reverse ? "var(--accent, #a18aff)" : "#dce0ea",
                border: reverse
                  ? "1px solid color-mix(in srgb, var(--accent, #a18aff) 55%, transparent)"
                  : "1px solid #30323b",
              }}
            >
              <RotateCcw style={{ width: 13, height: 13 }} />
              <span>Reverse</span>
            </button>

            <button
              type="button"
              onClick={resetEdits}
              className="sonora-btn"
              style={{
                height: 28,
                padding: "0 10px",
                fontSize: 11,
                fontWeight: 550,
                background: "#20222b",
                color: "#9ea4b5",
                border: "1px solid #30323b",
              }}
            >
              <span>Reset</span>
            </button>

            {onAddSampleToStudio && activeSample && (
              <button
                type="button"
                onClick={() => onAddSampleToStudio(activeSample)}
                className="sonora-btn sonora-btn-primary"
                style={{
                  height: 30,
                  padding: "0 12px",
                  fontSize: 11,
                  fontWeight: 650,
                  background: "var(--accent, #a18aff)",
                  color: "#12101e",
                  border: "1px solid var(--accent, #a18aff)",
                }}
              >
                <Plus style={{ width: 13, height: 13 }} />
                <span>Add to Studio</span>
              </button>
            )}
          </div>
        </div>

        {/* Waveform Canvas & Parameter Cards */}
        <div className="flex-1 p-4 flex flex-col gap-4 overflow-y-auto">
          <div
            className="relative h-60 w-full overflow-hidden rounded-xl shadow-inner"
            style={{ background: "#12141a", border: "1px solid #30323b" }}
          >
            <canvas
              ref={canvasRef}
              className="h-full w-full cursor-ew-resize"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                handleCanvasPointer(e.clientX, e.currentTarget, "down");
              }}
              onPointerMove={(e) => {
                if (draggingHandle) handleCanvasPointer(e.clientX, e.currentTarget, "move");
              }}
              onPointerUp={() => setDraggingHandle(null)}
              onPointerCancel={() => setDraggingHandle(null)}
            />
            <div
              className="pointer-events-none absolute bottom-2 right-3 rounded px-2 py-0.5 font-mono text-[10px]"
              style={{ background: "rgba(18, 20, 26, 0.82)", color: "#9196a6", border: "1px solid #2b2e39" }}
            >
              Drag IN / OUT handles to trim · Click waveform to audition
            </div>
          </div>

          {/* 6 DSP Parameter Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg p-3" style={{ background: "#1c1e25", border: "1px solid #30323b" }}>
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider" style={{ color: "#dce0ea" }}>
                  <Scissors style={{ width: 12, height: 12, color: "var(--accent, #a18aff)" }} /> Trim Start
                </span>
                <span className="font-mono font-semibold" style={{ color: "var(--accent, #a18aff)" }}>
                  {(trimStart * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, Math.round((trimEnd - 0.03) * 100))}
                value={Math.round(trimStart * 100)}
                onChange={(e) => setTrimStart(Number(e.target.value) / 100)}
                className="sonora-range"
                style={{ width: "100%" }}
              />
            </div>

            <div className="rounded-lg p-3" style={{ background: "#1c1e25", border: "1px solid #30323b" }}>
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider" style={{ color: "#dce0ea" }}>
                  <Scissors style={{ width: 12, height: 12, color: "#ffd46e" }} /> Trim End
                </span>
                <span className="font-mono font-semibold" style={{ color: "#ffd46e" }}>
                  {(trimEnd * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={Math.min(100, Math.round((trimStart + 0.03) * 100))}
                max={100}
                value={Math.round(trimEnd * 100)}
                onChange={(e) => setTrimEnd(Number(e.target.value) / 100)}
                className="sonora-range"
                style={{ width: "100%" }}
              />
            </div>

            <div className="rounded-lg p-3" style={{ background: "#1c1e25", border: "1px solid #30323b" }}>
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider" style={{ color: "#dce0ea" }}>
                  <SlidersHorizontal style={{ width: 12, height: 12, color: "#619eff" }} /> Pitch
                </span>
                <span className="font-mono font-semibold" style={{ color: "#619eff" }}>
                  {pitch > 0 ? "+" + pitch : pitch} st
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                value={pitch}
                onChange={(e) => setPitch(Number(e.target.value))}
                className="sonora-range"
                style={{ width: "100%" }}
              />
            </div>

            <div className="rounded-lg p-3" style={{ background: "#1c1e25", border: "1px solid #30323b" }}>
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider" style={{ color: "#dce0ea" }}>
                  <Volume2 style={{ width: 12, height: 12, color: "#42d4dd" }} /> Output Gain
                </span>
                <span className="font-mono font-semibold" style={{ color: "#42d4dd" }}>
                  {gainDb > 0 ? "+" + gainDb : gainDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-24}
                max={6}
                value={gainDb}
                onChange={(e) => setGainDb(Number(e.target.value))}
                className="sonora-range"
                style={{ width: "100%" }}
              />
            </div>

            <div className="rounded-lg p-3" style={{ background: "#1c1e25", border: "1px solid #30323b" }}>
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider" style={{ color: "#dce0ea" }}>
                  <TrendingUp style={{ width: 12, height: 12, color: "#58e8a3" }} /> Fade In
                </span>
                <span className="font-mono font-semibold" style={{ color: "#58e8a3" }}>
                  {fadeInMs} ms
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={300}
                step={5}
                value={fadeInMs}
                onChange={(e) => setFadeInMs(Number(e.target.value))}
                className="sonora-range"
                style={{ width: "100%" }}
              />
            </div>

            <div className="rounded-lg p-3" style={{ background: "#1c1e25", border: "1px solid #30323b" }}>
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider" style={{ color: "#dce0ea" }}>
                  <TrendingUp style={{ width: 12, height: 12, color: "#ff9b73", transform: "scaleX(-1)" }} /> Fade Out
                </span>
                <span className="font-mono font-semibold" style={{ color: "#ff9b73" }}>
                  {fadeOutMs} ms
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={500}
                step={5}
                value={fadeOutMs}
                onChange={(e) => setFadeOutMs(Number(e.target.value))}
                className="sonora-range"
                style={{ width: "100%" }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AudioView;
