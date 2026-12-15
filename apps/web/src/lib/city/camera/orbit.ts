import { eyeOf, type Frame } from './frame';
import type { CameraMode, InputState, ModeContext } from './types';

export interface OrbitMode extends CameraMode {
  id: 'orbit';
  /** Jump to a frame at once. */
  place(f: Frame): void;
  /** Start an eased flight to a frame. */
  flyTo(f: Frame): void;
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

  return {
    id: 'orbit',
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
    update(dt: number, input: InputState) {
      if (!ctx || !goal || !moving) return;
      const { camera, controls } = ctx;
      const k = input.reducedMotion ? 1 : 1 - Math.exp(-dt * 5);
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
