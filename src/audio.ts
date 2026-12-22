import { drums, events, clip, Track, Project, Note, clamp } from "./model";
export const buffers = new Map<string, AudioBuffer>();
export function sample(name: string) {
  if (buffers.has(name)) return buffers.get(name)!;
  const k = drums.indexOf(name),
    rate = 44100,
    b = new AudioBuffer({
      length: Math.floor(
        rate *
          [
            0.59, 0.38, 0.51, 0.44, 0.36, 0.3, 0.11, 0.41, 0.19, 0.55, 0.16,
            1.55,
          ][k],
      ),
      sampleRate: rate,
    }),
    d = b.getChannelData(0);
  let prev = 0,
    seed = 7;
  for (let i = 0; i < d.length; i++) {
    const t = i / rate,
      noise = (seed = (seed * 16807) % 2147483647) / 1073741824 - 1,
      h = (noise - prev) * 0.5;
    prev = noise;
    const tone = (f: number, s = 0) =>
      Math.sin(6.283185 * (f * t + s * (1 - Math.exp(-t * 42))));
    let v = h * Math.exp((-6 * i) / d.length);
    if (k < 4)
      v =
        (tone([47, 60, 51, 42][k], [2.9, 4, 2.2, 1.6][k]) +
          0.35 * noise * Math.exp(-t * 250)) *
        Math.exp(-t * [7, 12, 10, 8][k]);
    if (k === 4)
      v =
        (h * 0.6 + noise * 0.4) *
        Math.exp(-32 * (t < 0.03 ? t % 0.01 : t - 0.03));
    if (k === 5) v = (noise * 0.6 + tone(183, 1) * 0.55) * Math.exp(-t * 18);
    if (k === 8 || k === 9)
      v =
        (tone(k === 8 ? 510 : 123, 2) + 0.21 * noise) *
        Math.exp(-t * (k === 8 ? 36 : 10));
    if (k === 10) v = h * Math.sin((Math.PI * i) / d.length) ** 3;
    if (k === 11) v = (h + 0.2 * tone(5142) * tone(3190)) * Math.exp(-t * 3);
    d[i] = Math.tanh(v * 1.55) * 0.68 * Math.min(1, (d.length - i) / 200);
  }
  buffers.set(name, b);
  return b;
}
let context: AudioContext;
export function enable() {
  context ??= new AudioContext({ latencyHint: "interactive" });
  if (context.state === "suspended") void context.resume();
  return context;
}
export async function decode(key: string, url: string) {
  if (!buffers.has(key))
    buffers.set(
      key,
      await enable().decodeAudioData(await (await fetch(url)).arrayBuffer()),
    );
}
const tick = (bpm: number) => 15 / bpm;
function bus(ctx: BaseAudioContext, dest: AudioNode) {
  const volume = ctx.createGain(),
    pan = ctx.createStereoPanner(),
    split = ctx.createChannelSplitter(2);
  pan.connect(volume);
  volume.connect(dest);
  volume.connect(split);
  const meters = [0, 1].map((i) => {
    const a = ctx.createAnalyser();
    a.fftSize = 1024;
    split.connect(a, i);
    return a;
  });
  return { volume, pan, meters };
}
function graph(ctx: BaseAudioContext, p: Project) {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -5;
  limiter.ratio.value = 15;
  limiter.knee.value = 3;
  limiter.connect(ctx.destination);
  const master = bus(ctx, limiter),
    delay = ctx.createDelay(2),
    feedback = ctx.createGain(),
    verb = ctx.createConvolver();
  feedback.gain.value = 0.32;
  delay.connect(feedback).connect(delay);
  delay.connect(master.pan);
  verb.connect(master.pan);
  const impulse = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate);
  let seed = 5;
  for (let ch = 0; ch < 2; ch++) {
    const d = impulse.getChannelData(ch);
    for (let i = 0; i < d.length; i++)
      d[i] =
        ((seed = (seed * 16807) % 2147483647) / 1073741824 - 1) *
        (1 - i / d.length) ** 3;
  }
  verb.buffer = impulse;
  const channels = new Map<string, ReturnType<typeof channel>>();
  function channel() {
    const b = bus(ctx, master.pan),
      echo = ctx.createGain(),
      room = ctx.createGain();
    b.volume.connect(echo).connect(delay);
    b.volume.connect(room).connect(verb);
    return { ...b, echo, room };
  }
  function update(p: Project) {
    const solo = p.tracks.some((t) => t.solo);
    function set(a: AudioParam, v: number) {
      if (ctx.currentTime === 0 || a.value === v) a.value = v;
      else a.setTargetAtTime(v, ctx.currentTime, 0.006);
    }
    set(master.volume.gain, p.master);
    set(delay.delayTime, Math.min(2, tick(p.bpm) * 3));
    for (const [id, c] of channels)
      if (!p.tracks.some((t) => t.id === id)) set(c.volume.gain, 0);
    for (const t of p.tracks) {
      if (!channels.has(t.id)) channels.set(t.id, channel());
      const c = channels.get(t.id)!;
      set(c.volume.gain, t.mute || (solo && !t.solo) ? 0 : t.volume);
      set(c.pan.pan, t.pan);
      set(c.echo.gain, t.delay);
      set(c.room.gain, t.reverb);
    }
  }
  update(p);
  return {
    channels,
    update,
    master,
    close() {
      limiter.disconnect();
      feedback.disconnect();
    },
  };
}
function voice(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: Track,
  n: Note,
  at: number,
  duration: number,
  offset = 0,
) {
  const gain = ctx.createGain(),
    a = gain.gain;
  gain.connect(dest);
  if (drums.includes(t.sound) || buffers.has(t.sound)) {
    const s = ctx.createBufferSource();
    s.buffer = sample(t.sound);
    s.playbackRate.value = 2 ** ((n.y - 60) / 12);
    s.connect(gain);
    a.value = n.v * 0.68;
    s.start(at, offset);
    if (!drums.includes(t.sound)) s.stop(at + duration);
    return s;
  }
  const osc = ctx.createOscillator(),
    filter = ctx.createBiquadFilter();
  filter.frequency.value = t.cutoff;
  osc.type =
    t.sound === "Aurora" || t.sound === "Analog Bass"
      ? "sawtooth"
      : t.sound === "Sub Bass" ||
          t.sound === "Velvet Keys" ||
          t.sound === "Atmosphere"
        ? "sine"
        : t.sound === "Neon Pluck"
          ? "square"
          : "triangle";
  osc.frequency.value = 440 * 2 ** ((n.y - 69) / 12);
  osc.connect(filter).connect(gain);
  const amp = n.v * (t.sound.includes("Bass") ? 0.4 : 0.166),
    peak = at + Math.min(t.attack, duration * 0.5);
  a.setValueAtTime(0, at);
  a.linearRampToValueAtTime(amp, peak);
  a.exponentialRampToValueAtTime(
    amp * (/Pluck|Keys/.test(t.sound) ? 0.06 : 0.68),
    at + duration,
  );
  a.exponentialRampToValueAtTime(0.0001, at + duration + 0.18);
  osc.start(at);
  osc.stop(at + duration + 0.2);
  return osc;
}
let previewNode: AudioScheduledSourceNode | undefined;
export function preview(t: Track, y = 60, exclusive = false, level = 0.75) {
  const ctx = enable();
  if (exclusive) previewNode?.stop();
  const node = voice(
    ctx,
    ctx.destination,
    t,
    { x: 0, y, len: 1, v: level },
    ctx.currentTime,
    buffers.get(t.sound)?.duration || 0.5,
  );
  if (exclusive) previewNode = node;
  return node;
}
export function stopPreview() {
  previewNode?.stop();
}
type Graph = ReturnType<typeof graph>;
function schedule(
  ctx: BaseAudioContext,
  g: Graph,
  p: Project,
  from: number,
  to: number,
  time: number,
  pattern: boolean,
  initial: boolean,
) {
  const step = tick(p.bpm);
  for (const t of p.tracks) {
    const dest = g.channels.get(t.id)!.pan;
    for (const c of pattern ? [clip(0, 64)] : t.clips) {
      if (c.x >= to || c.x + c.len <= from) continue;
      if (p.files[t.sound]) {
        const x = initial ? Math.max(c.x, from) : c.x;
        if (x >= from && x < to)
          voice(
            ctx,
            dest,
            t,
            { x, y: 60, v: 1, len: c.len },
            time + (x - from) * step,
            (c.len + c.x - x) * step,
            (c.offset + x - c.x) * step,
          );
        continue;
      }
      for (const n of events(t, c)) {
        const x = c.x + n.x;
        if (x >= from && x < to)
          voice(ctx, dest, t, n, time + (x - from) * step, n.len * step);
      }
    }
  }
}
class Transport {
  p!: Project;
  g?: Graph;
  running = false;
  loop = true;
  pattern = false;
  click = false;
  position = 0;
  private start = 0;
  private next = 0;
  private first = true;
  private timer = 0;
  get length() {
    return this.pattern ? 64 : this.p.bars * 16;
  }
  now() {
    return this.running
      ? Math.max(0, (context.currentTime - this.start) / tick(this.p.bpm)) %
          this.length
      : this.position;
  }
  update(p: Project) {
    const restart =
      this.running &&
      (p.bpm !== this.p.bpm ||
        p.bars !== this.p.bars ||
        this.p.tracks.some(
          (t) =>
            p.files[t.sound] &&
            p.tracks.find((x) => x.id === t.id)?.clips !== t.clips,
        ));
    if (restart) this.pause();
    this.p = p;
    if (restart) this.play();
    else this.g?.update(p);
  }
  play() {
    if (this.running) return;
    const ctx = enable();
    this.g = graph(ctx, this.p);
    this.running = true;
    this.next = this.position % this.length;
    this.start = ctx.currentTime + 0.03 - this.next * tick(this.p.bpm);
    this.first = true;
    this.pump();
  }
  pump = () => {
    const step = tick(this.p.bpm),
      elapsed = (context.currentTime - this.start) / step;
    if (!this.loop && elapsed >= this.length) {
      this.pause(0);
      return;
    }
    const end = Math.min(
      this.loop ? Infinity : this.length,
      elapsed + 0.14 / step,
    );
    if (elapsed > this.next + 0.5) {
      this.next = elapsed;
      this.first = true;
    }
    while (this.next < end) {
      const base = Math.floor(this.next / this.length) * this.length,
        from = this.next - base,
        to = Math.min(end - base, this.length),
        time = this.start + this.next * step;
      schedule(
        context,
        this.g!,
        this.p,
        from,
        to,
        time,
        this.pattern,
        this.first,
      );
      this.first = false;
      if (this.click)
        for (let i = Math.ceil(from / 4) * 4; i < to; i += 4) {
          const o = context.createOscillator(),
            v = context.createGain();
          v.gain.value = 0.09;
          o.frequency.value = i % 16 ? 880 : 1320;
          o.connect(v).connect(this.g!.master.pan);
          o.start(time + (i - from) * step);
          o.stop(time + (i - from) * step + 0.025);
        }
      this.next = Math.min(end, base + this.length);
    }
    this.timer = window.setTimeout(this.pump, 32);
  };
  pause(at = this.now()) {
    clearTimeout(this.timer);
    this.position = at;
    this.running = false;
    this.g?.close();
    this.g = undefined;
  }
  setLoop(on: boolean) {
    if (!on && this.running) {
      const cycles = Math.floor(
        (context.currentTime - this.start) / tick(this.p.bpm) / this.length,
      );
      if (cycles > 0) {
        this.next -= cycles * this.length;
        this.start += cycles * this.length * tick(this.p.bpm);
      }
    }
    this.loop = on;
  }
  seek(at: number) {
    const play = this.running;
    this.pause(clamp(at, 0, this.length - 0.001));
    if (play) this.play();
  }
}
export const engine = new Transport();
export async function render(p: Project, rate: number) {
  const duration = p.bars * 16 * tick(p.bpm);
  if (duration * rate > 24000000)
    throw Error(
      "Render exceeds browser memory limit. Reduce bars or sample rate.",
    );
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * rate), rate),
    g = graph(ctx, p);
  schedule(ctx, g, p, 0, p.bars * 16, 0, false, true);
  const audio = await ctx.startRendering();
  g.close();
  const size = audio.length * 4,
    data = new DataView(new ArrayBuffer(size + 44));
  function text(pos: number, s: string) {
    for (let i = 0; i < s.length; i++) data.setUint8(pos + i, s.charCodeAt(i));
  }
  text(0, "RIFF");
  data.setUint32(4, size + 36, true);
  text(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 2, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 4, true);
  data.setUint16(32, 4, true);
  data.setUint16(34, 16, true);
  text(36, "data");
  data.setUint32(40, size, true);
  for (let c = 0; c < 2; c++) {
    const d = audio.getChannelData(c);
    for (let i = 0; i < d.length; i++)
      data.setInt16(44 + i * 4 + c * 2, 32767 * clamp(d[i], -1, 1), true);
  }
  return new Blob([data.buffer], { type: "audio/wav" });
}
