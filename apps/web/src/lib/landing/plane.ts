/**
 * A small plane that tows an advertising banner across the sky: "Form City is opening soon".
 * Click the plane, the ropes, or the cloth, and the demo opens.
 *
 * - The banner is cloth. A grid of points moves with a travelling wave that grows toward the free end,
 *   the free end sags, and the light changes with the ripples (normals are rebuilt each frame).
 * - The words are printed on the fabric texture: weave, ink that does not cover the threads fully,
 *   a stitched hem, and a bump map of the weave.
 * - The flight starts at the left edge of the screen and ends at the right edge. The lane is chosen from the
 *   camera when the pass starts, so the plane is always above the headline, in clear sky.
 * - It is decoration and a link. No network, no random numbers that change between visits.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  DoubleSide,
  Euler,
  Group,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
  type Raycaster
} from 'three';
import { mulberry32 } from '@form-city/city';
import { hex, rgb } from './common';

export const TEXT = 'Form City is opening soon';

/** Sizes in scene units. A tower floor is 1.22. */
export const BANNER = { length: 38, height: 7, cols: 56, rows: 8, rope: 11 };
/** The plane bobs by BOB_A at BOB_W rad/s. The cloth follows that motion late, the more so toward its free end. */
export const BOB_A = 0.7;
export const BOB_W = 0.9;
const LAG = 2.2; // seconds of delay at the free end
const SCALE = 1.7; // the plane is drawn small, then scaled, so the proportions of the model are easy to read
const HOOK = new Vector3(-2.9 * SCALE, 0.1 * SCALE, 0);
/** Plane nose to banner tail. Used to start and end the pass off screen. */
export const TOTAL = 4 * SCALE + BANNER.rope + BANNER.length;

/**
 * Where a point of the cloth is, measured from the pole at the front of the banner.
 * `s` is 0 at the pole and 1 at the free end. `v` is -1 at the bottom edge and 1 at the top edge. `t` is seconds.
 * The pole end does not ripple. The ripple grows toward the free end.
 */
export function clothPoint(s: number, v: number, t: number, out: [number, number, number] = [0, 0, 0]) {
  const late = BOB_A * (Math.sin(BOB_W * (t - LAG * s)) - Math.sin(BOB_W * t)); // the plane has bobbed already, the cloth has not yet
  const gustK = 1 + 0.25 * Math.sin(0.55 * t - 2.1 * s); // the ripple swells and calms as air gusts pass down the cloth
  const grow = (0.07 * Math.sqrt(s) + Math.pow(s, 1.4)) * gustK; // 0 at the pole
  const phase = (2 * Math.PI * s * BANNER.length) / 15 - 3.2 * t + 0.7 * v;
  const sag = 3.1 * s * s; // the free end hangs lower
  const taper = 1 - 0.1 * s; // the cloth is a little narrower toward the end
  out[0] = -s * BANNER.length + 0.7 * grow * Math.sin(phase + 0.6); // the cloth pulls in a little as it ripples
  out[1] = (v * BANNER.height * taper) / 2 - sag + late + 1.45 * grow * Math.sin(phase) + 0.35 * grow * Math.sin(2 * phase + 1.3);
  out[2] = 1.7 * grow * Math.sin(phase + 1.1) + 0.45 * grow * Math.sin(2 * phase + 0.4);
  return out;
}

/** Start and end of one pass: the same depth and height on screen, from past the left edge to past the right edge. */
export function flightPath(camera: PerspectiveCamera, depth = 85, ndcY = 0.2) {
  camera.updateMatrixWorld();
  const halfW = depth * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
  const extra = (TOTAL + 8) / halfW; // in screen widths: the whole plane and banner start off screen, and end off screen
  const at = (nx: number) => {
    const p = new Vector3(nx, ndcY, 0.5).unproject(camera);
    const dir = p.sub(camera.position).normalize();
    // `depth` is measured along the view axis, so every point of the lane stays at the same depth.
    const fwd = camera.getWorldDirection(new Vector3());
    return camera.position.clone().addScaledVector(dir, depth / dir.dot(fwd));
  };
  return { start: at(-1 - extra), end: at(1 + extra) };
}

function weaveCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const rand = mulberry32(0xfab12c);
  x.fillStyle = '#808080';
  x.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < 32; i++) {
      x.fillStyle = (i + j) % 2 ? '#9a9a9a' : '#686868'; // over, under: a plain weave
      x.fillRect(i * 4, j * 4, 4, 4);
    }
  for (let k = 0; k < 900; k++) {
    x.fillStyle = `rgba(128,128,128,${0.1 + rand() * 0.2})`;
    x.fillRect(rand() * 128, rand() * 128, 2, 2);
  }
  return c;
}

/** The printed banner: cloth, weave, ink, and a stitched hem. */
function bannerCanvas(): HTMLCanvasElement {
  const W = 2048;
  const H = Math.round((W * BANNER.height) / BANNER.length);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const rand = mulberry32(0xba44e7);

  // Cloth, slightly warm white.
  x.fillStyle = '#f4efe2';
  x.fillRect(0, 0, W, H);

  // Ink: three amber bars like the site mark, then the words, a little uneven at the edge.
  const ink = '#16224a';
  const amber = '#e07b12';
  const base = H * 0.5;
  const bars = [0.34, 0.6, 0.46];
  x.fillStyle = amber;
  bars.forEach((hgt, i) => {
    const bw = H * 0.13;
    const bh = H * hgt;
    x.fillRect(H * 0.5 + i * bw * 1.5, base + H * 0.3 - bh, bw, bh);
  });
  const left = H * 0.5 + 3 * H * 0.13 * 1.5 + H * 0.16;
  const family = '"Inter Variable", Inter, system-ui, sans-serif';
  x.textBaseline = 'alphabetic';
  x.font = `700 200px ${family}`;
  const fit = Math.min(260, (200 * (W - left - H * 0.55)) / x.measureText(TEXT).width);
  x.font = `700 ${fit}px ${family}`;
  const ty = base + fit * 0.34;
  x.fillStyle = ink;
  x.shadowColor = 'rgba(22,34,74,0.55)'; // ink bleeds into the threads a little
  x.shadowBlur = 3;
  x.fillText(TEXT, left, ty);
  x.shadowBlur = 0;
  x.fillText(TEXT, left, ty);

  // Ink does not fill every thread: cloth shows through in specks.
  for (let k = 0; k < 16000; k++) {
    x.fillStyle = `rgba(244,239,226,${0.18 + rand() * 0.3})`;
    x.fillRect(rand() * W, rand() * H, 1 + rand() * 1.6, 1 + rand() * 1.6);
  }

  // The weave runs over everything, print included.
  x.lineWidth = 1;
  for (let y = 0; y < H; y += 3) {
    x.strokeStyle = 'rgba(60,48,28,0.075)';
    x.beginPath();
    x.moveTo(0, y + 0.5);
    x.lineTo(W, y + 0.5);
    x.stroke();
  }
  for (let xx = 0; xx < W; xx += 3) {
    x.strokeStyle = 'rgba(60,48,28,0.06)';
    x.beginPath();
    x.moveTo(xx + 0.5, 0);
    x.lineTo(xx + 0.5, H);
    x.stroke();
  }
  for (let k = 0; k < 14000; k++) {
    const g = rand() > 0.5 ? 255 : 40;
    x.fillStyle = `rgba(${g},${g},${g},${0.02 + rand() * 0.05})`;
    x.fillRect(rand() * W, rand() * H, 3, 3);
  }

  // Hem: darker, stitched.
  const edge = x.createLinearGradient(0, 0, 0, H);
  edge.addColorStop(0, 'rgba(70,55,30,0.28)');
  edge.addColorStop(0.07, 'rgba(70,55,30,0)');
  edge.addColorStop(0.93, 'rgba(70,55,30,0)');
  edge.addColorStop(1, 'rgba(70,55,30,0.28)');
  x.fillStyle = edge;
  x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(110,92,60,0.7)';
  x.lineWidth = 2;
  x.setLineDash([13, 9]);
  for (const y of [22, H - 22]) {
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(W, y);
    x.stroke();
  }
  x.beginPath();
  x.moveTo(W - 22, 0);
  x.lineTo(W - 22, H);
  x.stroke();
  x.setLineDash([]);
  return c;
}

export type Plane = ReturnType<typeof makePlane>;

export function makePlane() {
  const group = new Group();
  group.visible = false;

  // ── The plane: high wing, yellow, low poly ──
  const craft = new Group(); // the plane, before it is scaled
  craft.scale.setScalar(SCALE);
  group.add(craft);
  const body = new MeshLambertMaterial({ color: hex(0xf0b92f), emissive: rgb(0.34, 0.24, 0.04) });
  const white = new MeshLambertMaterial({ color: hex(0xeceff4), emissive: rgb(0.3, 0.3, 0.33) });
  const dark = new MeshLambertMaterial({ color: hex(0x1b2230) });
  const add = (geo: BufferGeometry, mat: MeshLambertMaterial | MeshBasicMaterial, x = 0, y = 0, z = 0) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    craft.add(m);
    return m;
  };
  const fuselage = add(new CapsuleGeometry(0.55, 3.6, 4, 10), body);
  fuselage.rotation.z = Math.PI / 2;
  add(new BoxGeometry(1.5, 0.13, 9.4), body, 0.35, 0.78, 0); // wing
  add(new BoxGeometry(0.28, 0.9, 0.12), white, 0.35, 0.36, 1.6); // struts
  add(new BoxGeometry(0.28, 0.9, 0.12), white, 0.35, 0.36, -1.6);
  add(new BoxGeometry(1.0, 0.09, 3.3), body, -2.5, 0.2, 0); // tail plane
  const fin = add(new BoxGeometry(1.2, 1.3, 0.1), body, -2.55, 0.85, 0);
  fin.rotation.z = -0.12;
  add(new BoxGeometry(0.9, 0.34, 0.9), dark, 0.75, 0.46, 0); // windscreen
  const spinner = add(new ConeGeometry(0.34, 0.7, 10), white, 2.35, 0, 0);
  spinner.rotation.z = -Math.PI / 2;
  const prop = new Group();
  prop.position.set(2.75, 0, 0);
  craft.add(prop);
  const blade = new Mesh(new BoxGeometry(0.1, 3.3, 0.24), dark);
  prop.add(blade);
  const blur = new Mesh(new CircleGeometry(1.65, 20), new MeshBasicMaterial({ color: hex(0xdde3ee), transparent: true, opacity: 0.2, side: DoubleSide, depthWrite: false }));
  blur.rotation.y = Math.PI / 2;
  prop.add(blur);
  for (const z of [1.1, -1.1]) add(new BoxGeometry(0.12, 0.5, 0.12), dark, 1.0, -0.65, z).rotation.z = 0.2;
  const lightMat = (c: number) => new MeshBasicMaterial({ color: hex(c) });
  const redLamp = add(new SphereGeometry(0.16, 8, 6), lightMat(0xff3b30), 0.3, 0.78, -4.7);
  add(new SphereGeometry(0.16, 8, 6), lightMat(0x35e07a), 0.3, 0.78, 4.7);
  const beacon = add(new SphereGeometry(0.2, 8, 6), lightMat(0xff3b30), -2.55, 1.55, 0);

  // ── Ropes and pole ──
  const poleX = HOOK.x - BANNER.rope;
  const poleY = HOOK.y - 1.2; // the cloth hangs a little below the hook
  const top = poleY + BANNER.height / 2;
  const bottom = poleY - BANNER.height / 2;
  const ropes = new LineSegments(
    new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([HOOK.x, HOOK.y, 0, poleX, top, 0, HOOK.x, HOOK.y, 0, poleX, bottom, 0]), 3)),
    new LineBasicMaterial({ color: hex(0x586174) })
  );
  group.add(ropes);
  const pole = new Mesh(new BoxGeometry(0.22, BANNER.height + 0.5, 0.22), dark); // not part of the scaled plane
  pole.position.set(poleX, poleY, 0);
  group.add(pole);

  // ── The cloth ──
  const geo = new PlaneGeometry(1, 1, BANNER.cols, BANNER.rows);
  const nx = BANNER.cols + 1;
  const ny = BANNER.rows + 1;
  const pos = geo.getAttribute('position') as BufferAttribute;
  const tmp: [number, number, number] = [0, 0, 0];
  const shape = (t: number) => {
    for (let r = 0; r < ny; r++)
      for (let c = 0; c < nx; c++) {
        // Column 0 is the free end (the text starts there), the last column is at the pole.
        clothPoint(1 - c / BANNER.cols, 1 - (2 * r) / BANNER.rows, t, tmp);
        pos.setXYZ(r * nx + c, poleX + tmp[0], poleY + tmp[1], tmp[2]);
      }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  };
  shape(0);

  const map = new CanvasTexture(bannerCanvas());
  map.colorSpace = LinearSRGBColorSpace; // display colours: the renderer outputs them unchanged
  map.anisotropy = 8;
  map.minFilter = LinearFilter;
  const bump = new CanvasTexture(weaveCanvas());
  bump.wrapS = bump.wrapT = RepeatWrapping;
  bump.repeat.set(70, 12);
  // The font may arrive after the first picture. Print again when it has.
  if (typeof document !== 'undefined' && document.fonts?.load) {
    document.fonts.load('700 100px "Inter Variable"').then(() => {
      map.image = bannerCanvas();
      map.needsUpdate = true;
    }, () => {});
  }
  const backMap = map.clone();
  backMap.wrapS = RepeatWrapping;
  backMap.repeat.x = -1; // seen from behind, the words read the right way round
  backMap.offset.x = 1;
  backMap.needsUpdate = true;
  const cloth = (side: 0 | 1, t: CanvasTexture) =>
    new MeshLambertMaterial({ map: t, bumpMap: bump, bumpScale: 0.45, emissive: rgb(1, 1, 1), emissiveMap: t, emissiveIntensity: 0.7, side });
  const front = new Mesh(geo, cloth(0, map));
  const back = new Mesh(geo, cloth(1, backMap));
  front.frustumCulled = back.frustumCulled = false;
  group.add(front, back);
  const clothMats = [front.material as MeshLambertMaterial, back.material as MeshLambertMaterial];

  // A flat, invisible card around the whole thing, so a finger can find it. It is not drawn.
  const pad = 1.6;
  const card = new Mesh(
    new PlaneGeometry(TOTAL + pad, BANNER.height + 2 * pad),
    new MeshBasicMaterial({ visible: false, side: DoubleSide })
  );
  card.position.set(poleX - BANNER.length / 2 + 2, poleY - 1.2, 0);
  group.add(card);
  const pickables: Object3D[] = [];
  group.traverse((o) => {
    if ((o as Mesh).isMesh && o !== blur) pickables.push(o); // the whole plane, the cloth, and the card
  });

  // ── Flight ──
  const DURATION = 26;
  const state = { mode: 'idle' as 'idle' | 'wait' | 'fly' | 'still', wait: 0, t: 0, clock: 0, spin: 0 };
  const start = new Vector3();
  const end = new Vector3();
  const dir = new Vector3();
  const basis = new Matrix4();
  const up = new Vector3(0, 1, 0);
  const side = new Vector3();
  const euler = new Euler();
  const centre = new Vector3();
  const ndc = new Vector3();
  let wasDay = -1;

  const spawn = (camera: PerspectiveCamera, progress = 0) => {
    const p = flightPath(camera);
    start.copy(p.start);
    end.copy(p.end);
    dir.copy(end).sub(start).normalize();
    state.t = progress * DURATION;
    state.mode = 'fly';
  };

  function place(clock: number) {
    const k = Math.min(1, state.t / DURATION);
    group.position.lerpVectors(start, end, k);
    group.position.y += Math.sin(clock * BOB_W) * BOB_A;
    side.crossVectors(dir, up).normalize();
    basis.makeBasis(dir, up, side);
    group.quaternion.setFromRotationMatrix(basis);
    euler.set(Math.sin(clock * 0.7) * 0.05, 0, Math.cos(clock * 0.9) * 0.025);
    group.rotateX(euler.x);
    group.rotateZ(euler.z);
  }

  return {
    group,
    pickables,
    /** Start the first pass after `delay` seconds. With `still`, show one pose and never move. */
    arm(delay: number, camera: PerspectiveCamera, still = false) {
      if (still) {
        spawn(camera, 0.5);
        state.mode = 'still';
        state.clock = 2.4;
        shape(state.clock);
        place(state.clock);
        group.visible = true;
      } else {
        state.mode = 'wait';
        state.wait = delay;
      }
    },
    get flying() {
      return group.visible;
    },
    update(dt: number, camera: PerspectiveCamera, day: number) {
      if (day !== wasDay) {
        wasDay = day;
        for (const m of clothMats) m.emissiveIntensity = 0.7 * (1 - day); // at night the banner is lit from inside
        redLamp.visible = day < 0.5;
        beacon.visible = day < 0.5;
      }
      if (state.mode === 'wait') {
        state.wait -= dt;
        if (state.wait <= 0) {
          spawn(camera);
          group.visible = true;
        }
      }
      if (state.mode === 'fly') {
        state.t += dt;
        state.clock += dt;
        state.spin += dt * 60;
        prop.rotation.x = state.spin;
        shape(state.clock);
        place(state.clock);
        const lamp = Math.sin(state.clock * 6) > 0.6;
        beacon.visible = lamp && day < 0.5;
        if (state.t >= DURATION) {
          group.visible = false;
          state.mode = 'wait';
          state.wait = 14; // a pause, then the next pass
        }
      }
    },
    /** Distance to the plane, banner, or rope under the ray, or null. */
    pick(ray: Raycaster): number | null {
      if (!group.visible) return null;
      const hit = ray.intersectObjects(pickables, false)[0];
      return hit ? hit.distance : null;
    },
    /** The middle of the banner on screen, in CSS pixels, or null when it is not on screen. */
    screen(camera: PerspectiveCamera, width: number, height: number): [number, number] | null {
      if (!group.visible) return null;
      centre.set(poleX - BANNER.length / 2, poleY - 1.5, 0);
      group.localToWorld(centre);
      ndc.copy(centre).project(camera);
      if (ndc.z > 1 || Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) return null;
      return [(ndc.x * 0.5 + 0.5) * width, (1 - (ndc.y * 0.5 + 0.5)) * height];
    }
  };
}
