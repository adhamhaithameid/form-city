/** What you see of yourself: your car with its wheels and its door, and the gull that you fly. Each is a list of parts. */
import { Matrix4, Vector3 } from 'three';
import type { Placed } from '../world/batch';
import { GULL } from '../world/models/animals';
import { DOOR, WHEELS } from '../world/models/vehicles';
import type { Body } from './camera/explore';

const PAINT: Placed['tint'] = [0.88, 0.42, 0.3];

/** Your car: a body that leans in a bend and dips when you brake, and four wheels that turn. The front ones steer. `door` opens it. */
export function carParts(b: Pick<Body, 'x' | 'z' | 'yaw' | 'roll' | 'push' | 'steer' | 'rolled'>, y: number, door = 0): Placed[] {
  const ry = b.yaw + Math.PI;
  const [c, n] = [Math.cos(ry), Math.sin(ry)];
  const out: Placed[] = [{ model: 'car.body', x: b.x, y, z: b.z, ry, rz: b.roll, rx: -b.push * 0.035, tint: PAINT }];
  for (const side of [1, -1]) for (const end of [1, -1]) {
    const [x, z] = [side * WHEELS.side, end * WHEELS.axle];
    // The wheels of the left side are turned round, so their rims look outside. Then they roll the other way.
    out.push({ model: 'car.wheel', x: b.x + x * c + z * n, y: y + WHEELS.r, z: b.z - x * n + z * c, ry: ry + (side < 0 ? Math.PI : 0) - (end > 0 ? b.steer * 0.5 : 0), rx: (side * b.rolled) / WHEELS.r });
  }
  if (door > 0.01) {
    const [x, z] = DOOR;
    out.push({ model: 'car.gap', x: b.x, y, z: b.z, ry }, { model: 'car.door', x: b.x + x * c + z * n, y, z: b.z - x * n + z * c, ry: ry - door * 1.15, tint: PAINT });
  }
  return out;
}

const root = new Matrix4();
const m = new Matrix4();
const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const turnX = (a: number) => new Matrix4().makeRotationX(a);
const turnY = (a: number) => new Matrix4().makeRotationY(a);
const turnZ = (a: number) => new Matrix4().makeRotationZ(a);
const size = new Vector3();
/** How large the gull is, and how high its middle is over its feet. */
const BIG = 1.35;
export const STAND = GULL.high * BIG;

/**
 * The gull. A beat starts in the shoulder, and the hand of the wing follows a moment later. On the ground it folds its wings
 * and walks on its two legs. `time` moves the small things: it breathes and looks round.
 */
export function gullParts(b: Body, time: number): Placed[] {
  const s = b.stand;
  const walks = Math.min(1, Math.abs(b.v) / 0.5) * s;
  const [beat, late] = [Math.sin(b.flap), Math.sin(b.flap - 0.95)];
  const bob = -beat * 0.022 * b.beat * (1 - s) + Math.abs(Math.sin(b.walked * 9)) * 0.012 * walks + Math.sin(time * 2.2) * 0.0016 * s;
  root.copy(at(b.x, b.y + bob * BIG, b.z)).multiply(turnY(b.yaw + Math.PI)).multiply(turnX(-b.pitch * 0.8 * (1 - s) - s * 0.2)).multiply(turnZ(b.roll * (1 - s))).scale(size.setScalar(BIG));
  const part = (model: Placed['model'], ...steps: Matrix4[]): Placed => ({ model, x: 0, z: 0, at: steps.reduce((a, k) => a.multiply(k), m.copy(root)).clone() });
  const list = [part('gull.body', turnY(s * 0.12 * Math.sin(time * 0.7))), part('gull.tail', turnX(-0.1 * s + 0.12 * beat * b.beat * (1 - s)))];
  if (s > 0.8) list.push(part('gull.folded'));
  else {
    const [x, y, z] = GULL.shoulder;
    const glide = 0.13 + 0.03 * Math.sin(time * 1.3);
    const arm = glide * (1 - b.beat) + b.beat * (0.12 + 0.62 * beat);
    const hand = -0.16 * (1 - b.beat) + b.beat * (-0.12 + 0.5 * late);
    // A wing that goes up is a little closed, and one that goes down is wide.
    const closed = b.beat * 0.28 * Math.max(0, Math.cos(b.flap)) + s * 1.25;
    for (const [side, k] of [['R', 1], ['L', -1]] as const) {
      const shoulder = [at(k * x, y, z), turnZ(k * (arm + s * 0.3)), turnY(k * (closed * 0.7 - 0.05))];
      list.push(part(`gull.arm${side}`, ...shoulder), part(`gull.hand${side}`, ...shoulder, at(k * GULL.arm, 0, 0), turnZ(k * hand), turnY(k * closed)));
    }
  }
  const [lx, ly, lz] = GULL.leg;
  // In the air the legs are hidden under the feathers.
  if (s > 0.1) for (const k of [1, -1]) {
    const step = walks * Math.sin(b.walked * 9 + (k > 0 ? 0 : Math.PI)) * 0.6;
    list.push(part('gull.leg', at(k * lx, ly, lz), turnX((1 - s) * 1.45 + s * 0.2 + step)));
  }
  return list;
}
