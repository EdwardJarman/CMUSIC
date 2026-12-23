import { memo, useEffect, useRef, useState } from "react";
import {
  AudioLines,
  ChevronDown,
  ChevronRight,
  Drum,
  Folder,
  FolderOpen,
  Headphones,
  KeyboardMusic,
  Library,
  PanelsTopLeft,
  Play,
  Search,
  Square,
  Star,
  Upload,
  Volume2,
  X,
  History,
  PanelLeftClose,
} from "lucide-react";
import { buffers, preview, sample, stopPreview } from "./audio";
import { drums, synths, track, Track, Clip, events } from "./model";
import { SAMPLE_CATEGORIES, SAMPLE_LIBRARY } from "./sonora/sampleLibrary";
import { getSamplePeaks, previewSample } from "./sonora/sampleSynth";

const SONORA_PREFIX = "sonora:";
const SAMPLE_BY_ID = new Map(SAMPLE_LIBRARY.map((s) => [s.id, s]));
const SONORA_IDS = SAMPLE_LIBRARY.map((s) => SONORA_PREFIX + s.id);
const SAMPLES_BY_CATEGORY = SAMPLE_CATEGORIES.map((category) => ({
  category,
  ids: SAMPLE_LIBRARY.filter((s) => s.category === category).map(
    (s) => SONORA_PREFIX + s.id,
  ),
}));

export const display = (s: string) => {
  if (s.startsWith(SONORA_PREFIX)) {
    const def = SAMPLE_BY_ID.get(s.slice(SONORA_PREFIX.length));
    return def ? def.name : s.slice(SONORA_PREFIX.length);
  }
  return s.includes("|") ? s.split("|").slice(1).join("|") : s;
};

export const Wave = memo(function Wave({
  sound,
  t,
  c,
  bpm = 124,
}: {
  sound: string;
  t?: Track;
  c?: Clip;
  bpm?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (sound.startsWith(SONORA_PREFIX)) {
      const peaks = getSamplePeaks(sound.slice(SONORA_PREFIX.length), 96);
      function drawPeaks() {
        const w = (el.width = el.clientWidth * 2),
          h = (el.height = el.clientHeight * 2),
          ctx = el.getContext("2d")!;
        if (!w || !h) return;
        ctx.fillStyle = getComputedStyle(el).color;
        ctx.fillRect(0, h / 2, w, 1);
        const step = w / peaks.length,
          barW = Math.max(1.75, step * 0.62);
        for (let i = 0; i < peaks.length; i++) {
          const height = Math.max(2, Math.min(h * 0.94, peaks[i] * h * 0.9));
          ctx.fillRect(i * step, (h - height) / 2, barW, height);
        }
      }
      const ro = new ResizeObserver(drawPeaks);
      ro.observe(el);
      drawPeaks();
      return () => ro.disconnect();
    }
    const b = sample(sound),
      d = b.getChannelData(0);
    function draw() {
      const w = (el.width = el.clientWidth * 2),
        h = (el.height = el.clientHeight * 2),
        ctx = el.getContext("2d")!;
      ctx.fillStyle = getComputedStyle(el).color;
      const drum = drums.includes(sound),
        rate = b.sampleRate,
        dur = c ? (c.len * 15) / bpm : b.duration;
      const hits =
        c && t && drum ? events(t, c) : [{ x: c ? -c.offset : 0, v: 1 }];
      ctx.fillRect(0, h / 2, w, 1);
      for (const n of hits) {
        const start = (((n.x * 15) / bpm) * w) / dur,
          fac = (rate * dur) / w;
        for (
          let i = Math.max(0, Math.floor(start));
          i < Math.min(w, start + d.length / fac);
          i += 2
        ) {
          let peak = 0;
          const a = Math.max(0, Math.floor((i - start) * fac)),
            end = Math.min(d.length, a + fac * 2);
          for (let j = a; j < end; j += Math.max(1, Math.floor(fac / 75)))
            peak = Math.max(peak, Math.abs(d[j]));
          const height = Math.min(h, peak * h * (drum ? 1.55 : 1) * n.v);
          ctx.fillRect(i, (h - height) / 2, 1.75, height);
        }
      }
    }
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    draw();
    return () => ro.disconnect();
  }, [sound, t, c, bpm]);
  return <canvas ref={ref} />;
});

export default function Browser({
  files,
  add,
  upload,
  hide,
}: {
  files: string[];
  add: (s: string) => void;
  upload: () => void;
  hide: () => void;
}) {
  const [expanded, set] = useState(["Drum Samples", "Kicks"]),
    [query, search] = useState(""),
    [chosen, choose] = useState(drums[0]),
    [playing, play] = useState(false),
    [volume, level] = useState(0.7),
    [fav, favorite] = useState<string[]>(
      JSON.parse(localStorage.faves || "[]"),
    ),
    [recent, used] = useState<string[]>([]),
    node = useRef<AudioScheduledSourceNode | null>(null),
    sonoraTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sonoraTimer.current !== null) {
        clearTimeout(sonoraTimer.current);
      }
    };
  }, []);

  const sounds = [...drums, ...synths, ...files],
    allSounds = [...sounds, ...SONORA_IDS],
    selected = allSounds.includes(chosen) ? chosen : drums[0],
    sonoraDef = selected.startsWith(SONORA_PREFIX)
      ? SAMPLE_BY_ID.get(selected.slice(SONORA_PREFIX.length))
      : undefined,
    b = sonoraDef
      ? undefined
      : drums.includes(selected)
        ? sample(selected)
        : buffers.get(selected);

  function hear(s: string) {
    if (sonoraTimer.current !== null) {
      clearTimeout(sonoraTimer.current);
      sonoraTimer.current = null;
    }
    if (s.startsWith(SONORA_PREFIX)) {
      stopPreview();
      node.current = null;
      const id = s.slice(SONORA_PREFIX.length);
      const def = SAMPLE_BY_ID.get(id);
      choose(s);
      used((prev) => [s, ...prev.filter((x) => x !== s)].slice(0, 12));
      play(true);
      previewSample(id, volume);
      sonoraTimer.current = window.setTimeout(
        () => {
          sonoraTimer.current = null;
          play(false);
        },
        Math.max(150, Math.round((def?.duration ?? 0.5) * 1000)),
      );
      return;
    }
    choose(s);
    used((prev) => [s, ...prev.filter((x) => x !== s)].slice(0, 12));
    play(true);
    const n = (node.current = preview(
      track(s, 0),
      s.includes("Bass") ? 36 : 60,
      true,
      volume,
    ));
    n.onended = () => {
      if (node.current === n) play(false);
    };
  }

  function item(s: string) {
    const def = s.startsWith(SONORA_PREFIX)
      ? SAMPLE_BY_ID.get(s.slice(SONORA_PREFIX.length))
      : undefined;
    const meta = def
      ? def.bpm
        ? `${def.bpm}`
        : def.key ?? ""
      : "";
    return (
      <button
        className={"file " + (s === selected ? "on" : "")}
        key={s}
        title="Audition · Double-click to add track · Drag to timeline"
        draggable
        onDragStart={(e) => e.dataTransfer.setData("sound", s)}
        onClick={() => hear(s)}
        onDoubleClick={() => add(s)}
      >
        <AudioLines size={14} />
        <span>{display(s)}</span>
        {meta && (
          <small
            style={{
              marginLeft: "auto",
              fontSize: 10,
              color: s === selected ? "var(--accent)" : "#7f8599",
              opacity: s === selected ? 0.9 : 0.85,
              flexShrink: 0,
            }}
          >
            {meta}
          </small>
        )}
      </button>
    );
  }

  function folder(
    name: string,
    icon: React.ReactNode,
    list: string[],
    sub = false,
    key = name,
    count?: number,
  ) {
    const open = expanded.includes(key);
    return (
      <div key={key} className={sub ? "sub" : ""}>
        <button
          className="folder"
          onClick={() =>
            set(open ? expanded.filter((x) => x !== key) : [...expanded, key])
          }
        >
          {open ? <ChevronDown /> : <ChevronRight />}
          {icon || (open ? <FolderOpen /> : <Folder />)}
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
          {count !== undefined && (
            <small
              style={{
                marginLeft: "auto",
                fontSize: 10,
                color: "#7f8599",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {count}
            </small>
          )}
        </button>
        {open &&
          (key === "Drum Samples" ? (
            Object.entries({
              Kicks: drums.slice(0, 4),
              "Snares & Claps": drums.slice(4, 6),
              "Hi-Hats": drums.slice(6, 8),
              Percussion: drums.slice(8),
            }).map(([k, v]) => folder(k, null, v, true))
          ) : key === "Sample Library" ? (
            SAMPLES_BY_CATEGORY.map(({ category, ids }) =>
              folder(category, null, ids, true, "lib:" + category, ids.length),
            )
          ) : list.length ? (
            list.map(item)
          ) : (
            <small className="empty">No sounds yet</small>
          ))}
      </div>
    );
  }

  const q = query.trim().toLowerCase(),
    matches = q
      ? [
          ...sounds.filter((s) => display(s).toLowerCase().includes(q)),
          ...SAMPLE_LIBRARY.filter(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              s.category.toLowerCase().includes(q) ||
              (s.key && s.key.toLowerCase().includes(q)) ||
              (s.bpm !== undefined && `${s.bpm} bpm`.includes(q)) ||
              s.tags.some((tag) => tag.toLowerCase().includes(q)),
          ).map((s) => SONORA_PREFIX + s.id),
        ]
      : [];

  return (
    <aside className="landscape-touch-browser">
      <div className="bar">
        <b>Browser</b>
        <em />
        <button title="Hide browser (F2)" onClick={hide}>
          <PanelLeftClose />
        </button>
      </div>
      <label className="search">
        <Search />
        <input
          placeholder="Search sounds..."
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {query && (
          <button onClick={() => search("")}>
            <X />
          </button>
        )}
      </label>
      <div className="tree">
        {q ? (
          matches.length ? (
            matches.map(item)
          ) : (
            <small>No matching sounds</small>
          )
        ) : (
          <>
            {folder("Instruments", <KeyboardMusic color="#aa93ff" />, synths)}
            {folder("Drum Samples", <Drum color="#ff997b" />, drums)}
            {folder(
              `Sample Library (${SAMPLE_LIBRARY.length})`,
              <Library color="#42d4dd" />,
              SONORA_IDS,
              false,
              "Sample Library",
            )}
            {folder("Imported Files", <Folder color="#65c8fa" />, files)}
            {folder(
              "Favorites",
              <Star color="#ffcb66" />,
              fav.filter((x) => allSounds.includes(x)),
            )}
            {folder(
              "Recent",
              <History color="#6cd7bd" />,
              recent.filter((x) => allSounds.includes(x)),
            )}
          </>
        )}
      </div>
      <button className="import" onClick={upload}>
        <Upload /> Import Audio
      </button>
      <div className="preview">
        <div className="row">
          <Headphones size={15} />
          <strong>{display(selected)}</strong>
          <em />
          <button
            title="Favorite"
            onClick={() => {
              const f = fav.includes(selected)
                ? fav.filter((s) => s !== selected)
                : [...fav, selected];
              favorite(f);
              localStorage.faves = JSON.stringify(f);
            }}
          >
            <Star fill={fav.includes(selected) ? "#ffcb66" : "none"} />
          </button>
        </div>
        {b ? (
          <>
            <Wave sound={selected} />
            <small>
              {b.duration.toFixed(2)} s　·　{b.sampleRate / 1000} kHz　·　
              {b.numberOfChannels === 1 ? "Mono" : "Stereo"}
            </small>
          </>
        ) : sonoraDef ? (
          <>
            <Wave sound={selected} />
            <small>
              {sonoraDef.duration.toFixed(2)} s · 44.1 kHz · Mono
              {sonoraDef.bpm ? ` · ${sonoraDef.bpm} BPM` : ""}
              {sonoraDef.key ? ` · ${sonoraDef.key}` : ""}
            </small>
          </>
        ) : (
          <div className="synthLabel">Polyphonic synth</div>
        )}
        <div className="row">
          <button
            className="audition"
            title="Preview"
            onClick={() => {
              if (playing) {
                if (sonoraTimer.current !== null) {
                  clearTimeout(sonoraTimer.current);
                  sonoraTimer.current = null;
                }
                stopPreview();
                if (sonoraDef) previewSample(sonoraDef.id, 0);
                play(false);
              } else {
                hear(selected);
              }
            }}
          >
            {playing ? (
              <Square fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <Volume2 />
          <input
            aria-label="Preview volume"
            type="range"
            step=".01"
            max="1"
            value={volume}
            onChange={(e) => level(+e.target.value)}
          />
          <button title="Add to project" onClick={() => add(selected)}>
            <PanelsTopLeft />
          </button>
        </div>
      </div>
    </aside>
  );
}
