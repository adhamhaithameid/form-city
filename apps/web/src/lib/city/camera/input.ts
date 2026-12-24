/** Keys, mouse, and touch for the explore modes, as one small state that the frame loop reads. */
import type { Drive } from './explore';

export interface Settings {
  /** Look speed, 1 is normal. */
  look: number;
  /** Field of view, in degrees. */
  fov: number;
}
export const DEFAULT_SETTINGS: Settings = { look: 1, fov: 65 };

type Axis = 'forward' | 'side' | 'up' | 'turn';
const KEYS: Record<string, [axis: Axis, value: number]> = {
  KeyW: ['forward', 1], ArrowUp: ['forward', 1], KeyS: ['forward', -1], ArrowDown: ['forward', -1],
  KeyA: ['side', -1], KeyD: ['side', 1], ArrowLeft: ['turn', -1], ArrowRight: ['turn', 1],
  Space: ['up', 1], KeyE: ['up', 1], KeyQ: ['up', -1], KeyC: ['up', -1]
};
/** Command on a Mac and Ctrl elsewhere go down. They also start shortcuts, so they must be held for a moment first. */
const DOWN = /^(Meta|Control)/;
const HOLD = 160; // ms
/** With Command or Ctrl held, only these keys still move. The others are shortcuts of the browser or the app. */
const WITH_DOWN = /^(Key[WASD]|Arrow)/;
/** Finger travel for full speed, in pixels. */
export const STICK = 56;
/** A thumb is never still: this much of the travel does nothing. */
const DEAD = 0.12;
/** Push this much past the edge to run. */
const RUN = 1.5;

/** What the screen shows of the stick: where the thumb went down, and where the knob is, in pixels. */
export interface Stick {
  x: number;
  y: number;
  dx: number;
  dy: number;
  run: boolean;
}
/** The wish of a thumb that is `dx`, `dy` pixels from where it went down. The stick is round, so all directions are as fast. */
export function push(dx: number, dy: number): { forward: number; side: number; run: boolean } {
  const far = Math.hypot(dx, dy) / STICK;
  if (far < DEAD) return { forward: 0, side: 0, run: false };
  const k = Math.min(1, (far - DEAD) / (1 - DEAD)) / (far * STICK);
  return { forward: -dy * k, side: dx * k, run: far > RUN };
}

export function createInput(settings: () => Settings, onlook: (dx: number, dy: number) => void, onstick: (s: Stick | null) => void = () => {}, onkey: () => void = () => {}) {
  const held = new Set<string>();
  let downSince = 0; // when Command or Ctrl went down. 0 is up, or part of a shortcut
  const goesDown = () => downSince > 0 && performance.now() - downSince > HOLD;
  const rest = { forward: 0, side: 0, run: false };
  let stick = rest;
  let up = 0;
  let detach = () => {};
  const turn = (dx: number, dy: number, k: number) => {
    const s = settings();
    onlook(dx * k * s.look, dy * k * s.look);
  };
  return {
    /** Read the wishes of the player. `turn` is for the arrow keys: a person with no mouse must be able to look around. */
    drive(): Drive & { turn: number } {
      const d = { forward: stick.forward, side: stick.side, up, turn: 0 };
      for (const k of held) if (KEYS[k]) d[KEYS[k][0]] += KEYS[k][1];
      if (goesDown()) d.up -= 1;
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      return { forward: clamp(d.forward), side: clamp(d.side), up: clamp(d.up), turn: clamp(d.turn), run: stick.run || held.has('ShiftLeft') || held.has('ShiftRight') };
    },
    setUp: (v: number) => void (up = v),
    /** `keysOnly` leaves the pointer to somebody else, and the arrows too: over the city they go from question to question. */
    attach(el: HTMLElement, keysOnly = false) {
      detach();
      const off = new AbortController();
      const o = { signal: off.signal };
      const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && (e.target.closest('dialog, input, select, textarea') !== null || (e.code === 'Space' && e.target.closest('button') !== null));
      addEventListener('keydown', (e) => {
        if (typing(e) || e.altKey) return;
        if (DOWN.test(e.code)) {
          if (!e.repeat) downSince = performance.now();
          return onkey();
        }
        if (keysOnly && e.code.startsWith('Arrow')) return;
        // Command+S at one stroke is a shortcut. S while you go down already is a move.
        if ((e.metaKey || e.ctrlKey) && !(goesDown() && WITH_DOWN.test(e.code))) return void (downSince = 0);
        if (!KEYS[e.code] && !e.code.startsWith('Shift')) return;
        held.add(e.code);
        onkey();
        if (e.code.startsWith('Shift')) return;
        e.preventDefault(); // the page must not scroll
      }, o);
      addEventListener('keyup', (e) => {
        held.delete(e.code);
        if (!DOWN.test(e.code)) return;
        downSince = 0;
        held.clear(); // a Mac does not tell about keys that went up while Command was down
      }, o);
      addEventListener('blur', () => { held.clear(); downSince = 0; }, o);
      // Command+W and Ctrl+W close the tab, and no page can stop that. So the browser asks first.
      addEventListener('beforeunload', (e) => { if (downSince) e.preventDefault(); }, o);
      if (keysOnly) return void (detach = () => { off.abort(); held.clear(); downSince = 0; });
      const fingers = new Map<number, { x: number; y: number; x0: number; y0: number; stick: boolean }>();
      el.addEventListener('pointerdown', (e) => {
        // Touch: the left part of the screen is a stick, and the rest looks around.
        const isStick = e.pointerType === 'touch' && e.clientX < innerWidth * 0.42 && ![...fingers.values()].some((f) => f.stick);
        if (isStick) onstick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0, run: false });
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, stick: isStick });
        if (e.pointerType === 'mouse' && e.button === 0 && !document.pointerLockElement) {
          // The browser may refuse. Dragging still works then.
          try {
            void Promise.resolve(el.requestPointerLock?.()).catch(() => {});
          } catch { /* no pointer lock */ }
        }
      }, o);
      addEventListener('pointermove', (e) => {
        if (document.pointerLockElement === el) return turn(e.movementX, e.movementY, 0.0022);
        const f = fingers.get(e.pointerId);
        if (!f) return;
        if (f.stick) {
          const [dx, dy] = [e.clientX - f.x0, e.clientY - f.y0];
          stick = push(dx, dy);
          const k = Math.min(1, STICK / (Math.hypot(dx, dy) || 1));
          onstick({ x: f.x0, y: f.y0, dx: dx * k, dy: dy * k, run: stick.run });
        } else turn(e.clientX - f.x, e.clientY - f.y, 0.0052);
        f.x = e.clientX;
        f.y = e.clientY;
      }, o);
      const lift = (e: PointerEvent) => {
        if (fingers.get(e.pointerId)?.stick) {
          stick = rest;
          onstick(null);
        }
        fingers.delete(e.pointerId);
      };
      addEventListener('pointerup', lift, o);
      addEventListener('pointercancel', lift, o);
      detach = () => {
        off.abort();
        held.clear();
        downSince = 0;
        stick = rest;
        up = 0;
        onstick(null);
        if (document.pointerLockElement === el) document.exitPointerLock();
      };
    },
    detach: () => detach()
  };
}
