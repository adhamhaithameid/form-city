import type { PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/** What a camera mode may touch. */
export interface ModeContext {
  camera: PerspectiveCamera;
  controls: OrbitControls;
}

/** What the page tells a mode on each update. */
export interface InputState {
  reducedMotion: boolean;
}

/** PLAN 9.1. `orbit` looks at the city from outside. The others move through it: see explore.ts. */
export type ModeId = 'orbit' | 'walk' | 'drone' | 'bird' | 'car' | 'bike';
export type ExploreId = Exclude<ModeId, 'orbit'>;

export interface CameraMode {
  id: ModeId;
  enter(ctx: ModeContext): void;
  update(dt: number, input: InputState): void;
  exit(): void;
}
