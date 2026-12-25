import { useState } from "react";
import {
  AudioLines,
  ChevronDown,
  CircleDot,
  Disc3,
  Drum,
  Eraser,
  KeyboardMusic,
  Magnet,
  Minus,
  MousePointer2,
  Music2,
  Pencil,
  Plus,
  Scissors,
  Waves,
  ZoomIn,
  PanelLeftOpen,
  Ellipsis,
  ChartNoAxesGantt,
} from "lucide-react";
import { Track, Clip, Project, events, drums, clamp, clip, uid } from "./model";
import { Patch, MS, drag } from "./Editors";
import { Wave } from "./Browser";
export const tools = ["Pointer", "Pencil", "Eraser", "Split"];
export function split(t: Track, c: Clip, x: number, patch: Patch) {
  if (x > c.x && x < c.x + c.len)
    patch(t, {
      clips: t.clips.flatMap((a) =>
        a === c
          ? [
              { ...c, len: x - c.x },
              { ...clip(x, c.len + c.x - x), offset: c.offset + x - c.x },
            ]
          : [a],
      ),
    });
}
function Mini({ t, c, bpm }: { t: Track; c: Clip; bpm: number }) {
  if (drums.includes(t.sound) || t.sound.includes("|"))
    return <Wave sound={t.sound} t={t} c={c} bpm={bpm} />;
  const lo = Math.min(...t.notes.map((n) => n.y)),
    hi = Math.max(...t.notes.map((n) => n.y));
  return (
    <svg
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      viewBox="0 0 100 30"
    >
      {events(t, c).map((n, i) => (
        <rect
          key={i}
          x={(100 * n.x) / c.len}
          y={2 + (23 * (hi - n.y)) / Math.max(1, hi - lo)}
          width={Math.max(0.4, (100 * n.len) / c.len - 0.38)}
          height={2.8}
          rx=".25"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}
export default function Arrangement({
  p,
  t,
  patch,
  select,
  cid,
  choose,
  settings,
  add,
  drop,
  open,
  seek,
  zoom,
  magnify,
  tool,
  setTool,
  browser,
  toggle,
}: {
  p: Project;
  t?: Track;
  patch: Patch;
  select: (id: string) => void;
  cid: string;
  choose: (s: string) => void;
  settings: (id: string) => void;
  add: () => void;
  drop: (s: string, x: number) => void;
  open: (s: string) => void;
  seek: (x: number) => void;
  zoom: number;
  magnify: (n: number) => void;
  tool: number;
  setTool: (n: number) => void;
  browser: boolean;
  toggle: () => void;
}) {
  const [snap, set] = useState(16),
    length = p.bars * 16,
    total = Math.ceil(p.bars / zoom),
    interval = total > 120 ? 8 : total > 48 ? 4 : total > 20 ? 2 : 1;
  const pos = (el: HTMLElement, x: number) =>
    ((x - el.getBoundingClientRect().left) / el.clientWidth) * length;
  const grid = (x: number, free = false) => {
    const s = free ? 1 : snap;
    return Math.round(x / s) * s;
  };
  return (
    <section className="arrangement landscape-touch-arrange">
      <div className="bar arrangebar">
        {!browser && (
          <button onClick={toggle} title="Show browser">
            <PanelLeftOpen />
          </button>
        )}
        <ChartNoAxesGantt className="accent" />
        <b>Arrangement</b>
        <div className="divider" />
        {[MousePointer2, Pencil, Eraser, Scissors].map((Icon, i) => (
          <button
            title={tools[i]}
            key={i}
            className={tool === i ? "on" : ""}
            onClick={() => setTool(i)}
          >
            <Icon />
          </button>
        ))}
        <div className="divider" />
        <label className="snap">
          <Magnet />
          <select
            title="Grid snap"
            value={snap}
            onChange={(e) => set(+e.target.value)}
          >
            {["1 Bar", "1/2", "1/4", "1/8", "1/16"].map((s, i) => (
              <option key={s} value={16 / 2 ** i}>
                {s}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <em />
        <button title="Zoom out" onClick={() => magnify(zoom / 1.35)}>
          <Minus />
        </button>
        <input
          type="range"
          title={"Zoom " + Math.round(zoom*100) + "%"}
          min="0.2"
          max="8"
          step="0.05"
          value={zoom}
          onChange={(e) => magnify(+e.target.value)}
        />
        <button title="Zoom in" onClick={() => magnify(zoom * 1.35)}>
          <ZoomIn />
        </button>
      </div>
      <div className="scroll">
        <div
          className="timeline"
          style={
            {
              "--zoom": zoom,
              "--bar": 100 / p.bars + "%",
            } as React.CSSProperties
          }
        >
          <div className="lane ruler">
            <div className="header">
              <button onClick={add}>
                <Plus /> Add Track
              </button>
            </div>
            <div
              className="gridArea"
              onClick={(e) => seek(Math.floor(pos(e.currentTarget, e.clientX)))}
            >
              {Array.from({ length: Math.ceil(p.bars / interval) }, (_, i) => (
                <small
                  key={i}
                  style={{ left: (100 * i * interval) / p.bars + "%" }}
                >
                  {i * interval + 1}
                </small>
              ))}
              {p.bars === 32 &&
                [0, 4, 8, 16, 20, 24].map((x, i) => (
                  <span
                    key={i}
                    style={{
                      left: (100 * x) / 32 + "%",
                      width: ([4, 4, 8, 4, 4, 8][i] / 32) * 100 + "%",
                    }}
                  >
                    {["Intro", "Drums", "Groove", "Break", "Build", "Drop"][i]}
                  </span>
                ))}
            </div>
          </div>
          {p.tracks.map((a, i) => {
            const Icon = a.sound.includes("Kick")
              ? CircleDot
              : a.sound.includes("Hat")
                ? Disc3
                : drums.includes(a.sound)
                  ? a.sound === "Studio Clap" || a.sound === "Tight Snare"
                    ? Drum
                    : AudioLines
                  : a.sound.includes("Bass")
                    ? Waves
                    : a.sound.includes("Lead")
                      ? SquareIcon
                      : a.sound === "Aurora" || a.sound.includes("Keys")
                        ? KeyboardMusic
                        : p.files[a.sound] || a.sound.includes("Pad")
                          ? AudioLines
                          : Music2;
            return (
              <div
                className={"lane " + (t === a ? "selected" : "")}
                key={a.id}
                style={{ "--color": a.color } as React.CSSProperties}
              >
                <div
                  className="header"
                  onClick={() => select(a.id)}
                  onDoubleClick={() => settings(a.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    settings(a.id);
                  }}
                >
                  <small>{String(i + 1).padStart(2, "0")}</small>
                  <Icon />
                  <strong>{a.name}</strong>
                  <MS t={a} patch={patch} />
                  <button
                    title="Track settings"
                    onClick={(e) => {
                      e.stopPropagation();
                      settings(a.id);
                    }}
                  >
                    <Ellipsis />
                  </button>
                </div>
                <div
                  className={"gridArea tool" + tool}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const s = e.dataTransfer.getData("sound");
                    if (s)
                      drop(
                        s,
                        Math.floor(pos(e.currentTarget, e.clientX) / snap) *
                          snap,
                      );
                  }}
                  onClick={(e) => {
                    const x = pos(e.currentTarget, e.clientX);
                    select(a.id);
                    choose("");
                    if (tool === 1 || e.detail === 2) {
                      const start = Math.floor(x / snap) * snap,
                        n = clip(
                          start,
                          Math.min(length - start, Math.max(a.period, 64)),
                        );
                      patch(a, { clips: [...a.clips, n] });
                      choose(n.id);
                    } else seek(Math.floor(x));
                  }}
                >
                  {a.clips.map((c) => (
                    <div
                      className={"clip " + (cid === c.id ? "chosen" : "")}
                      key={c.id}
                      style={{
                        left: (100 * c.x) / length + "%",
                        width: `calc(${(100 * c.len) / length}% - 2px)`,
                        opacity: a.mute ? 0.42 : 1,
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={() =>
                        open(
                          drums.includes(a.sound)
                            ? "Channel Rack"
                            : p.files[a.sound]
                              ? "Instruments"
                              : "Piano Roll",
                        )
                      }
                      onContextMenu={(e) => {
                        e.preventDefault();
                        select(a.id);
                        choose(c.id);
                        settings(a.id);
                      }}
                      onPointerDown={(e) => {
                        if (e.button) return;
                        select(a.id);
                        choose(c.id);
                        const r = e.currentTarget.getBoundingClientRect(),
                          parent = e.currentTarget.parentElement!,
                          unit = parent.clientWidth / length;
                        if (tool === 2) {
                          patch(a, { clips: a.clips.filter((n) => n !== c) });
                          choose("");
                          return;
                        }
                        if (tool === 3) {
                          split(
                            a,
                            c,
                            grid(pos(parent, e.clientX), e.shiftKey),
                            patch,
                          );
                          return;
                        }
                        const right = r.right - e.clientX < 6,
                          left = e.clientX - r.left < 5,
                          id = e.altKey ? uid() : c.id;
                        drag(e, (dx, _, ev) => {
                          if (Math.abs(dx) < 2) return;
                          const d = grid(dx / unit, ev.shiftKey),
                            l = clamp(d, -Math.min(c.x, c.offset), c.len - 1),
                            next = right
                              ? { ...c, len: clamp(c.len + d, 1, length - c.x) }
                              : left
                                ? {
                                    ...c,
                                    x: c.x + l,
                                    len: c.len - l,
                                    offset: c.offset + l,
                                  }
                                : {
                                    ...c,
                                    x: clamp(c.x + d, 0, length - c.len),
                                  };
                          choose(id);
                          patch(a, {
                            clips: e.altKey
                              ? [...a.clips, { ...next, id }]
                              : a.clips.map((n) => (n === c ? next : n)),
                          });
                        });
                      }}
                    >
                      <strong>{a.name}</strong>
                      <div>
                        <Mini t={a} c={c} bpm={p.bpm} />
                      </div>
                      <i className="face" aria-hidden />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          <div className="cursorArea">
            <i className="cursor" />
          </div>
        </div>
      </div>
    </section>
  );
}
function SquareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M2 17h4V7h6v10h6V7h4" />
    </svg>
  );
}
