import { afterEach, expect, test, vi } from 'vitest';
import { InstancedMesh, Matrix4, ShaderLib, Vector3 } from 'three';
import { carParts, gullParts } from './craft';
import { startBody } from './camera/explore';
import { buildInside, planInside } from './interior';
import { propMaterial } from '../world/material';
import { makeUniforms } from '../world/units';
import { WHEELS } from '../world/models/vehicles';
import type { Placed } from '../world/batch';

afterEach(() => vi.unstubAllGlobals());
const names = (list: Placed[]) => list.map((p) => p.model);
const spot = (p: Placed) => new Vector3().setFromMatrixPosition(p.at!);

test('your car has a body and four wheels on the ground, and an open door is on the side of the driver', () => {
  const car = carParts({ x: 5, z: 7, yaw: 0, roll: 0, push: 0, steer: 1, rolled: 2 }, 0);
  expect(names(car)).toEqual(['car.body', ...Array<string>(4).fill('car.wheel')]);
  for (const w of car.slice(1)) {
    expect(w.y).toBeCloseTo(WHEELS.r);
    expect([Math.abs(w.x - 5), Math.abs(w.z - 7)]).toEqual([expect.closeTo(WHEELS.side), expect.closeTo(WHEELS.axle)]);
  }
  // It looks along -z. Only the two front wheels steer.
  const turned = (z: number) => car.slice(1).filter((w) => Math.sign(w.z - 7) === z).map((w) => Math.abs(Math.sin(w.ry!)) > 0.1);
  expect([turned(-1), turned(1)]).toEqual([[true, true], [false, false]]);
  const door = carParts({ x: 0, z: 0, yaw: 0, roll: 0, push: 0, steer: 0, rolled: 0 }, 0, 1).find((p) => p.model === 'car.door')!;
  expect(door.x).toBeLessThan(-0.3); // left of a driver who looks along -z
});

test('a gull in the air beats two equal wings and hides its legs, and on the ground it folds them and stands', () => {
  const b = { ...startBody(1, 10, 2, 0), beat: 1 };
  const hands = (flap: number) => { const p = gullParts({ ...b, flap }, 0); return ['R', 'L'].map((s) => spot(p.find((x) => x.model === `gull.hand${s}`)!)); };
  const [up, down] = [hands(Math.PI / 2), hands((3 * Math.PI) / 2)];
  expect(up[0]!.y).toBeGreaterThan(10.1);
  expect(down[0]!.y).toBeLessThan(10);
  expect(up[0]!.y).toBeCloseTo(up[1]!.y);
  expect(up[0]!.x - 1).toBeCloseTo(1 - up[1]!.x);
  expect(names(gullParts(b, 0))).not.toContain('gull.leg');
  const stands = names(gullParts({ ...b, beat: 0, stand: 1, v: 1 }, 0));
  expect(stands).toEqual(['gull.body', 'gull.tail', 'gull.folded', 'gull.leg', 'gull.leg']);
});

test('the shared material finds each place in the shader of three.js that it changes', () => {
  for (const extra of [{}, { pars: 'attribute vec4 mine;', vertex: '// mine v', normal: '// mine n', color: 'vFade = 0.0; // mine c' }]) {
    const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    propMaterial(makeUniforms(0), extra).onBeforeCompile(shader as never, null as never);
    for (const part of ['attribute vec3 surf', 'vSurf = surf', 'vObjN = objectNormal', 'float gust', 'vWorldP = (inverse', ...Object.values(extra)]) expect(shader.vertexShader).toContain(part);
    expect(shader.vertexShader.includes('tintC = aTint')).toBe(!('color' in extra)); // a person has no tint, but a colour for each part
    for (const part of ['grain(sKind', 'roughnessFactor = clamp(sRough', 'metalnessFactor = vSurf.y', 'pressed(normal', 'vGlow * (1.0', 'fogged(gl_FragColor.rgb']) expect(shader.fragmentShader).toContain(part);
  }
});

test('a floor has as many people as its share says, by day and by night, and it frees its memory', () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }); // no canvas here, so no text
  const answers = [{ optionId: 'a', label: 'A', count: 80, share: 0.8, color: '#336699' }, { optionId: 'b', label: 'B', count: 20, share: 0.2, color: '#996633' }];
  const people = (level: number, night: boolean) => {
    const room = buildInside(planInside({ title: 'Q', answered: 100, responses: 100 }, answers, level), 3, level, night);
    const crowd = room.root.children.find((o): o is InstancedMesh => o instanceof InstancedMesh)!;
    const at = (i: number) => { const m = new Matrix4(); crowd.getMatrixAt(i, m); return m.elements.slice(); };
    const before = at(0);
    room.live(4);
    expect(at(0)).not.toEqual(before); // they move a little
    const n = crowd.count;
    room.dispose();
    return n;
  };
  expect([people(1, false), people(2, true)]).toEqual([18, 4]); // 80% and 20% of 22
  expect(people(0, true)).toBeGreaterThan(0);
});
