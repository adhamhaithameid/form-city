/** Thin lines round an answer, at the height that it had in an older survey (ADR-0019). They are a second reading, and the floors stay the first. */
import { floorsOfShare, type CitySpec } from '@form-city/city';
import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import type { Selection } from '../explorer/explorer';
import { FLOOR_H, slotsOf } from './boxes';

export interface Frame {
  x: number;
  z: number;
  /** The side of the square. */
  width: number;
  height: number;
}
/** Room between the wall and the line. Balconies and ledges stand out about this much. */
const OFF = 0.35;

/**
 * One frame for each answer whose floors are not the same as before. An equal answer has none: its line would say nothing.
 * With a district or a question open, only its own answers have frames.
 */
export function framesOf(city: CitySpec, before: (questionId: string, optionId: string) => number | undefined, sel: Selection = {}): Frame[] {
  const open = city.buildings.filter((b) => (sel.questionId ? b.questionId === sel.questionId : !sel.districtId || b.districtId === sel.districtId));
  return open.flatMap((b) =>
    slotsOf(b, 0).flatMap((s) => {
      const share = before(b.questionId, s.optionId);
      const floors = share === undefined ? s.floors : floorsOfShare(share);
      return floors === s.floors ? [] : [{ x: s.x, z: s.z, width: s.width + OFF * 2, height: Math.max(0.1, floors * FLOOR_H) }];
    })
  );
}

/** From far away a thin line is less than one pixel. */
const THIN = 0.1;
const THICK = 0.2;
/** The twelve edges of a box from -0.5 to 0.5, without the four on the ground: [centre, axis]. */
const EDGES: [[number, number, number], 0 | 1 | 2][] = [
  ...([-0.5, 0.5] as const).flatMap((a): [[number, number, number], 0 | 1 | 2][] => [[[0, 1, a], 0], [[a, 1, 0], 2]]),
  ...([-0.5, 0.5] as const).flatMap((a) => ([-0.5, 0.5] as const).map((b): [[number, number, number], 0 | 1 | 2] => [[a, 0.5, b], 1]))
];

export function createFrames() {
  const geometry = new BoxGeometry(1, 1, 1);
  const material = new MeshBasicMaterial();
  let room = 256;
  const make = () => Object.assign(new InstancedMesh(geometry, material, room), { count: 0, frustumCulled: false, visible: false });
  const mesh = make();
  const m = new Matrix4();
  const still = new Quaternion();
  return {
    mesh,
    fill(list: Frame[], far: boolean) {
      const thick = far ? THICK : THIN;
      const n = list.length * EDGES.length;
      if (n > room) {
        room = Math.ceil(n * 1.3);
        const bigger = make();
        mesh.instanceMatrix = bigger.instanceMatrix;
      }
      let i = 0;
      for (const f of list)
        for (const [[x, y, z], axis] of EDGES) {
          const size = [thick, thick, thick];
          size[axis] = axis === 1 ? f.height : f.width + thick;
          mesh.setMatrixAt(i++, m.compose(new Vector3(f.x + x * f.width, y * f.height, f.z + z * f.width), still, new Vector3(...(size as [number, number, number]))));
        }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    },
    setNight: (night: boolean) => void material.color.set(night ? '#ffd23f' : '#d4006a'),
    dispose() {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    }
  };
}
