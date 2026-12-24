/**
 * Plays what scape.ts chooses. Each voice has a place in space: left, right, near, or far. A thing that comes nearer sounds
 * higher, and one that leaves sounds lower. The panner is the simple one: the HRTF panner clicks when things move.
 */
import { GROUP_OF, REACH, beds, chosen, shots, type Bed, type Group, type Moment } from './scape';
import { LOOPS, RATE, SHOTS, echo, type LoopKind, type ShotKind } from './synth';

const SOUND = 137; // the speed of sound, in units of 2.5 m each second
const SOFT = 0.18; // seconds in which a value follows

interface Voice { source: AudioBufferSourceNode; gain: GainNode; place: PannerNode; far: number }

export type Player = ReturnType<typeof createPlayer>;

export function createPlayer() {
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;
  /** What is outside goes through here. Walls make it dull. */
  let walls: BiquadFilterNode | null = null;
  /** A little of everything comes back from the walls. */
  let wet: GainNode | null = null;
  let quiet: readonly Group[] = [];
  const may = (kind: LoopKind | ShotKind) => { const g = GROUP_OF[kind]; return !g || !quiet.includes(g); };
  let on = false;
  let volume = 0.8;
  const buffers = new Map<string, AudioBuffer>();
  const voices = new Map<string, Voice>();
  const around = new Map<Bed, GainNode>();
  const steps = new Map<number, number>();
  let last = 0;

  /** `wide` gives the right ear the same loop from its middle, so rain and wind are all round you. */
  const buffer = (c: AudioContext, name: string, build: () => Float32Array, wide = false) => {
    let b = buffers.get(name);
    if (!b) {
      const data = build();
      b = c.createBuffer(wide ? 2 : 1, data.length, RATE);
      b.getChannelData(0).set(data);
      if (wide) {
        const half = data.length >> 1;
        b.getChannelData(1).set(data.subarray(half));
        b.getChannelData(1).set(data.subarray(0, half), data.length - half);
      }
      buffers.set(name, b);
    }
    return b;
  };
  const follow = (p: AudioParam, v: number, c: AudioContext, time = SOFT) => p.setTargetAtTime(v, c.currentTime, time);
  const placeOf = (c: AudioContext, kind: LoopKind | null, x: number, y: number, z: number) =>
    new PannerNode(c, { panningModel: 'equalpower', distanceModel: 'exponential', refDistance: kind ? REACH[kind].near : 2.5, rolloffFactor: kind ? REACH[kind].fall : 1.2, maxDistance: 10000, positionX: x, positionY: y, positionZ: z });

  function open(): AudioContext {
    if (ctx) return ctx;
    const c = new AudioContext();
    // A limiter at the end: many loud things at one time must not hurt.
    const limit = new DynamicsCompressorNode(c, { threshold: -14, knee: 10, ratio: 8, attack: 0.004, release: 0.2 });
    out = new GainNode(c, { gain: 0 });
    walls = new BiquadFilterNode(c, { type: 'lowpass', frequency: 20000, Q: 0.3 });
    walls.connect(out);
    const sides = ([0, 1] as const).map((side) => echo(side, c.sampleRate));
    const hall = c.createBuffer(2, sides[0].length, c.sampleRate);
    sides.forEach((s, i) => hall.getChannelData(i).set(s));
    wet = new GainNode(c, { gain: 0.1 });
    walls.connect(new ConvolverNode(c, { buffer: hall })).connect(wet).connect(out);
    out.connect(limit).connect(c.destination);
    // After a reload the browser waits for a touch or a key before it lets a page make sound.
    const wake = () => { if (on) void c.resume(); if (c.state === 'running') for (const e of ['pointerdown', 'keydown']) removeEventListener(e, wake); };
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake);
    return (ctx = c);
  }

  function hearLoops(c: AudioContext, m: Moment, dt: number) {
    const now = chosen({ ear: m.ear, sources: m.sources.filter((s) => may(s.kind)) }, (id) => voices.has(id));
    const ids = new Set(now.map((s) => s.id));
    for (const [id, v] of voices) {
      if (ids.has(id)) continue;
      follow(v.gain.gain, 0, c);
      v.source.stop(c.currentTime + 1);
      voices.delete(id);
    }
    // One new kind of sound in a moment: the first time, it takes some milliseconds to make.
    let made = 0;
    for (const s of now) {
      let v = voices.get(s.id);
      const far = Math.hypot(s.x - m.ear.x, s.y - m.ear.y, s.z - m.ear.z);
      if (!v) {
        if (!buffers.has(s.kind) && made++ > 0) continue;
        const source = new AudioBufferSourceNode(c, { buffer: buffer(c, s.kind, LOOPS[s.kind]), loop: true, playbackRate: s.rate ?? 1 });
        const gain = new GainNode(c, { gain: 0 });
        const place = placeOf(c, s.kind, s.x, s.y, s.z);
        source.connect(gain).connect(place).connect(walls!);
        source.start(0, (Math.abs(s.x * 7.3 + s.z * 3.1) % 1) * source.buffer!.duration); // two cars never beat together
        v = { source, gain, place, far };
        voices.set(s.id, v);
      }
      // The Doppler effect, inside limits, so a jump of the camera does not squeak.
      const comes = dt > 0 ? (v.far - far) / dt : 0;
      const shift = Math.min(1.16, Math.max(0.86, SOUND / (SOUND - Math.min(60, Math.max(-60, comes)))));
      v.far = far;
      follow(v.gain.gain, s.level * REACH[s.kind].loud, c);
      follow(v.source.playbackRate, (s.rate ?? 1) * shift, c);
      follow(v.place.positionX, s.x, c, 0.05); follow(v.place.positionY, s.y, c, 0.05); follow(v.place.positionZ, s.z, c, 0.05);
    }
  }
  function hearBeds(c: AudioContext, m: Moment) {
    for (const [name, level] of Object.entries(beds(m)) as [Bed, number][]) {
      let g = around.get(name);
      if (!g) {
        if (level < 0.01 || !may(name)) continue;
        const source = new AudioBufferSourceNode(c, { buffer: buffer(c, name, LOOPS[name], true), loop: true });
        g = new GainNode(c, { gain: 0 });
        source.connect(g).connect(out!);
        source.start();
        around.set(name, g);
      }
      follow(g.gain, may(name) ? level * REACH[name].loud : 0, c, 0.5);
    }
  }
  function once(kind: ShotKind, variant: number, gain: number, at?: { x: number; y: number; z: number }, rate = 1) {
    if (!ctx || !out || ctx.state !== 'running' || !may(kind)) return;
    const source = new AudioBufferSourceNode(ctx, { buffer: buffer(ctx, `${kind}${variant}`, () => SHOTS[kind](variant)), playbackRate: rate });
    const g = new GainNode(ctx, { gain });
    source.connect(g);
    if (at) g.connect(placeOf(ctx, null, at.x, at.y, at.z)).connect(walls!);
    else g.connect(kind === 'click' ? out : walls!);
    source.start();
  }

  return {
    /** Must start from a click or a key, or the browser keeps it silent until the next one. */
    set(next: boolean, loud = volume, without: readonly Group[] = quiet) {
      volume = loud;
      quiet = without;
      on = next;
      if (!on) {
        if (ctx && out) { follow(out.gain, 0, ctx, 0.08); const c = ctx; setTimeout(() => !on && void c.suspend(), 400); }
        return;
      }
      const c = open();
      void c.resume();
      follow(out!.gain, volume, c, 0.4);
    },
    get on() {
      return on;
    },
    /** Tell it about the city, some times each second. */
    hear(m: Moment, now: number) {
      if (!on || !ctx || !out || !walls || ctx.state !== 'running') return;
      const dt = last ? Math.min(0.5, now - last) : 0;
      last = now;
      const l = ctx.listener;
      // Firefox has only the old functions of the listener.
      if (l.positionX) {
        follow(l.positionX, m.ear.x, ctx, 0.05); follow(l.positionY, m.ear.y, ctx, 0.05); follow(l.positionZ, m.ear.z, ctx, 0.05);
        follow(l.forwardX, m.ear.ahead[0], ctx, 0.05); follow(l.forwardY, m.ear.ahead[1], ctx, 0.05); follow(l.forwardZ, m.ear.ahead[2], ctx, 0.05);
        follow(l.upX, m.ear.up[0], ctx, 0.05); follow(l.upY, m.ear.up[1], ctx, 0.05); follow(l.upZ, m.ear.up[2], ctx, 0.05);
      } else {
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- the only way in Firefox
        l.setPosition(m.ear.x, m.ear.y, m.ear.z);
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- the only way in Firefox
        l.setOrientation(...m.ear.ahead, ...m.ear.up);
      }
      follow(walls.frequency, m.inside ? 420 : 20000, ctx, 0.25);
      if (wet) follow(wet.gain, m.inside ? 0.3 : 0.1, ctx, 0.25);
      hearLoops(ctx, m, dt);
      hearBeds(ctx, m);
      for (const s of shots(m, dt, Math.random, steps)) once(s.kind, s.variant, s.gain, s, 0.94 + Math.random() * 0.12);
    },
    /** Your own step. */
    step: (grass: boolean, variant: number) => once(grass ? 'grass' : 'step', variant % 6, grass ? 0.2 : 0.24, undefined, 0.92 + Math.random() * 0.16),
    once,
    click: () => once('click', 0, 0.16),
    close() {
      on = false;
      void ctx?.close();
      ctx = null;
    }
  };
}
