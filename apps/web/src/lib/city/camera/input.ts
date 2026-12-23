/** Keys, mouse, and touch for the explore modes, as one small state that the frame loop reads. */
import type { Drive } from './explore';

export interface Settings {
  /** Look speed, 1 is normal. */
  look: number;
  invert: boolean;
  /** Run without holding a key. */
  alwaysRun: boolean;
  /** Field of view, in degrees. */
  fov: number;
}
export const DEFAULT_SETTINGS: Settings = { look: 1, invert: false, alwaysRun: false, fov: 65 };

const KEYS: Record<string, [axis: 'forward' | 'side' | 'up', value: number]> = {
  KeyW: ['forward', 1], ArrowUp: ['forward', 1], KeyS: ['forward', -1], ArrowDown: ['forward', -1],
  KeyA: ['side', -1], ArrowLeft: ['side', -1], KeyD: ['side', 1], ArrowRight: ['side', 1],
  Space: ['up', 1], KeyE: ['up', 1], KeyQ: ['up', -1], KeyC: ['up', -1]
};
/** Finger travel for full speed, in pixels. */
export const STICK = 56;

export function createInput(settings: () => Settings, onlook: (dx: number, dy: number) => void) {
  const held = new Set<string>();
  const stick = { forward: 0, side: 0 };
  let up = 0;
  let detach = () => {};
  const turn = (dx: number, dy: number, k: number) => {
    const s = settings();
    onlook(dx * k * s.look, dy * k * s.look * (s.invert ? -1 : 1));
  };
  return {
    /** Read the wishes of the player. */
    drive(): Drive {
      const d = { forward: stick.forward, side: stick.side, up };
      for (const k of held) if (KEYS[k]) d[KEYS[k]![0]] += KEYS[k]![1];
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      return { forward: clamp(d.forward), side: clamp(d.side), up: clamp(d.up), run: settings().alwaysRun !== (held.has('ShiftLeft') || held.has('ShiftRight')) };
    },
    setUp: (v: number) => void (up = v),
    attach(el: HTMLElement) {
      detach();
      const off = new AbortController();
      const o = { signal: off.signal };
      const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && (e.target.closest('dialog, input, select, textarea') !== null || (e.code === 'Space' && e.target.closest('button') !== null));
      addEventListener('keydown', (e) => {
        if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
        if (!KEYS[e.code] && !e.code.startsWith('Shift')) return;
        held.add(e.code);
        e.preventDefault(); // the page must not scroll
      }, o);
      addEventListener('keyup', (e) => held.delete(e.code), o);
      addEventListener('blur', () => held.clear(), o);
      const fingers = new Map<number, { x: number; y: number; x0: number; y0: number; stick: boolean }>();
      el.addEventListener('pointerdown', (e) => {
        // Touch: the left part of the screen is a stick, and the rest looks around.
        const isStick = e.pointerType === 'touch' && e.clientX < innerWidth * 0.42;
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
          stick.side = Math.max(-1, Math.min(1, (e.clientX - f.x0) / STICK));
          stick.forward = Math.max(-1, Math.min(1, (f.y0 - e.clientY) / STICK));
        } else turn(e.clientX - f.x, e.clientY - f.y, 0.0052);
        f.x = e.clientX;
        f.y = e.clientY;
      }, o);
      const lift = (e: PointerEvent) => {
        if (fingers.get(e.pointerId)?.stick) stick.forward = stick.side = 0;
        fingers.delete(e.pointerId);
      };
      addEventListener('pointerup', lift, o);
      addEventListener('pointercancel', lift, o);
      detach = () => {
        off.abort();
        held.clear();
        stick.forward = stick.side = up = 0;
        if (document.pointerLockElement === el) document.exitPointerLock();
      };
    },
    detach: () => detach()
  };
}
