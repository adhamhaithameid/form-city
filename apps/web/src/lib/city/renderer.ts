/** The WebGL renderer of the city, and the question "does this computer have a graphics card?" */
import { WebGLRenderer } from 'three';
import { hasNoCard } from './quality';

let answer: boolean | undefined;

/** True when the browser draws with the processor. It asks a small context of its own once, before the first frame. */
export function isWeak(): boolean {
  if (answer !== undefined) return answer;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return (answer = false); // no 3D at all: the page shows its text
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  answer = hasNoCard(name, () => probeTime(gl));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return answer;
}

/**
 * The time in ms to read a small picture 64 times for each of a million pixels. A graphics card has parts made for this:
 * an Apple M1 needs 5 ms. The processor of the same computer needs 160 ms.
 */
function probeTime(gl: WebGL2RenderingContext): number {
  gl.canvas.width = gl.canvas.height = PROBE;
  const program = gl.createProgram();
  const add = (kind: number, source: string) => {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;${source}`);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  };
  add(gl.VERTEX_SHADER, 'void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }');
  add(gl.FRAGMENT_SHADER, 'uniform sampler2D map; out vec4 o; void main() { vec4 v = gl_FragCoord / 1024.; for (int i = 0; i < 64; i++) v = texture(map, v.xy * 1.7 + v.zw); o = v; }');
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(64 * 64 * 4).map((_, i) => (i * 2654435761) >>> 24));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const draw = (size: number) => {
    gl.viewport(0, 0, size, size);
    const start = performance.now();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); // waits for the picture
    return performance.now() - start;
  };
  draw(16); // the first picture also builds the program
  // The best of three: another program can make one picture slow.
  return Math.min(draw(PROBE), draw(PROBE), draw(PROBE));
}
const PROBE = 1024;

/** The page never draws straight to the canvas with smooth edges: post.ts makes them. A second buffer for them would cost 200 MB on a large screen. */
export const createRenderer = (canvas: HTMLCanvasElement) => new WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false, alpha: true });
