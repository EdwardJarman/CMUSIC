import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  ChevronDown,
  Grid2X2,
  KeyboardMusic,
  Maximize2,
  Minimize2,
  Plus,
  SlidersVertical,
  SquareActivity,
  X,
} from "lucide-react";
import { clamp, drums, synths, Track, Project, Note, clip } from "./model";
import { engine, preview } from "./audio";
import { display } from "./Browser";
export type Patch = (t: Track, v: Partial<Track>) => void;
export function drag(
  e: React.PointerEvent,
  move: (dx: number, dy: number, ev: PointerEvent) => void,
  end = () => {},
) {
  e.stopPropagation();
  e.preventDefault();
  const fn = (ev: PointerEvent) =>
    move(ev.clientX - e.clientX, ev.clientY - e.clientY, ev);
  function done() {
    window.removeEventListener("pointermove", fn);
    end();
  }
  window.addEventListener("pointermove", fn);
  window.addEventListener("pointerup", done, { once: true });
}
export function MS({ t, patch }: { t: Track; patch: Patch }) {
  return (
    <div className="ms" onClick={(e) => e.stopPropagation()}>
      <button
        title={"Mute " + t.name}
        className={t.mute ? "muted" : ""}
        onClick={() => patch(t, { mute: !t.mute })}
      >
        M
      </button>
      <button
        title={"Solo " + t.name}
        className={t.solo ? "solo" : ""}
        onClick={() => patch(t, { solo: !t.solo })}
      >
        S
      </button>
    </div>
  );
}
export function Meter({ id = "master" }: { id?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const d = new Float32Array(1024),
      levels = [0, 0];
    function draw() {
      const g = engine.g,
        meters = (id === "master" ? g?.master : g?.channels.get(id))?.meters;
      for (let i = 0; i < 2; i++) {
        let peak = 0;
        if (meters) {
          meters[i].getFloatTimeDomainData(d);
          for (const x of d) peak = Math.max(peak, Math.abs(x));
        }
        levels[i] = Math.max(
          levels[i] - 0.038,
          clamp(1 + Math.log10(peak) / 2.5, 0, 1),
        );
        ref.current?.style.setProperty("--v" + i, levels[i] * 100 + "%");
      }
      frame = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(frame);
  }, [id]);
  return (
    <div className="meter" ref={ref}>
      <i />
      <i />
    </div>
  );
}
function Fader({
  value,
  change,
  horizontal,
}: {
  value: number;
  change: (v: number) => void;
  horizontal?: boolean;
}) {
  const db = value ? 20 * Math.log10(value) : -Infinity,
    pct = 100 * Math.sqrt(value / 1.5);
  if (horizontal) {
    return (
      <div className="fader landscape-mixer-fader" title={db.toFixed(1) + " dB"}>
        <div
          className="rail landscape-mixer-rail"
          onDoubleClick={() => change(1)}
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const update = (x: number) =>
              change(1.5 * clamp((x - r.left) / r.width, 0, 1) ** 2);
            update(e.clientX);
            drag(e, (dx) => update(e.clientX + dx));
          }}
        >
          <i style={{ left: pct + "%" }} />
        </div>
      </div>
    );
  }
  return (
    <div className="fader" title={db.toFixed(1) + " dB"}>
      <div
        className="rail"
        onDoubleClick={() => change(1)}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const update = (y: number) =>
            change(1.5 * clamp(1 - (y - r.top) / r.height, 0, 1) ** 2);
          update(e.clientY);
          drag(e, (_, y) => update(e.clientY + y));
        }}
      >
        <i style={{ bottom: pct + "%" }} />
      </div>
      <span>{db === -Infinity ? "−∞" : db.toFixed(1)}</span>
    </div>
  );
}
function Pan({ t, patch }: { t: Track; patch: Patch }) {
  const set = (n: number) => patch(t, { pan: clamp(n, -1, 1) });
  return (
    <button
      className="knob"
      title={"Pan " + Math.round(t.pan * 100) + " · Drag up/down"}
      onPointerDown={(e) =>
        drag(e, (_, y) => set(t.pan - y / (e.shiftKey ? 500 : 65)))
      }
      onDoubleClick={() => set(0)}
      onWheel={(e) => set(t.pan - Math.sign(e.deltaY) * 0.05)}
      style={{ transform: `rotate(${t.pan * 135}deg)` }}
    />
  );
}
export const tabs = ["Mixer", "Channel Rack", "Piano Roll", "Instruments"];
const COMPACT_LANDSCAPE =
  typeof window !== "undefined" &&
  window.matchMedia("(orientation: landscape) and (max-height: 540px)").matches;
const ROW = COMPACT_LANDSCAPE ? 13 : 17;
const noteName = (y: number) =>
  ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][y % 12] +
  (Math.floor(y / 12) - 1);
function Piano({ t, patch }: { t: Track; patch: Patch }) {
  const [idx, select] = useState(0),
    ref = useRef<HTMLDivElement>(null);
  const n = t.notes[idx],
    cols = t.period;
  useEffect(() => {
    if (ref.current)
      ref.current.scrollTop =
        (96 - (t.notes[0]?.y || 60)) * ROW - ref.current.clientHeight / 2;
  }, [t.id]);
  function update(i: number, v: Partial<Note>) {
    patch(t, { notes: t.notes.map((a, j) => (i === j ? { ...a, ...v } : a)) });
  }
  function remove(i: number) {
    patch(t, { notes: t.notes.filter((_, j) => j !== i) });
  }
  return (
    <div className="piano">
      <div className="row">
        <strong style={{ color: t.color }}>{t.name}</strong> · {cols / 16} bar
        loop <em />
        {n && (
          <>
            {noteName(n.y)}　Velocity
            <input
              type="range"
              value={n.v}
              min=".01"
              max="1"
              step=".01"
              onChange={(e) => update(idx, { v: +e.target.value })}
            />
            <button onClick={() => remove(idx)}>Delete note</button>
          </>
        )}
      </div>
      <div className="notes" ref={ref}>
        <div style={{ minWidth: `calc(${cols} * var(--pr-step, ${ROW}px) + 55px)` }}>
          {Array.from({ length: 73 }, (_, i) => 96 - i).map((y) => (
            <div
              key={y}
              className={
                "noteRow " + (noteName(y).includes("♯") ? "black" : "")
              }
            >
              <button onClick={() => preview(t, y)}>{noteName(y)}</button>
              <div
                style={{ backgroundSize: 100 / cols + "% 100%" }}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect(),
                    x = Math.floor(((e.clientX - r.left) * cols) / r.width);
                  select(t.notes.length);
                  patch(t, {
                    notes: [
                      ...t.notes,
                      { x, y, v: 0.8, len: Math.min(2, cols - x) },
                    ],
                    clips: t.clips.length ? t.clips : [clip(0, cols)],
                  });
                  preview(t, y);
                }}
              >
                {t.notes.map(
                  (a, j) =>
                    a.y === y && (
                      <i
                        key={j}
                        title="Drag to move · Drag right edge to resize · Right-click to delete"
                        style={{
                          left: (a.x / cols) * 100 + "%",
                          width: (a.len / cols) * 100 + "%",
                          background: t.color,
                          opacity: 0.5 + a.v * 0.5,
                          outline: idx === j ? "1px solid white" : "",
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          remove(j);
                        }}
                        onPointerDown={(e) => {
                          select(j);
                          preview(t, y);
                          const r = e.currentTarget.getBoundingClientRect(),
                            resize = e.clientX > r.right - 7,
                            step = r.width / a.len;
                          drag(e, (dx, dy) =>
                            update(
                              j,
                              resize
                                ? {
                                    len: clamp(
                                      a.len + Math.round(dx / step),
                                      1,
                                      cols - a.x,
                                    ),
                                  }
                                : {
                                    x: clamp(
                                      a.x + Math.round(dx / step),
                                      0,
                                      cols - a.len,
                                    ),
                                    y: clamp(y - Math.round(dy / ROW), 24, 96),
                                  },
                            ),
                          );
                        }}
                      >
                        {noteName(y)}
                      </i>
                    ),
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
export default function Editors({
  p,
  patch,
  t,
  select,
  master,
  tab,
  open,
  add,
  full,
  expand,
  resize,
}: {
  p: Project;
  patch: Patch;
  t?: Track;
  select: (s: string) => void;
  master: (v: number) => void;
  tab: string;
  open: (s: string) => void;
  add: (s: string) => void;
  full: boolean;
  expand: () => void;
  resize: (e: React.PointerEvent) => void;
}) {
  const [sound, set] = useState(drums[0]);
  const kit = p.tracks.filter((x) => drums.includes(x.sound));
  const [landscape] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(orientation: landscape) and (max-height: 540px)").matches,
  );
  return (
    <section className="editors">
      <div className="resizer" onPointerDown={resize} />
      <div className="tabs bar">
        {tabs.map((s, i) => {
          const Icon = [
            SlidersVertical,
            Grid2X2,
            KeyboardMusic,
            SquareActivity,
          ][i];
          return (
            <button
              key={s}
              className={tab === s ? "active" : ""}
              onClick={() => open(s)}
            >
              <Icon />
              {s}
            </button>
          );
        })}
        <em />
        <button title="Expand editor" onClick={expand}>
          {full ? <Minimize2 /> : <Maximize2 />}
        </button>
        <button title="Hide editor" onClick={() => open("")}>
          <X />
        </button>
      </div>
      {tab === "Mixer" ? (
        <div className={"console" + (landscape ? " landscape-mixer" : "")}>
          {p.tracks.map((a) => (
            <div
              className={"strip " + (t === a ? "selected" : "")}
              key={a.id}
              style={{ "--color": a.color } as React.CSSProperties}
              onClick={() => select(a.id)}
            >
              <strong title={a.name}>{a.name}</strong>
              <Pan t={a} patch={patch} />
              <div className="level">
                <Fader
                  value={a.volume}
                  change={(volume) => patch(a, { volume })}
                  horizontal={landscape}
                />
                <Meter id={a.id} />
              </div>
              <MS t={a} patch={patch} />
            </div>
          ))}
          <div className="strip master">
            <strong>Master</strong>
            <div className="level">
              <Fader value={p.master} change={master} horizontal={landscape} />
              <div className="scale">
                +3
                <br />0<br />
                −6
                <br />
                −12
                <br />
                −24
                <br />
                −∞
              </div>
              <Meter />
            </div>
            <AudioLines size={17} />
          </div>
        </div>
      ) : tab === "Channel Rack" ? (
        <div className="rack">
          <div className="row">
            16 STEPS <em />
            <select value={sound} onChange={(e) => set(e.target.value)}>
              {drums.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button onClick={() => add(sound)}>
              <Plus /> Add drum
            </button>
          </div>
          {kit.map((a) => (
            <div key={a.id} className="steps">
              <button style={{ color: a.color }} onClick={() => preview(a)}>
                {a.name}
              </button>
              <MS t={a} patch={patch} />
              {Array.from({ length: 16 }, (_, x) => {
                const hit = a.notes.some((n) => n.x === x);
                return (
                  <button
                    aria-label={`${a.name} step ${x + 1}`}
                    data-step={x}
                    key={x}
                    style={{ background: hit ? a.color : "" }}
                    onClick={() => {
                      if (!hit) preview(a);
                      patch(a, {
                        notes: hit
                          ? a.notes.filter((n) => n.x !== x)
                          : [...a.notes, { x, y: 60, v: 0.86, len: 1 }],
                        clips: a.clips.length
                          ? a.clips
                          : [clip(0, p.bars * 16)],
                      });
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      ) : !t ? (
        <button className="empty" onClick={() => add("Aurora")}>
          + Add synth track
        </button>
      ) : tab === "Piano Roll" ? (
        p.files[t.sound] ? (
          <div className="empty">
            Select a drum or synth track to edit notes.
          </div>
        ) : (
          <Piano key={t.id} t={t} patch={patch} />
        )
      ) : (
        <div className="instrument">
          <div className="row">
            <strong style={{ color: t.color }}>{t.name}</strong>
            <ChevronDown />
            <select
              value={t.sound}
              onChange={(e) => patch(t, { sound: e.target.value })}
            >
              {(p.files[t.sound]
                ? [t.sound]
                : drums.includes(t.sound)
                  ? drums
                  : synths
              ).map((s) => (
                <option key={s} value={s}>
                  {display(s)}
                </option>
              ))}
            </select>
            <em />
            <button onClick={() => add("Aurora")}>+ Add synth</button>
          </div>
          <div className="params">
            {(
              ["volume", "pan", "cutoff", "attack", "delay", "reverb"] as const
            ).map(
              (k) =>
                ((k !== "attack" && k !== "cutoff") ||
                  synths.includes(t.sound)) && (
                  <label key={k}>
                    {k} <small>{t[k].toFixed(2)}</small>
                    <input
                      type="range"
                      min={k === "pan" ? -1 : k === "cutoff" ? 80 : 0}
                      max={k === "volume" ? 1.5 : k === "cutoff" ? 16000 : 1}
                      step={k === "cutoff" ? 1 : 0.001}
                      value={t[k]}
                      onChange={(e) => patch(t, { [k]: +e.target.value })}
                    />
                  </label>
                ),
            )}
          </div>
          <div className="keys">
            {Array.from({ length: 25 }, (_, i) => i + 48).map((y) => (
              <button
                key={y}
                className={noteName(y).includes("♯") ? "black" : ""}
                onPointerDown={() => preview(t, y)}
              >
                {noteName(y)}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
