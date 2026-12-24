import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFAULT_SETTINGS, STICK, createInput, push, type Settings, type Stick } from './input';

class Element extends EventTarget {
  constructor(private inside = '') { super(); }
  closest(q: string) { return this.inside && q.includes(this.inside) ? this : null; }
}
let page: EventTarget;
let settings: Settings;
const looks: [number, number][] = [];
const sticks: (Stick | null)[] = [];
const fire = (target: EventTarget, type: string, more: object) => {
  const e = Object.assign(new Event(type, { cancelable: true }), more);
  target.dispatchEvent(e);
  return e;
};
const make = () => {
  const el = new Element();
  const input = createInput(() => settings, (x, y) => looks.push([x, y]), (s) => sticks.push(s));
  input.attach(el as unknown as HTMLElement);
  return { el, input };
};

beforeEach(() => {
  page = new EventTarget();
  settings = { ...DEFAULT_SETTINGS };
  looks.length = sticks.length = 0;
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('HTMLElement', Element);
  vi.stubGlobal('document', { pointerLockElement: null });
  vi.stubGlobal('innerWidth', 1000);
});
afterEach(() => vi.unstubAllGlobals());

test('keys add up, opposite keys cancel, and Shift runs', () => {
  const { input } = make();
  expect(fire(page, 'keydown', { code: 'KeyW' }).defaultPrevented).toBe(true);
  fire(page, 'keydown', { code: 'ArrowUp' });
  fire(page, 'keydown', { code: 'ShiftLeft' });
  expect(input.drive()).toEqual({ forward: 1, side: 0, up: 0, turn: 0, run: true });
  fire(page, 'keyup', { code: 'ArrowUp' });
  fire(page, 'keydown', { code: 'KeyS' });
  expect(input.drive().forward).toBe(0);
  fire(page, 'keyup', { code: 'ShiftLeft' });
  expect(input.drive().run).toBe(false);
});

test('the left and right arrows turn, so a person with no mouse can look around', () => {
  const { input } = make();
  fire(page, 'keydown', { code: 'ArrowRight' });
  expect(input.drive()).toMatchObject({ side: 0, turn: 1 });
  fire(page, 'keydown', { code: 'ArrowLeft' });
  expect(input.drive().turn).toBe(0);
});

test('shortcuts, other keys, and typing in a field do not move the camera', () => {
  const { input } = make();
  expect(fire(page, 'keydown', { code: 'KeyS', metaKey: true }).defaultPrevented).toBe(false);
  expect(fire(page, 'keydown', { code: 'KeyZ' }).defaultPrevented).toBe(false);
  const field = new Element('input');
  const typed = Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyW' });
  Object.defineProperty(typed, 'target', { value: field });
  page.dispatchEvent(typed);
  expect(input.drive()).toEqual({ forward: 0, side: 0, up: 0, turn: 0, run: false });
});

test('Command or Ctrl goes down after a moment, and lets go of everything at the end', () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  try {
    vi.advanceTimersByTime(1000);
    const { input } = make();
    fire(page, 'keydown', { code: 'MetaLeft', metaKey: true });
    expect(input.drive().up).toBe(0); // it can still become a shortcut
    expect(fire(page, 'keydown', { code: 'KeyK', metaKey: true }).defaultPrevented).toBe(false);
    vi.advanceTimersByTime(400);
    expect(input.drive().up).toBe(0); // and it was one
    fire(page, 'keyup', { code: 'MetaLeft' });
    fire(page, 'keydown', { code: 'ControlLeft', ctrlKey: true });
    vi.advanceTimersByTime(400);
    expect(fire(page, 'keydown', { code: 'KeyW', ctrlKey: true }).defaultPrevented).toBe(true);
    expect(input.drive()).toMatchObject({ up: -1, forward: 1 });
    expect(fire(page, 'beforeunload', {}).defaultPrevented).toBe(true); // Ctrl+W: the browser asks
    fire(page, 'keyup', { code: 'ControlLeft' });
    expect(input.drive()).toMatchObject({ up: 0, forward: 0 });
    expect(fire(page, 'beforeunload', {}).defaultPrevented).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

test('over the city the letters move, and the arrows and the pointer belong to others', () => {
  const el = new Element();
  let woken = 0;
  const input = createInput(() => settings, (x, y) => looks.push([x, y]), undefined, () => woken++);
  input.attach(el as unknown as HTMLElement, true);
  expect(fire(page, 'keydown', { code: 'ArrowRight' }).defaultPrevented).toBe(false);
  fire(page, 'keydown', { code: 'KeyD' });
  fire(el, 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 10 });
  expect(input.drive()).toMatchObject({ side: 1, turn: 0 });
  expect([woken, sticks.length]).toEqual([1, 0]);
  input.detach();
  expect(input.drive().side).toBe(0);
});

test('a lost focus lets go of every key, so the camera never runs away', () => {
  const { input } = make();
  fire(page, 'keydown', { code: 'KeyD' });
  fire(page, 'blur', {});
  expect(input.drive().side).toBe(0);
});

test('touch: the left side is a stick with a limit, the right side looks, and both work together', () => {
  const { el, input } = make();
  fire(el, 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 500 });
  fire(el, 'pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 800, clientY: 300 });
  fire(page, 'pointermove', { pointerId: 1, clientX: 100, clientY: 440 });
  fire(page, 'pointermove', { pointerId: 2, clientX: 810, clientY: 320 });
  expect(input.drive()).toMatchObject({ forward: 1, side: 0, run: false });
  expect(looks[0]![0]).toBeCloseTo(0.052);
  expect(looks[0]![1]).toBeCloseTo(0.104);
  fire(page, 'pointercancel', { pointerId: 1 });
  expect(input.drive()).toMatchObject({ forward: 0, side: 0 });
});

test('the stick is round, forgives a thumb that shakes, and runs when you push far', () => {
  expect(push(3, -4)).toEqual({ forward: 0, side: 0, run: false });
  for (const a of [0, 0.7, 2, 4]) {
    const p = push(Math.cos(a) * STICK * 1.2, Math.sin(a) * STICK * 1.2);
    expect(Math.hypot(p.forward, p.side)).toBeCloseTo(1); // as fast in every direction
    expect(p.run).toBe(false);
  }
  const half = push(0, -STICK / 2);
  expect(half.forward).toBeGreaterThan(0.3);
  expect(half.forward).toBeLessThan(0.6);
  expect(push(0, -STICK * 1.6)).toMatchObject({ forward: 1, run: true });
});

test('the screen can draw the stick: it starts at the thumb, stays in its ring, and goes away', () => {
  const { el, input } = make();
  const down = (pointerId: number, clientX: number) => fire(el, 'pointerdown', { pointerId, pointerType: 'touch', clientX, clientY: 500 });
  down(1, 100);
  expect(sticks.at(-1)).toEqual({ x: 100, y: 500, dx: 0, dy: 0, run: false });
  fire(page, 'pointermove', { pointerId: 1, clientX: 100, clientY: 300 });
  expect(sticks.at(-1)).toEqual({ x: 100, y: 500, dx: 0, dy: expect.closeTo(-STICK), run: true });
  expect(input.drive()).toMatchObject({ forward: 1, run: true });
  down(2, 200); // a second finger on the left looks around, and does not take the stick
  fire(page, 'pointerup', { pointerId: 2 });
  expect(input.drive().forward).toBe(1);
  fire(page, 'pointerup', { pointerId: 1 });
  expect(sticks.at(-1)).toBeNull();
  expect(input.drive()).toMatchObject({ forward: 0, run: false });
});

test('the look speed comes from the settings', () => {
  settings = { ...settings, look: 2 };
  const { el } = make();
  fire(el, 'pointerdown', { pointerId: 1, pointerType: 'mouse', button: 2, clientX: 500, clientY: 0 });
  fire(page, 'pointermove', { pointerId: 1, clientX: 510, clientY: 10 });
  expect(looks[0]![0]).toBeCloseTo(0.104);
  expect(looks[0]![1]).toBeCloseTo(0.104);
});

test('detach stops everything', () => {
  const { input } = make();
  input.setUp(1);
  expect(input.drive().up).toBe(1);
  input.detach();
  fire(page, 'keydown', { code: 'KeyW' });
  expect(input.drive()).toEqual({ forward: 0, side: 0, up: 0, turn: 0, run: false });
});
