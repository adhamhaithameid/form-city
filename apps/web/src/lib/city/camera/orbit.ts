import { eyeOf, type Frame } from './frame';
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
  /** The frame that the camera shows now, or the goal of the flight that runs. */
  current(): Frame | undefined;
  /** True while a flight runs. The page runs its frame task only while this is true. */
  readonly moving: boolean;
}

const EPS = 0.02;

export function createOrbit(): OrbitMode {
  let ctx: ModeContext | undefined;
  let goal: Frame | undefined;
  let moving = false;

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
      controls.update();
      if (gap < EPS || k === 1) moving = false;
    }
  };
}
