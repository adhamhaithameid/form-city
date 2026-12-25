/** Builds the 3D objects of one asset. The big view and the thumbnails use the same code, so they always look the same. */
import { Box3, Group, Mesh, Vector3, type Material, type Object3D } from 'three';
import { mulberry32 } from '@form-city/city';
import { boxesOf } from '../city/boxes';
import { dressCity } from '../city/dress';
import { makeAnswers } from '../city/stage';
import { makeBatch } from '../world/batch';
import { model } from '../world/catalog';
import { P, ball, box, merge } from '../world/geo';
import { propMaterial } from '../world/material';
import { makePeople, randomLook } from '../world/people';
import { hexToRgb, type RGB, type Uniforms } from '../world/units';
import { oneBuilding, type Asset } from './assets';

export interface Shown {
  root: Group;
  bounds: Box3;
  triangles: number;
  dispose(): void;
}

const LEAF: RGB = [0.31, 0.43, 0.15];
const isPlant = (name: string) => name.startsWith('tree') || name.startsWith('bush') || name === 'hedge';

export function show(asset: Asset, uniforms: Uniforms, tint: string, wire = false): Shown {
  const root = new Group();
  const material = propMaterial(uniforms);
  const bounds = new Box3();
  const undo: (() => void)[] = [() => material.dispose()];
  let triangles: number;

  if (asset.type === 'model') {
    const g = model(asset.model);
    const batch = makeBatch(material, true);
    const lift = -g.boundingBox!.min.y; // things that hang or fly stand on the floor here
    batch.fill([{ model: asset.model, x: 0, y: lift, z: 0, tint: isPlant(asset.model) ? LEAF : hexToRgb(tint) }]);
    batch.detail(0, 0, 0, 1e6);
    root.add(batch.mesh);
    bounds.copy(g.boundingBox!).translate(new Vector3(0, lift, 0));
    triangles = g.attributes.position.count / 3;
    undo.push(() => batch.dispose());
  } else if (asset.type === 'building') {
    const city = oneBuilding(asset);
    const answers = makeAnswers({ uniforms, material, small: false, near: 48 }, 12, 1);
    const boxes = boxesOf(city).filter((b) => b.part !== 'podium').map((b) => ({ ...b, color: tint }));
    const info = () => ({ label: '', share: 0.4, count: 40 });
    answers.fill(boxes, info);
    const w = Math.max(...boxes.map((b) => b.scale[0]));
    const at = boxes[0].position;
    // Only what belongs to the building, not its square.
    const props = dressCity(city, {}, info, () => '', { numbers: false }).props.filter((p) => p.model !== 'sign.board' && Math.abs(p.x - at[0]) <= w / 2 + 0.6 && Math.abs(p.z - at[2]) <= w / 2 + 1 && !['bench', 'fence', 'hedge', 'flowerbed'].includes(p.model) && !p.model.startsWith('tree'));
    answers.dress(props, []);
    root.add(answers.root, answers.square, answers.round);
    root.position.set(-at[0], 0, -at[2]);
    const top = Math.max(...boxes.map((b) => b.position[1] + b.scale[1] / 2));
    bounds.set(new Vector3(-w / 2 - 0.8, 0, -w / 2), new Vector3(w / 2 + 0.8, top + 1, w / 2 + 0.9));
    triangles = props.reduce((n, p) => n + model(p.model).attributes.position.count / 3, boxes.length * 12);
    undo.push(() => answers.dispose());
  } else if (asset.type === 'person') {
    const people = makePeople(uniforms, 1);
    people.dress(0, { ...randomLook(mulberry32(asset.seed)), has: asset.has, size: 1 });
    people.pose(0, 0, 0, 0, 0, 1, asset.pose, 0.9);
    people.commit(1);
    root.add(people.mesh);
    bounds.set(new Vector3(-0.2, 0, -0.2), new Vector3(0.2, 0.74, 0.2));
    triangles = people.mesh.geometry.attributes.position.count / 3;
    undo.push(() => { people.mesh.geometry.dispose(); (people.mesh.material as Material).dispose(); people.mesh.dispose(); });
  } else {
    const paint = P[asset.paint];
    const c = 'tint' in paint && paint.tint ? hexToRgb(tint) : paint.c;
    const g = merge([ball(0.5, -0.45, 0.5, 0, { ...paint, c, tint: false }, 1, 64), box(0.8, 0.8, 0.8, 0.6, 0.4, 0, { ...paint, c, tint: false }, 0, 0.5)]);
    const mesh = new Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    bounds.set(new Vector3(-0.95, 0, -0.55), new Vector3(1.15, 1, 0.55));
    triangles = g.attributes.position.count / 3;
    undo.push(() => g.dispose());
  }
  if (wire) root.traverse((o: Object3D) => { const { material: m } = o as { material?: Material }; if (m && 'wireframe' in m) m.wireframe = true; });
  return { root, bounds, triangles, dispose: () => undo.forEach((f) => f()) };
}

/** Where a camera must stand to see all of the asset. */
export function frameOf(b: Box3, fov: number, aspect: number): { target: Vector3; eye: Vector3; radius: number } {
  const target = b.getCenter(new Vector3());
  const radius = Math.max(0.1, b.getSize(new Vector3()).length() / 2);
  const half = Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(1, aspect));
  return { target, eye: new Vector3(0.62, 0.36, 0.78).normalize().multiplyScalar((radius / Math.sin(half)) * 1.04).add(target), radius };
}
