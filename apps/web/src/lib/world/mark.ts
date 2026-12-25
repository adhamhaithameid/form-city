/** A soft frame of light on the ground round a building: the one that you point at, and the one that is open. */
import { AdditiveBlending, Color, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';

const PAD = 2.2;

export function makeMark() {
  const uniforms = { uHalf: { value: new Vector2(1, 1) }, uColor: { value: new Color() }, uOn: { value: 0 }, uRound: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vP; uniform vec2 uHalf; void main() { vP = position.xz * 2.0 * (uHalf + float(' + PAD + ')); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vP.x, 0.0, vP.y, 1.0); }',
    fragmentShader: `precision highp float; varying vec2 vP; uniform vec2 uHalf; uniform vec3 uColor; uniform float uOn; uniform float uRound;
      void main() {
        float r = mix(0.5, min(uHalf.x, uHalf.y), uRound);
        vec2 q = abs(vP) - uHalf + r;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; // how far outside the wall
        float w = fwidth(d);
        float line = 1.0 - smoothstep(0.05, 0.05 + max(w, 0.02), abs(d - 0.3) - 0.05);
        float glow = exp(-max(d, 0.0) * 1.7) * step(0.0, d) * (1.0 - smoothstep(1.4, ${PAD.toFixed(1)}, d));
        float a = max(line * 0.95, glow * 0.55) * uOn;
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor, a);
      }`
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  return {
    mesh,
    /** Put it round a building that is `w` by `d`. */
    round(x: number, y: number, z: number, w: number, d: number, drum = false) {
      mesh.position.set(x, y + 0.02, z);
      uniforms.uHalf.value.set(w / 2, d / 2);
      uniforms.uRound.value = drum ? 1 : 0;
    },
    paint(color: string, night: boolean) {
      uniforms.uColor.value.set(color).convertLinearToSRGB();
      material.blending = night ? AdditiveBlending : NormalBlending;
    },
    /** 0 is off, and 1 is full. */
    set on(v: number) {
      uniforms.uOn.value = v;
      mesh.visible = v > 0.01;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    }
  };
}
