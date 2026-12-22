export type Note = { x: number; y: number; len: number; v: number };
export type Clip = { id: string; x: number; len: number; offset: number };
export type Track = {
  id: string;
  name: string;
  color: string;
  sound: string;
  volume: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  delay: number;
  reverb: number;
  cutoff: number;
  attack: number;
  notes: Note[];
  period: number;
  clips: Clip[];
};
export type Project = {
  name: string;
  bpm: number;
  master: number;
  bars: number;
  tracks: Track[];
  files: Record<string, string>;
};
export const uid = () => crypto.randomUUID();
export const colors = [
  "#ff777b",
  "#ffa560",
  "#f6ce61",
  "#55dcab",
  "#42d4dd",
  "#619eff",
  "#a18aff",
  "#eb84c9",
  "#bca1ff",
  "#ff859e",
  "#4ab8fb",
  "#6fd7cb",
];
export const drums = [
  "Deep Kick",
  "Punch Kick",
  "Analog Kick",
  "Soft Kick",
  "Studio Clap",
  "Tight Snare",
  "Closed Hat",
  "Open Hat",
  "Wood Perc",
  "Low Tom",
  "Shaker",
  "Crash",
];
export const synths = [
  "Sub Bass",
  "Analog Bass",
  "Aurora",
  "Neon Pluck",
  "Velvet Keys",
  "Glass Lead",
  "Dream Pad",
  "Atmosphere",
];
export const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, v));
export const clip = (x: number, len: number): Clip => ({
  id: uid(),
  x,
  len,
  offset: 0,
});
export function track(sound: string, i: number, name = sound): Track {
  return {
    id: uid(),
    name,
    color: colors[i % 12],
    sound,
    volume: 0.72,
    pan: 0,
    mute: false,
    solo: false,
    delay: 0,
    reverb: 0,
    attack: sound === "Dream Pad" ? 0.19 : 0.008,
    cutoff: sound.includes("Bass") ? 450 : 3800,
    notes: [],
    period: drums.includes(sound) ? 16 : 64,
    clips: [],
  };
}
export function empty(): Project {
  return {
    name: "Untitled",
    bpm: 124,
    bars: 8,
    master: 0.78,
    files: {},
    tracks: [],
  };
}
export function demo(): Project {
  const names = [
    "Kick",
    "Clap",
    "Hi-Hats",
    "Percussion",
    "Sub Bass",
    "Chords",
    "Lead Synth",
    "Ambient Pad",
    "Open Hats",
    "Electric Keys",
    "Transition FX",
    "Atmosphere",
  ];
  const sounds = [
    "Deep Kick",
    "Studio Clap",
    "Closed Hat",
    "Wood Perc",
    "Sub Bass",
    "Aurora",
    "Glass Lead",
    "Dream Pad",
    "Open Hat",
    "Velvet Keys",
    "Crash",
    "Atmosphere",
  ];
  const ranges = [
    [
      [0, 8],
      [8, 8],
      [20, 4],
      [24, 8],
    ],
    [
      [4, 4],
      [8, 8],
      [20, 4],
      [24, 8],
    ],
    [
      [0, 4],
      [4, 4],
      [8, 8],
      [16, 4],
      [20, 4],
      [24, 8],
    ],
    [
      [4, 4],
      [8, 4],
      [12, 4],
      [22, 2],
      [24, 4],
      [28, 4],
    ],
    [
      [0, 8],
      [8, 8],
      [20, 4],
      [24, 8],
    ],
    [
      [0, 4],
      [4, 4],
      [8, 8],
      [16, 4],
      [20, 4],
      [24, 8],
    ],
    [
      [8, 4],
      [12, 4],
      [16, 4],
      [24, 4],
      [28, 4],
    ],
    [
      [0, 8],
      [8, 8],
      [16, 8],
      [24, 8],
    ],
    [
      [4, 12],
      [24, 8],
    ],
    [
      [4, 4],
      [16, 8],
      [28, 4],
    ],
    [
      [8, 1],
      [16, 1],
      [24, 1],
    ],
    [
      [0, 8],
      [16, 16],
    ],
  ];
  const tracks = sounds.map((s, i) => {
    const t = track(s, i, names[i]);
    t.clips = ranges[i].map(([x, l]) => clip(x * 16, l * 16));
    t.volume = [
      0.88, 0.65, 0.53, 0.59, 0.8, 0.55, 0.64, 0.45, 0.5, 0.6, 0.5, 0.35,
    ][i];
    t.pan = [0, 0.02, -0.22, 0.25, 0, -0.1, 0.15, -0.18, 0.2, -0.28, 0.2, 0.3][
      i
    ];
    t.reverb = [0, 0.1, 0.02, 0.13, 0, 0.23, 0.31, 0.44, 0.15, 0.28, 0.5, 0.45][
      i
    ];
    t.delay = [3, 6, 9].includes(i) ? 0.24 : 0;
    function add(x: number, y = 60, len = 1, v = 0.8) {
      t.notes.push({ x, y, len, v });
    }
    const rhythm: Record<number, number[]> = {
      0: [0, 4, 8, 12],
      1: [4, 12],
      2: [0, 2, 3, 5, 6, 8, 10, 11, 13, 14],
      3: [3, 6, 9, 11, 14],
      8: [2, 6, 10, 14],
      10: [0],
    };
    rhythm[i]?.forEach((x) =>
      add(x, 60, 1, i === 2 ? (x % 4 === 2 ? 0.98 : 0.45) : 0.9),
    );
    [
      [57, 60, 64, 67, 71],
      [53, 57, 60, 64],
      [48, 55, 59, 64],
      [55, 59, 62, 64],
    ].forEach((ch, b) => {
      const a = b * 16;
      if (i === 4)
        [0, 3, 6, 8, 11, 14].forEach((x, k) =>
          add(a + x, ch[0] - 24 + (k === 3 ? 12 : 0), [2, 2, 1, 2, 2, 1][k]),
        );
      if (i === 5)
        [0, 6, 10].forEach((x, k) =>
          ch.forEach((y) => add(a + x, y, [5, 3, 5][k], 0.54)),
        );
      if (i === 6)
        [0, 2, 5, 7, 10, 14].forEach((x, k) =>
          add(a + x, ch[[2, 3, 2, 1, 3, 0][k]] + 12, [2, 2, 1, 2, 3, 1][k]),
        );
      if (i === 7) ch.slice(0, 3).forEach((y) => add(a, y, 15, 0.62));
      if (i === 9) [0, 4, 8, 12].forEach((x, k) => add(a + x, ch[k] + 12, 3));
      if (i === 11) add(a, ch[2], 16);
    });
    return t;
  });
  return { ...empty(), bars: 32, name: "Midnight Motion", tracks };
}
export function events(t: Track, c: Clip) {
  const out: Note[] = [];
  for (let b = -c.offset; b < c.len; b += t.period)
    for (const n of t.notes) {
      const x = b + n.x;
      if (x >= 0 && x < c.len)
        out.push({ ...n, x, len: Math.min(n.len, c.len - x) });
    }
  return out;
}

export function beatKit(): Project {
  const p = empty();
  p.name = "Drum Session";
  p.tracks = [0, 5, 4, 6, 7, 8, 9, 10].map((index, i) => ({
    ...track(drums[index], i),
    clips: [clip(0, p.bars * 16)],
  }));
  return p;
}
// Protect the scheduler and offline renderer from invalid lengths and pitches.
export function validate(n: Project) {
  const range = (x: number, lo: number, hi: number) =>
    Number.isFinite(x) && x >= lo && x <= hi;
  const allowed = new Set([...drums, ...synths, ...Object.keys(n.files)]);
  if (
    typeof n.name !== "string" ||
    !Array.isArray(n.tracks) ||
    !Number.isInteger(n.bars) ||
    !range(n.bars, 1, 256) ||
    !range(n.bpm, 40, 260) ||
    !range(n.master, 0, 1.5) ||
    new Set(n.tracks.map((t) => t.id)).size !== n.tracks.length
  )
    throw Error("Invalid project metadata");
  for (const a of n.tracks) {
    if (
      !allowed.has(a.sound) ||
      typeof a.id !== "string" ||
      typeof a.name !== "string" ||
      !range(a.volume, 0, 1.5) ||
      !range(a.pan, -1, 1) ||
      !range(a.reverb, 0, 1) ||
      !range(a.delay, 0, 1) ||
      !range(a.cutoff, 0, 24000) ||
      !range(a.attack, 0, 1) ||
      !range(a.period, 1, 4096) ||
      !Array.isArray(a.notes) ||
      !Array.isArray(a.clips)
    )
      throw Error("Invalid track");
    if (
      !a.notes.every(
        (m) =>
          range(m.v, 0, 1) &&
          range(m.y, 0, 127) &&
          range(m.x, 0, a.period) &&
          range(m.len, 1, 4096),
      ) ||
      !a.clips.every(
        (c) =>
          range(c.x, 0, n.bars * 16) &&
          range(c.len, 1, n.bars * 16 - c.x) &&
          range(c.offset, 0, 100000),
      )
    )
      throw Error("Invalid note or clip");
  }
}
