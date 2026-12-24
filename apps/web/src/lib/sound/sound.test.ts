import { afterEach, describe, expect, test, vi } from 'vitest';
import { createPlayer } from './player';
import { GROUPS, GROUP_OF, REACH, VOICES, beds, chosen, distance, heard, shots, type Ear, type Moment, type Source } from './scape';
import { LOOPS, RATE, SHOTS, type LoopKind, type ShotKind } from './synth';

describe('made sounds', () => {
  test.each(Object.keys(LOOPS) as LoopKind[])('%s: clean samples, loud enough, and no click where the loop starts again', (kind) => {
    const a = LOOPS[kind]();
    expect(a.length).toBeGreaterThan(RATE * 0.5);
    expect(a.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true);
    const power = Math.sqrt(a.reduce((n, v) => n + v * v, 0) / a.length);
    expect(power).toBeGreaterThan(0.02);
    let step = 0;
    for (let i = 1; i < a.length; i++) step = Math.max(step, Math.abs(a[i]! - a[i - 1]!));
    expect(Math.abs(a[0]! - a[a.length - 1]!)).toBeLessThanOrEqual(step + 0.05); // no larger than the steps inside it
    expect(LOOPS[kind]()).toEqual(a); // the same at every visit
  });
  test.each(Object.keys(SHOTS) as ShotKind[])('%s: starts and ends in silence, with no click', (kind) => {
    for (const variant of [0, 3, 7]) {
      const a = SHOTS[kind](variant);
      expect(a.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true);
      expect(Math.max(...a.map(Math.abs))).toBeGreaterThan(0.4);
      expect(Math.abs(a[0]!)).toBeLessThan(0.02);
      expect(Math.abs(a[a.length - 1]!)).toBeLessThan(0.03);
    }
  });
  test('birds do not all sing the same song', () => expect(SHOTS.bird(1)).not.toEqual(SHOTS.bird(2)));
});

const ear = (x: number, y: number, z: number): Ear => ({ x, y, z, ahead: [0, 0, -1], up: [0, 1, 0] });
const moment = (over: Partial<Moment> = {}): Moment => ({ ear: ear(0, 0.7, 0), sources: [], day: 1, weather: 'clear', inside: false, speed: 0, birds: [], dogs: [], walkers: [], ...over });
const source = (id: string, kind: LoopKind, x: number, z = 0, level = 1): Source => ({ id, kind, x, y: 0.7, z, level });

describe('what you hear depends on where you are', () => {
  const site = source('hammer', 'hammer', 40);
  const fountain = source('water', 'water', 0);

  test('near the fountain there is water, and near the building site there is a hammer', () => {
    expect(chosen({ ear: ear(1, 0.7, 0), sources: [site, fountain] })[0]!.id).toBe('water');
    expect(chosen({ ear: ear(38, 0.7, 0), sources: [site, fountain] })[0]!.id).toBe('hammer');
  });
  test('from high above, the street goes quiet, and wind and one soft hum come up', () => {
    const cars = Array.from({ length: 20 }, (_, i) => source(`c${i}`, 'car', i * 3));
    const loud = (y: number) => chosen({ ear: ear(20, y, 0), sources: cars }).reduce((n, s) => n + s.gain, 0);
    expect(loud(1)).toBeGreaterThan(loud(60) * 8);
    const [street, sky] = [beds(moment()), beds(moment({ ear: ear(0, 80, 0) }))];
    expect(sky.wind).toBeGreaterThan(street.wind * 3);
    expect(sky.hum).toBeGreaterThan(street.hum * 2);
  });
  test('a fast flight has more wind', () => expect(beds(moment({ speed: 25 })).wind).toBeGreaterThan(beds(moment()).wind + 0.3));
  test('night has crickets, day has none, and rain sends them home', () => {
    expect(beds(moment({ day: 0 })).crickets).toBe(1);
    expect(beds(moment()).crickets).toBe(0);
    expect(beds(moment({ day: 0, weather: 'rain' })).crickets).toBe(0);
    expect(beds(moment({ weather: 'rain' })).rain).toBe(1);
  });
  test('in a room, the city is far away', () => {
    const b = beds(moment({ inside: true, weather: 'rain' }));
    expect(b.room).toBe(1);
    expect(b.wind).toBeLessThan(0.05);
    expect(b.rain).toBeLessThan(0.3);
  });
  test('the voices have a limit, and one kind cannot take them all', () => {
    const many = [...Array.from({ length: 40 }, (_, i) => source(`c${i}`, 'car', i * 0.5)), source('crane', 'crane', 9)];
    const list = chosen({ ear: ear(0, 0.7, 0), sources: many });
    expect(list.length).toBeLessThanOrEqual(VOICES);
    expect(list.filter((s) => s.kind === 'car').length).toBe(4);
    expect(list.some((s) => s.id === 'crane')).toBe(true);
  });
  test('every sound gets quieter with distance', () => {
    for (const kind of Object.keys(REACH) as LoopKind[]) if (REACH[kind].fall > 0) expect(heard(kind, 100)).toBeLessThan(heard(kind, 10) / 2);
    expect(distance(ear(0, 3, 0), { x: 4, y: 3, z: 3 })).toBe(5);
  });
});

describe('short sounds', () => {
  const trees = Array.from({ length: 20 }, (_, i) => ({ x: i, z: 3 }));
  /** Count what comes in ten minutes. */
  const count = (over: Partial<Moment>) => {
    let s = 7;
    const chance = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const steps = new Map<number, number>();
    const seen: Record<string, number> = {};
    for (let i = 0; i < 6000; i++) for (const shot of shots(moment(over), 0.1, chance, steps)) seen[shot.kind] = (seen[shot.kind] ?? 0) + 1;
    return seen;
  };
  test('birds sing near trees by day, less in the rain, and not at night or far away', () => {
    const day = count({ birds: trees }).bird!;
    expect(day).toBeGreaterThan(200);
    expect(count({ birds: trees, weather: 'rain' }).bird ?? 0).toBeLessThan(day / 4);
    expect(count({ birds: trees, day: 0 }).bird).toBeUndefined();
    expect(count({ birds: trees, ear: ear(0, 90, 0) }).bird).toBeUndefined();
  });
  test('a dog barks now and then', () => expect(count({ dogs: [{ x: 4, z: 4 }] }).dog).toBeGreaterThan(5));
  test('each step of the person beside you is one soft sound', () => {
    const steps = new Map<number, number>();
    const at = (step: number, x = 2) => shots(moment({ walkers: [{ x, z: 0, step, id: 4 }] }), 0.1, () => 1, steps).length;
    expect([at(1.2), at(1.8), at(2.1), at(2.4), at(3), at(4, 30)]).toEqual([0, 0, 1, 0, 1, 0]);
  });
  test('a busy place has no steps, only its murmur', () => {
    const steps = new Map<number, number>();
    const crowd = (step: number) => shots(moment({ walkers: Array.from({ length: 12 }, (_, i) => ({ x: i * 0.3, z: 1, step: step + i / 12, id: i })) }), 0.1, () => 1, steps);
    for (let i = 0; i < 100; i++) expect(crowd(i / 7).filter((s) => s.kind === 'step')).toEqual([]);
  });
  test('a voice that plays stays when another one is as loud', () => {
    const cars = Array.from({ length: 5 }, (_, i) => source(`c${i}`, 'car', 5 + i * 0.1));
    expect(chosen({ ear: ear(0, 0.7, 0), sources: cars }, (id) => id === 'c4').map((s) => s.id)).toContain('c4');
  });
  test('every sound belongs to a kind that you can turn off, but not the click of a button', () => {
    for (const kind of [...Object.keys(LOOPS), ...Object.keys(SHOTS)] as (LoopKind | ShotKind)[]) if (kind !== 'click') expect(GROUPS).toContain(GROUP_OF[kind]);
  });
  test('nothing sings in a room', () => expect(count({ birds: trees, inside: true })).toEqual({}));
});

describe('the player', () => {
  const log: string[] = [];
  class Param { value = 0; setTargetAtTime(v: number) { this.value = v; } }
  class Node { gain = new Param(); frequency = new Param(); playbackRate = new Param(); positionX = new Param(); positionY = new Param(); positionZ = new Param(); buffer = { duration: 1 }; connect<T>(to: T) { return to; } start() { log.push('start'); } stop() { log.push('stop'); } }
  class Context {
    state = 'running'; currentTime = 0; sampleRate = 48000; destination = {}; listener = { positionX: new Param(), positionY: new Param(), positionZ: new Param(), forwardX: new Param(), forwardY: new Param(), forwardZ: new Param(), upX: new Param(), upY: new Param(), upZ: new Param() };
    constructor() { log.push('open'); }
    createBuffer(_: number, n: number, rate: number) { const d = new Float32Array(n); return { sampleRate: rate, getChannelData: () => d }; }
    resume() { log.push('resume'); return Promise.resolve(); } suspend() { log.push('suspend'); return Promise.resolve(); } close() { log.push('close'); return Promise.resolve(); }
  }
  /** A real echo filter refuses a buffer with another rate than its context (Web Audio, 1.13). */
  class Echo extends Node { constructor(c: Context, o: { buffer: { sampleRate: number } }) { super(); if (o.buffer.sampleRate !== c.sampleRate) throw new Error('NotSupportedError'); } }
  afterEach(() => { vi.unstubAllGlobals(); log.length = 0; });
  const start = () => {
    vi.stubGlobal('AudioContext', Context);
    vi.stubGlobal('addEventListener', () => {});
    for (const n of ['AudioBufferSourceNode', 'BiquadFilterNode', 'GainNode', 'PannerNode', 'DynamicsCompressorNode']) vi.stubGlobal(n, Node);
    vi.stubGlobal('ConvolverNode', Echo);
    return createPlayer();
  };

  test('no sound and no audio at all before you turn it on', () => {
    const p = start();
    p.set(false);
    p.hear(moment({ sources: [source('a', 'car', 1)] }), 1);
    p.click();
    p.close();
    expect(log).toEqual([]);
  });
  test('steps, birds, and clicks play once, and a kind that is off stays silent', () => {
    const p = start();
    p.set(true);
    const plays = (f: () => void) => { const n = log.filter((l) => l === 'start').length; f(); return log.filter((l) => l === 'start').length - n; };
    expect(plays(() => p.step(true, 3))).toBe(1);
    expect(plays(() => p.once('bird', 2, 0.5, { x: 1, y: 2, z: 3 }))).toBe(1);
    p.set(true, 0.5, ['steps', 'nature']);
    expect(plays(() => { p.step(false, 1); p.once('bird', 2, 0.5); })).toBe(0);
    expect(plays(() => p.click())).toBe(1); // the buttons of the app
    p.close();
    expect(plays(() => p.click())).toBe(0);
  });
  test('a voice starts when a source comes near, and stops when it is gone', () => {
    const p = start();
    p.set(true);
    p.hear(moment({ sources: [source('a', 'hammer', 1)] }), 1);
    const begun = log.filter((l) => l === 'start').length;
    expect(begun).toBeGreaterThan(0);
    p.hear(moment({ sources: [source('a', 'hammer', 2)] }), 1.1);
    expect(log.filter((l) => l === 'start').length).toBe(begun); // the same voice goes on
    p.set(true, 1, ['machines']);
    p.hear(moment({ sources: [source('a', 'hammer', 2)] }), 1.15);
    expect(log).toContain('stop'); // the person turned this kind off
    p.close();
    expect(log.at(-1)).toBe('close');
  });
});
