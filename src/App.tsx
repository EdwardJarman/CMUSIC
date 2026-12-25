import { useEffect, useRef, useState } from "react";
import { get, set } from "idb-keyval";
import {
  ArrowUpFromLine,
  AudioLines,
  Check,
  ChevronDown,
  Circle,
  CloudCheck,
  Download,
  FolderOpen,
  Headphones,
  LayoutPanelLeft,
  LoaderCircle,
  Metronome,
  PanelBottom,
  PanelLeft,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat2,
  Save,
  Settings2,
  SkipBack,
  Square,
  Undo2,
  Volume2,
  X,
} from "lucide-react";
import "./sonora/sonora.css";
import { SonoraWorkspace } from "./sonora/SonoraWorkspace";
import { SAMPLE_LIBRARY } from "./sonora/sampleLibrary";
import { getSampleBuffer } from "./sonora/sampleSynth";
import { sonoraEngine } from "./sonora/synthEngine";
import type { LayoutMode } from "./sonora/types";
import {
  demo,
  empty,
  beatKit,
  validate,
  Project,
  track,
  clip,
  uid,
  clamp,
  colors,
  drums,
  synths,
} from "./model";
import { engine, enable, preview, render, decode, buffers } from "./audio";
import Browser, { display } from "./Browser";
import Editors, { Meter, Patch, drag, tabs } from "./Editors";
import Arrangement, { split } from "./Arrangement";
const initial = demo();
function saveFile(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const pad = (n: number, len = 2) => String(Math.floor(n)).padStart(len, "0");
const messages = [
  "Click a sound to audition. Double-click to add it, or drag it onto a lane.",
  "Double-click empty timeline space to insert a pattern. Drag a clip to move it or its edges to trim. Alt-drag copies. Shift bypasses bar snapping.",
  "Double-click a clip to edit its linked pattern. All clips on a track share the pattern. Duplicate a track for independent edits.",
  "Piano Roll: click to draw, drag to move, drag the right edge to resize, right-click to remove. Play notes with A W S E D F T G Y H U J K.",
  "Space: play/pause · Enter: stop · L: loop · M: click · R: record to new track · P: pencil · Delete: remove clip",
  "F2: browser · F3: piano roll · F4: channel rack · F5: arrangement · F6: mixer · F7: instruments",
  "Ctrl/Cmd + S: save · O: open · Z: undo · Shift Z: redo · D: duplicate · Shift E: export",
  "Song plays the arrangement. Pattern repeats four bars of all track patterns. Export renders the song, not previews or the metronome.",
];
function audioBufferToWavBlob(buf: AudioBuffer): Blob {
  const sampleRate = buf.sampleRate;
  const numSamples = buf.length;
  const channels = buf.numberOfChannels;
  const mono = new Float32Array(numSamples);
  if (channels <= 1) {
    mono.set(buf.getChannelData(0));
  } else {
    for (let ch = 0; ch < channels; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < numSamples; i++) {
        mono[i] += data[i] / channels;
      }
    }
  }
  const dataSize = numSamples * 2;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, mono[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([out], { type: "audio/wav" });
}

function getInitialLayoutMode(): LayoutMode {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const layoutParam = params.get("layout")?.toLowerCase();
    if (layoutParam === "classic" || layoutParam === "studio") return "classic";
    if (layoutParam === "sonora" || layoutParam === "synth" || layoutParam === "beats") {
      return "sonora";
    }
    const viewParam = params.get("view")?.toLowerCase();
    if (viewParam === "studio" || viewParam === "classic") return "classic";
    if (viewParam === "beats" || viewParam === "sonora" || viewParam === "synth") {
      return "sonora";
    }
    const saved = localStorage.getItem("cmusic_layout_mode_v2");
    if (saved === "classic" || saved === "sonora") return saved;
  }
  return "classic";
}

export default function App() {
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(getInitialLayoutMode);
  const [p, project] = useState(initial),
    [ready, loaded] = useState(false),
    [saved, status] = useState("Ready"),
    [id, select] = useState(initial.tracks[0].id),
    [cid, choose] = useState(""),
    [tab, editor] = useState("Mixer"),
    [browser, show] = useState(
      () =>
        innerWidth > 760 &&
        !window.matchMedia("(orientation: landscape) and (max-height: 540px)").matches,
    ),
    [full, expand] = useState(false),
    [menu, popup] = useState(""),
    [modal, dialog] = useState(""),
    [zoom, setZoom] = useState(1),
    [tool, setTool] = useState(0),
    [height, resize] = useState(Number(localStorage.mixerHeight) || 0),
    [play, playing] = useState(false),
    [recording, rec] = useState(false),
    [clock, format] = useState(false),
    [pattern, mode] = useState(false),
    [loop, repeat] = useState(true),
    [click, metro] = useState(false),
    [bpm, tempo] = useState("124.00"),
    [rate, hz] = useState(44100),
    [busy, wait] = useState(""),
    [notice, notify] = useState(""),
    [audio, audioState] = useState(0),
    [accent, theme] = useState(localStorage.accent || "#a18aff");
  const history = useRef<Project[]>([]),
    future = useRef<Project[]>([]),
    input = useRef<HTMLInputElement>(null),
    openInput = useRef<HTMLInputElement>(null),
    timer = useRef(0),
    last = useRef(0),
    recorder = useRef<MediaRecorder | null>(null),
    latest = useRef(p),
    position = useRef<HTMLElement>(null);
  const t = p.tracks.find((a) => a.id === id) || p.tracks[0],
    c = t?.clips.find((a) => a.id === cid);
  function toast(s: string) {
    notify(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => notify(""), 3600);
  }
  function error(e: unknown) {
    toast(e instanceof Error ? e.message : "Operation failed");
  }
  function commit(next: Project, group = false) {
    if (!group || Date.now() - last.current > 320) {
      history.current.push(latest.current);
      if (history.current.length > 80) history.current.shift();
    }
    last.current = group ? Date.now() : 0;
    future.current = [];
    apply(next);
  }
  function apply(next: Project) {
    latest.current = next;
    engine.update(next);
    project(next);
    status("Unsaved");
  }
  const patch: Patch = (a, v) => {
    const now = latest.current;
    commit(
      {
        ...now,
        tracks: now.tracks.map((b) => (b.id === a.id ? { ...b, ...v } : b)),
      },
      Object.keys(v).some((k) =>
        [
          "volume",
          "pan",
          "cutoff",
          "attack",
          "delay",
          "reverb",
          "clips",
          "notes",
        ].includes(k),
      ),
    );
  };
  function undo(redo = false) {
    const q = redo ? future : history,
      r = redo ? history : future,
      n = q.current.pop();
    if (!n) return toast(redo ? "Nothing to redo" : "Nothing to undo");
    r.current.push(p);
    apply(n);
    last.current = 0;
  }
  function open(s: string) {
    editor(s);
    if (!s) expand(false);
  }
  function stop() {
    engine.pause(0);
    playing(false);
    if (recorder.current?.state === "recording") recorder.current.stop();
  }
  function switchLayout(next: LayoutMode) {
    if (next === layoutMode) return;
    if (layoutMode === "classic") {
      stop();
    } else {
      sonoraEngine.allNotesOff();
    }
    setLayoutMode(next);
    localStorage.setItem("cmusic_layout_mode_v2", next);
  }
  async function load(n: Project) {
    validate(n);
    for (const [key, url] of Object.entries(n.files)) {
      if (!url.startsWith("data:")) throw Error("Missing audio");
      await decode(key, url);
    }
    stop();
    history.current = [];
    future.current = [];
    apply(n);
    select(n.tracks[0]?.id || "");
    choose("");
    dialog("");
    setZoom(1);
    mode((engine.pattern = false));
  }
  useEffect(() => {
    let active = true;
    engine.update(initial);
    get<Project>("session")
      .then((n) => {
        if (active && n) return load(n);
      })
      .catch(error)
      .finally(() => {
        if (active) loaded(true);
      });
    return () => {
      active = false;
      engine.pause();
      recorder.current?.stream.getTracks().forEach((x) => x.stop());
    };
  }, []);
  useEffect(() => {
    tempo(p.bpm.toFixed(2));
    document.title = p.name + " — SONARA Studio";
  }, [p.bpm, p.name]);
  useEffect(() => {
    if (!ready) return;
    const h = setTimeout(() => {
      set("session", p)
        .then(() => {
          if (p === latest.current) status("Autosaved");
        })
        .catch(() => status("Autosave failed"));
    }, 550);
    return () => clearTimeout(h);
  }, [p, ready]);
  useEffect(() => {
    let f = 0,
      prev = -1;
    function draw() {
      const x = engine.now(),
        seconds = (x * 15) / p.bpm;
      const s = clock
        ? `${pad(seconds / 60)}:${pad(seconds % 60)}.${pad((seconds * 1000) % 1000, 3)}`
        : `${pad(x / 16 + 1, 3)}:${pad((x % 16) / 4 + 1)}:${pad((x % 4) * 240, 3)}`;
      if (position.current) position.current.textContent = s;
      const cursor = document.querySelector<HTMLElement>(".cursor");
      if (cursor) cursor.style.left = (x / (p.bars * 16)) * 100 + "%";
      const step = engine.running ? Math.floor(x) % 16 : -1;
      if (step !== prev) {
        document
          .querySelectorAll<HTMLElement>("[data-step]")
          .forEach((el) =>
            el.classList.toggle("lit", Number(el.dataset.step) === step),
          );
        prev = step;
      }
      if (play && !engine.running) {
        playing(false);
        if (recording) stop();
      }
      f = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(f);
  }, [clock, p.bpm, p.bars, play, recording, tab]);
  function start() {
    audioState(enable().sampleRate);
    engine.play();
    playing(true);
  }
  function toggle() {
    if (recording) return stop();
    if (engine.running) {
      engine.pause();
      playing(false);
    } else start();
  }
  function seek(x: number) {
    engine.seek(x % engine.length);
  }
  function changeBpm(v: number) {
    const b = clamp(Math.round((v || 124) * 100) / 100, 40, 260);
    commit({ ...p, bpm: b }, true);
    tempo(b.toFixed(2));
  }
  function add(s: string, x = 0) {
    if (s.startsWith("sonora:")) {
      const sampleId = s.slice("sonora:".length);
      const def = SAMPLE_LIBRARY.find((item) => item.id === sampleId);
      if (!def) {
        toast("Sample not found");
        return;
      }
      try {
        const ctx = enable();
        const buf = getSampleBuffer(ctx, def.id);
        const wavBlob = audioBufferToWavBlob(buf);
        void importAudio(wavBlob, def.name, x);
      } catch (e) {
        error(e);
      }
      return;
    }
    const a = track(s, p.tracks.length, display(s));
    a.clips = [clip(x, p.bars * 16 - x)];
    if (p.files[s])
      a.clips = [
        clip(
          x,
          Math.min(
            p.bars * 16 - x,
            Math.ceil((buffers.get(s)!.duration * p.bpm) / 15),
          ),
        ),
      ];
    else if (!drums.includes(s))
      a.notes = [{ x: 0, y: s.includes("Bass") ? 33 : 60, len: 4, v: 0.8 }];
    commit({ ...p, tracks: [...p.tracks, a] });
    select(a.id);
    choose(a.clips[0].id);
    dialog("");
    open(
      p.files[s] ? "Mixer" : drums.includes(s) ? "Channel Rack" : "Piano Roll",
    );
    setTimeout(
      () =>
        document
          .querySelector(".scroll .selected")
          ?.scrollIntoView({ block: "nearest" }),
      50,
    );
  }
  async function importAudio(file: Blob, name: string, x = 0) {
    try {
      wait("Decoding audio…");
      const key = uid() + "|" + name,
        url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      await decode(key, url);
      const n = latest.current,
        a = track(key, n.tracks.length, name),
        len = Math.ceil((buffers.get(key)!.duration * n.bpm) / 15);
      if (x + len > 4096) throw Error("Audio exceeds 256 bars");
      a.clips = [clip(x, len)];
      commit({
        ...n,
        bars: Math.max(n.bars, Math.ceil((x + len) / 16)),
        tracks: [...n.tracks, a],
        files: { ...n.files, [key]: url },
      });
      select(a.id);
      dialog("");
      toast("Added " + name);
      setTimeout(
        () =>
          document
            .querySelector(".scroll .selected")
            ?.scrollIntoView({ block: "nearest" }),
        50,
      );
    } catch {
      toast("Cannot decode audio. Try a shorter WAV or MP3 file.");
    } finally {
      wait("");
    }
  }
  async function record() {
    if (recording) return stop();
    try {
      if (!navigator.mediaDevices) throw Error();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          autoGainControl: false,
          noiseSuppression: false,
          echoCancellation: false,
        },
      });
      const r = (recorder.current = new MediaRecorder(stream)),
        data: Blob[] = [];
      const x = Math.floor(engine.now());
      r.ondataavailable = (e) => data.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((a) => a.stop());
        rec(false);
        void importAudio(
          new Blob(data, { type: r.mimeType }),
          "Take " + (p.tracks.length + 1),
          x,
        );
      };
      r.start();
      rec(true);
      start();
    } catch {
      toast(
        "Microphone unavailable. Allow microphone access on HTTPS, then retry.",
      );
    }
  }
  function save() {
    set("session", p)
      .then(() => status("Saved"))
      .catch(error);
    saveFile(
      new Blob([JSON.stringify(p)], { type: "application/json" }),
      p.name + ".sonara",
    );
  }
  function duplicate() {
    if (!t) return;
    if (c) {
      if (c.x + c.len * 2 > 4096) return toast("Project limit: 256 bars");
      const a = { ...c, id: uid(), x: c.x + c.len };
      commit({
        ...p,
        bars: Math.max(p.bars, Math.ceil((a.x + a.len) / 16)),
        tracks: p.tracks.map((x) =>
          x === t ? { ...x, clips: [...x.clips, a] } : x,
        ),
      });
      choose(a.id);
    } else duplicateTrack();
  }
  function duplicateTrack() {
    if (!t) return;
    const a = {
      ...t,
      name: t.name + " copy",
      id: uid(),
      clips: t.clips.map((x) => ({ ...x, id: uid() })),
    };
    commit({ ...p, tracks: [...p.tracks, a] });
    select(a.id);
    dialog("");
  }
  function remove() {
    if (c) {
      patch(t, { clips: t.clips.filter((x) => x !== c) });
      choose("");
    } else toast("Select a clip first");
  }
  const magnify = (v: number) => setZoom(clamp(v, 0.2, 8)),
    upload = () => input.current?.click(),
    toggleBrowser = () => show(!browser),
    changeMode = () => {
      mode((engine.pattern = !pattern));
      seek(0);
    };
  const menus: Record<string, Record<string, () => void>> = {
    File: {
      "New Project": () => dialog("New Project"),
      "Open Project…": () => openInput.current?.click(),
      "Save Project": save,
      "Import Audio…": upload,
      "Export WAV…": () => dialog("Export Audio"),
      "Project Settings": () => dialog("Project Settings"),
    },
    Edit: {
      Undo: () => undo(),
      Redo: () => undo(true),
      Duplicate: duplicate,
      "Delete Clip": remove,
      "Split at Playhead": () =>
        c
          ? split(t, c, Math.round(engine.now()), patch)
          : toast("Select a clip first"),
    },
    Add: {
      "Add Track…": () => dialog("Add Track"),
      "Drum Track": () => add(drums[0]),
      "Synth Track": () => add("Aurora"),
      "Import Audio…": upload,
    },
    View: {
      Browser: toggleBrowser,
      Arrangement: () => open(""),
      ...Object.fromEntries(tabs.map((s) => [s, () => open(s)])),
      "Full Screen": () =>
        document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen().catch(error),
    },
    Tools: {
      Metronome: () => metro((engine.click = !click)),
      "Record Audio": record,
      "Loop Playback": () => {
        engine.setLoop(!loop);
        repeat(!loop);
      },
      "Project Settings": () => dialog("Project Settings"),
    },
    Help: {
      "Studio Guide": () => dialog("Studio Guide"),
      "Keyboard Shortcuts": () => dialog("Studio Guide"),
    },
  };
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        popup("");
        dialog("");
        return;
      }
      if (
        modal ||
        busy ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      )
        return;
      const k = e.key.toLowerCase();
      if (layoutMode === "sonora") {
        if (e.metaKey || e.ctrlKey) {
          const globalCommands: Record<string, () => void> = {
            s: save,
            o: menus.File["Open Project…"],
            n: menus.File["New Project"],
            e: menus.File["Export WAV…"],
          };
          if (globalCommands[k]) {
            e.preventDefault();
            if (!e.repeat) globalCommands[k]();
          }
        }
        return;
      }
      const commands: Record<string, () => void> =
        e.metaKey || e.ctrlKey
          ? {
              s: save,
              z: () => undo(e.shiftKey),
              y: () => undo(true),
              d: duplicate,
              o: menus.File["Open Project…"],
              n: menus.File["New Project"],
              e: menus.File["Export WAV…"],
            }
          : {
              " ": toggle,
              enter: stop,
              r: record,
              l: menus.Tools["Loop Playback"],
              m: menus.Tools.Metronome,
              p: () => setTool(tool === 1 ? 0 : 1),
              delete: remove,
              backspace: remove,
              "+": () => magnify(zoom * 1.25),
              "=": () => magnify(zoom * 1.25),
              "-": () => magnify(zoom / 1.25),
              f2: toggleBrowser,
              f3: () => open("Piano Roll"),
              f4: () => open("Channel Rack"),
              f5: () => open(""),
              f6: () => open("Mixer"),
              f7: () => open("Instruments"),
            };
      if (commands[k]) {
        e.preventDefault();
        if (!e.repeat) commands[k]();
      } else if (
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        t &&
        "awsedftgyhujk".includes(k)
      )
        preview(t, 60 + "awsedftgyhujk".indexOf(k));
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!ready) return <div className="loading">Opening SONARA…</div>;
  return (
    <main
      style={
        {
          "--accent": accent,
          "--mix": height ? height + "px" : undefined,
        } as React.CSSProperties
      }
      onClick={() => popup("")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) void importAudio(file, file.name);
      }}
    >
      <input
        hidden
        type="file"
        ref={input}
        accept="audio/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void importAudio(file, file.name);
          e.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        ref={openInput}
        accept=".sonara"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file)
            try {
              await load(JSON.parse(await file.text()));
            } catch {
              toast("Invalid or damaged SONARA project");
            }
          e.target.value = "";
        }}
      />
      <header className="top row landscape-touch-top">
        <div className="logo">
          <svg viewBox="0 0 40 36" width="35" height="34">
            <g
              stroke="currentColor"
              strokeWidth="4.2"
              strokeLinecap="round"
              transform="skewX(-12) translate(5 0)"
            >
              {[9, 19, 25, 20, 27, 19, 9].map((h, i) => (
                <path
                  key={i}
                  d={`M${i * 5.4 + 2} ${(36 - h) / 2 + (i === 2 ? -3 : i === 4 ? 3 : 0)}v${h}`}
                />
              ))}
            </g>
          </svg>
          SONARA
        </div>
        <nav>
          {Object.entries(menus).map(([name, items]) => (
            <div key={name}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  popup(menu === name ? "" : name);
                }}
              >
                {name}
              </button>
              {menu === name && (
                <div className="menu">
                  {Object.entries(items).map(([key, fn]) => (
                    <button onClick={() => fn()} key={key}>
                      {key}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="divider view-switch-div" />
        <div className="view-switch" role="tablist" aria-label="Workspace View">
          <button
            type="button"
            role="tab"
            aria-selected={layoutMode === "classic"}
            className={layoutMode === "classic" ? "on" : ""}
            onClick={() => switchLayout("classic")}
          >
            Studio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={layoutMode === "sonora"}
            className={layoutMode === "sonora" ? "on" : ""}
            onClick={() => switchLayout("sonora")}
          >
            Synth &amp; Beats
          </button>
        </div>
        <em />
        <button className="project" onClick={() => dialog("Project Settings")}>
          <span>{p.name}</span>
          <ChevronDown />
          <CloudCheck />
        </button>
        <em />
        <div className="row right">
          <button
            title="Browser (F2)"
            onClick={toggleBrowser}
            className={browser ? "accent" : ""}
          >
            <PanelLeft />
          </button>
          <button
            title="Editor"
            onClick={() => open(tab ? "" : "Mixer")}
            className={tab ? "accent" : ""}
          >
            <PanelBottom />
          </button>
          <button
            title="Project settings"
            onClick={() => dialog("Project Settings")}
          >
            <Settings2 />
          </button>
          <div className="divider" />
          <button title="Save project" onClick={save}>
            <Save />
          </button>
          <button
            className="primary landscape-touch-export"
            onClick={() => dialog("Export Audio")}
          >
            <ArrowUpFromLine /> <span>Export</span>
          </button>
        </div>
      </header>
      {layoutMode === "sonora" ? (
        <SonoraWorkspace
          embedded
          bpm={p.bpm}
          onBpmChange={changeBpm}
          onSwitchLayout={switchLayout}
          browserOpen={browser}
          onToggleBrowser={toggleBrowser}
          onAddSampleToStudio={(sample) => add("sonora:" + sample.id)}
        />
      ) : (
        <>
      <div className="transport row landscape-touch-transport">
        <div className="undo row">
          <button title="Undo" onClick={() => undo()}>
            <Undo2 />
          </button>
          <button title="Redo" onClick={() => undo(true)}>
            <Redo2 />
          </button>
        </div>
        <div className="divider" />
        <button
          className="mode"
          title="Toggle Song / Pattern"
          onClick={changeMode}
        >
          {pattern ? "Pattern" : "Song"}
          <ChevronDown />
        </button>
        <em />
        <div className="controls row">
          <button title="Return to start" onClick={() => seek(0)}>
            <SkipBack fill="currentColor" />
          </button>
          <button title="Stop (Enter)" onClick={stop}>
            <Square fill="currentColor" />
          </button>
          <button
            title="Play / Pause (Space)"
            className={"play " + (play ? "playing" : "")}
            onClick={toggle}
          >
            {play ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <button
            className={recording ? "recording" : "record"}
            title="Record microphone to new track (R)"
            onClick={record}
          >
            <Circle fill="currentColor" />
          </button>
          <button
            title="Loop (L)"
            className={loop ? "on" : ""}
            onClick={menus.Tools["Loop Playback"]}
          >
            <Repeat2 />
          </button>
        </div>
        <div className="digital row">
          <button title="Switch bars / time" onClick={() => format(!clock)}>
            <strong ref={position}>001:01:000</strong>
          </button>
          <label title="Tempo · Drag vertically, scroll or type">
            <input
              aria-label="BPM"
              value={bpm}
              onPointerDown={(e) => {
                const input = e.currentTarget;
                let moved = false;
                drag(
                  e,
                  (_, y) => {
                    if (Math.abs(y) > 2) {
                      moved = true;
                      changeBpm(
                        p.bpm - Math.round(y / 2) * (e.shiftKey ? 0.1 : 1),
                      );
                    }
                  },
                  () => {
                    if (!moved) {
                      input.focus();
                      input.select();
                    }
                  },
                );
              }}
              onChange={(e) => tempo(e.target.value)}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              onBlur={() => changeBpm(+bpm)}
              onWheel={(e) =>
                changeBpm(p.bpm - Math.sign(e.deltaY) * (e.shiftKey ? 0.1 : 1))
              }
            />{" "}
            BPM
          </label>
          <span>4/4</span>
        </div>
        <button
          title="Metronome (M)"
          className={click ? "on" : ""}
          onClick={menus.Tools.Metronome}
        >
          <Metronome />
        </button>
        <em />
        <div className="out row">
          <Volume2 />
          <input
            type="range"
            title="Master volume"
            max="1.5"
            step=".01"
            value={p.master}
            onChange={(e) => commit({ ...p, master: +e.target.value }, true)}
          />
          <Meter />
        </div>
      </div>
      <div className="workspace">
        {browser && (
          <>
            <div className="mobile-browser-backdrop" onClick={toggleBrowser} />
            <Browser
              files={Object.keys(p.files)}
              add={add}
              upload={upload}
              hide={toggleBrowser}
            />
          </>
        )}
        <div className={"work landscape-touch-work " + (full ? "full" : "")}>
          {!full && (
            <Arrangement
              {...{
                p,
                t,
                patch,
                select,
                cid,
                choose,
                open,
                zoom,
                magnify,
                tool,
                setTool,
                browser,
                seek,
              }}
              settings={(s) => {
                select(s);
                dialog("Track Settings");
              }}
              add={() => dialog("Add Track")}
              drop={add}
              toggle={toggleBrowser}
            />
          )}
          {tab && (
            <Editors
              {...{ p, t, patch, select, tab, open, add, full }}
              expand={() => expand(!full)}
              resize={(e) => {
                const h = e.currentTarget.parentElement!.clientHeight;
                drag(e, (_, dy) => {
                  const n = clamp(h - dy, 190, innerHeight * 0.67);
                  resize(n);
                  localStorage.mixerHeight = n;
                });
              }}
              master={(master) => commit({ ...p, master }, true)}
            />
          )}
        </div>
      </div>
      <footer className="row">
        <i />
        {recording
          ? "Recording"
          : audio
            ? "Audio Engine Active"
            : "Audio Engine Ready"}
        <div className="divider" />
        {audio ? audio / 1000 + " kHz" : "Web Audio"}
        <span>4/4</span>
        <span>{p.bars} bars</span>
        <em />
        <Headphones /> Stereo Out <div className="divider" />
        <CloudCheck /> {saved}
      </footer>
        </>
      )}
      {notice && <div className="toast">{notice}</div>}
      {(modal || busy) && (
        <div
          className="overlay"
          onMouseDown={() => {
            if (!busy) dialog("");
          }}
        >
          <section className="dialog" onMouseDown={(e) => e.stopPropagation()}>
            <div className="row">
              <AudioLines className="accent" />
              <h2>{busy || modal}</h2>
              <em />
              {busy ? (
                <LoaderCircle />
              ) : (
                <button title="Close" onClick={() => dialog("")}>
                  <X />
                </button>
              )}
            </div>
            {!busy && (
              <>
                {modal === "Studio Guide" &&
                  messages.map((m) => <p key={m}>{m}</p>)}
                {modal === "Project Settings" && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      commit({
                        ...p,
                        name: String(data.get("name")).trim() || "Untitled",
                        bars: Number(data.get("bars")),
                      });
                      dialog("");
                    }}
                  >
                    <label>
                      Project name
                      <input required name="name" defaultValue={p.name} />
                    </label>
                    <label>
                      Song length (bars)
                      <input
                        type="number"
                        name="bars"
                        min={Math.max(
                          1,
                          ...p.tracks.flatMap((a) =>
                            a.clips.map((c) => Math.ceil((c.x + c.len) / 16)),
                          ),
                        )}
                        max={256}
                        defaultValue={p.bars}
                      />
                    </label>
                    <label>
                      Accent
                      <input
                        type="color"
                        value={accent}
                        onChange={(e) => {
                          theme(e.target.value);
                          localStorage.accent = e.target.value;
                        }}
                      />
                    </label>
                    <button className="primary">Apply</button>
                  </form>
                )}
                {modal === "Track Settings" && t && (
                  <>
                    <label>
                      Name
                      <input
                        value={t.name}
                        onChange={(e) => patch(t, { name: e.target.value })}
                      />
                    </label>
                    <div className="swatches">
                      {colors.map((color) => (
                        <button
                          key={color}
                          style={{ background: color }}
                          onClick={() => patch(t, { color })}
                        >
                          {t.color === color && <Check />}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        dialog("");
                        open("Instruments");
                      }}
                    >
                      Sound & effects
                    </button>
                    <button onClick={duplicateTrack}>Duplicate track</button>
                    {c && (
                      <>
                        <button
                          onClick={() => {
                            duplicate();
                            dialog("");
                          }}
                        >
                          Duplicate clip
                        </button>
                        <button
                          onClick={() => {
                            remove();
                            dialog("");
                          }}
                        >
                          Delete clip
                        </button>
                      </>
                    )}
                    <button
                      className="danger"
                      onClick={() => {
                        commit({
                          ...p,
                          tracks: p.tracks.filter((a) => a !== t),
                        });
                        dialog("");
                      }}
                    >
                      Delete track
                    </button>
                  </>
                )}
                {modal === "New Project" && (
                  <>
                    <p>
                      This replaces your current session. Save a project file
                      first to keep it.
                    </p>
                    <button onClick={save}>
                      <Save />
                      Save current project
                    </button>
                    <button onClick={() => load(empty())}>
                      <Plus /> Empty Project
                    </button>
                    <button
                      onClick={async () => {
                        await load(beatKit());
                        open("Channel Rack");
                        mode((engine.pattern = true));
                      }}
                    >
                      <AudioLines /> Blank Drum Kit · 8 sounds
                    </button>
                    <button onClick={() => load(demo())}>
                      <LayoutPanelLeft /> Midnight Motion · Demo
                    </button>
                    <button onClick={() => openInput.current?.click()}>
                      <FolderOpen />
                      Open .sonara project
                    </button>
                  </>
                )}
                {modal === "Add Track" && (
                  <>
                    <button className="primary" onClick={upload}>
                      Import Audio
                    </button>
                    <p>DRUMS</p>
                    <div className="options">
                      {drums.map((s) => (
                        <button key={s} onClick={() => add(s)}>
                          {s}
                        </button>
                      ))}
                    </div>
                    <p>INSTRUMENTS</p>
                    <div className="options">
                      {synths.map((s) => (
                        <button key={s} onClick={() => add(s)}>
                          {s}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {modal === "Export Audio" && (
                  <>
                    <p>
                      {p.name} · {p.bars} bars ·{" "}
                      {((p.bars * 240) / p.bpm).toFixed(2)} seconds
                    </p>
                    <label>
                      Format <strong>WAV · Stereo · 16-bit PCM</strong>
                    </label>
                    <label>
                      Sample rate
                      <select
                        value={rate}
                        onChange={(e) => hz(+e.target.value)}
                      >
                        {[44100, 48000, 88200, 96000].map((r) => (
                          <option value={r} key={r}>
                            {r / 1000} kHz
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="primary"
                      onClick={async () => {
                        try {
                          wait("Rendering song…");
                          saveFile(await render(p, rate), p.name + ".wav");
                          dialog("");
                          toast("WAV export complete");
                        } catch (e) {
                          error(e);
                        } finally {
                          wait("");
                        }
                      }}
                    >
                      <Download />
                      Export WAV
                    </button>
                  </>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
