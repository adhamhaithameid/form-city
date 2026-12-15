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

/** PLAN 9.1. Only `orbit` exists in milestone 3. */
export interface CameraMode {
  id: 'orbit' | 'drone' | 'bird' | 'walk' | 'vehicle';
  enter(ctx: ModeContext): void;
  update(dt: number, input: InputState): void;
  exit(): void;
}
