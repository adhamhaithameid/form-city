import { eyeOf, type Frame } from './frame';
import type { Drive } from './explore';
import type { CameraMode, InputState, ModeContext } from './types';

export interface OrbitMode extends CameraMode {
  id: 'orbit';
  /** Jump to a frame at once. */
  place(f: Frame): void;
  /** Start an eased flight to a frame. */
  flyTo(f: Frame): void;
  /** Stop a flight where it is: the hand of the user is on the camera. */
  stop(): void;
  /** Zoom by a factor and turn around the target, for the buttons and the keys. Both are short flights. */
  dolly(k: number): void;
  turn(angle: number): void;
  /** Move over the land with the keys, and up or down. `reach` is how far from the middle you can go. Returns false when it stands still. */
  travel(wish: Drive, dt: number, limits: Limits): boolean;
  /** The frame that the camera shows now, or the goal of the flight that runs. */
  current(): Frame | undefined;
  /** True while a flight runs. The page runs its frame task only while this is true. */
  readonly moving: boolean;
}

export interface Limits {
  middle: [x: number, z: number];
  reach: number;
  /** The nearest and the farthest place of the camera from the point that it looks at. */
  near: number;
  far: number;
}
const EPS = 0.02;

export function createOrbit(): OrbitMode {
  let ctx: ModeContext | undefined;
  let goal: Frame | undefined;
  let moving = false;
  const pace = { forward: 0, side: 0, up: 0 }; // the keys, but smooth

  const jump = (f: Frame) => {
    if (!ctx) return;
    ctx.camera.position.set(...eyeOf(f));
    ctx.controls.target.set(...f.target);
    ctx.controls.update();
  };

  const current = (): Frame | undefined => {
    if (!ctx) return undefined;
    if (moving && goal) return goal;
    const { camera, controls } = ctx;
    const d = camera.position.distanceTo(controls.target);
    const t = controls.target;
    return { target: [t.x, t.y, t.z], distance: d, dir: [(camera.position.x - t.x) / d, (camera.position.y - t.y) / d, (camera.position.z - t.z) / d] };
  };

  return {
    id: 'orbit',
    current,
    get moving() {
      return moving;
    },
    enter(c) {
      ctx = c;
    },
    exit() {
      ctx = undefined;
      goal = undefined;
      moving = false;
    },
    place(f) {
      goal = f;
      moving = false;
      jump(f);
    },
    flyTo(f) {
      goal = f;
      moving = true;
    },
    stop() {
      moving = false;
    },
    dolly(k) {
      const f = current();
      if (f) this.flyTo({ ...f, distance: Math.max(9, f.distance * k) });
    },
    turn(angle) {
      const f = current();
      if (!f) return;
      const [x, y, z] = f.dir;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      this.flyTo({ ...f, dir: [x * c + z * s, y, z * c - x * s] });
    },
    travel(wish, dt, limits) {
      if (!ctx) return false;
      const k = 1 - Math.exp(-dt * 9);
      let most = 0;
      for (const a of ['forward', 'side', 'up'] as const) {
        pace[a] += (wish[a] - pace[a]) * k;
        most = Math.max(most, Math.abs(pace[a]));
      }
      if (most < 0.01) return false;
      moving = false; // the hand is stronger than a flight
      const { camera, controls } = ctx;
      const { position } = camera;
      const { target } = controls;
      const far = position.distanceTo(target);
      const run = wish.run ? 2.4 : 1;
      // The side of the picture gives the directions, so this also works from straight above.
      const m = camera.matrixWorld.elements;
      const n = Math.hypot(m[0], m[2]) || 1;
      const [rx, rz] = [m[0] / n, m[2] / n];
      const step = Math.max(10, far) * 0.5 * run * dt;
      let [x, z] = [target.x + (rx * pace.side + rz * pace.forward) * step - limits.middle[0], target.z + (rz * pace.side - rx * pace.forward) * step - limits.middle[1]];
      const out = Math.max(1, Math.hypot(x, z) / limits.reach);
      [x, z] = [x / out + limits.middle[0], z / out + limits.middle[1]];
      const zoom = Math.min(limits.far, Math.max(limits.near, far * Math.exp(pace.up * dt * 0.9 * run))) / far;
      position.set(x + (position.x - target.x) * zoom, target.y + (position.y - target.y) * zoom, z + (position.z - target.z) * zoom);
      target.set(x, target.y, z);
      controls.update();
      return true;
    },
    update(dt: number, input: InputState) {
      if (!ctx || !goal || !moving) return;
      const { camera, controls } = ctx;
      const k = input.reducedMotion ? 1 : 1 - Math.exp(-dt * 5.5);
      const eye = eyeOf(goal);
      let gap = 0;
      for (const i of [0, 1, 2] as const) {
        const axis = (['x', 'y', 'z'] as const)[i];
        const dp = eye[i] - camera.position[axis];
        const dq = goal.target[i] - controls.target[axis];
        camera.position[axis] += dp * k;
        controls.target[axis] += dq * k;
        gap = Math.max(gap, Math.abs(dp), Math.abs(dq));
      }
      if (gap >= EPS && k < 1) return void controls.update();
      moving = false;
      jump(goal); // the last few centimetres at once: the same view always gives the same picture
    }
  };
}
