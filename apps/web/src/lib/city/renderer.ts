/** The WebGL renderer of the city, and the question "does this computer have a graphics card?" */
import { WebGLRenderer } from 'three';
import { isSoftware } from './quality';

let answer: boolean | undefined;

/** True when the browser draws with the processor. It asks a small context of its own once, because smooth edges must be chosen before the first frame. */
export function isWeak(): boolean {
  if (answer !== undefined) return answer;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return (answer = false); // no 3D at all: the page shows its text
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  answer = isSoftware(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return answer;
}

export const createRenderer = (canvas: HTMLCanvasElement) => new WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: !isWeak(), alpha: true });
