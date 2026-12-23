/**
 * The crowd. People are data: one person stands for `k` responses, and walks from the street to the answer that those
 * responses chose. Pure and deterministic. It uses only the counts, so a person never stands for a named respondent.
 */
import { mulberry32, type CitySpec } from '@form-city/city';
import type { Look } from '../world/people';
import { randomLook, POSE } from '../world/people';
import { huesOf, INNER, LOT, PODIUM_H, slotsOf } from './boxes';

export interface Walker {
  questionId: string;
  optionId: string;
  look: Look;
  /** Points of the path as x, z pairs, from the sidewalk to the door. */
  path: number[];
  length: number;
  /** Where on the way there and back: 0 at the street, 1 at the door, 2 at the street again. */
  at: number;
  speed: number;
  /** Some people stay near the door. They stand, sit, or talk. */
  pose: number;
  yaw: number;
  phase: number;
}
export interface Crowd {
  /** Responses for each person. */
  k: number;
  people: Walker[];
}

const NICE = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
/** The smallest round number of responses per person that keeps the crowd inside the budget. */
export const perPerson = (answers: number, budget: number) => NICE.find((k) => answers / k <= budget) ?? Math.ceil(answers / budget);

/** `all` is the number of answers in the full city. A replay passes it, so one person stands for the same number at every step. */
export function planCrowd(city: CitySpec, countOf: (questionId: string, optionId: string) => number, budget: number, all?: number): Crowd {
  const counts = city.buildings.map((b) => b.units.map((u) => (u.floors > 0 ? countOf(b.questionId, u.optionId) : 0)));
  const k = perPerson(all ?? counts.flat().reduce((a, c) => a + c, 0), budget);
  const hues = huesOf(city);
  const people: Walker[] = [];
  city.buildings.forEach((b, bi) => {
    const rand = mulberry32(b.seed ^ 0x51ed);
    slotsOf(b, hues.get(b.districtId) ?? 0).forEach((s, si) => {
      const n = Math.round(counts[bi][si] / k);
      const doorZ = s.z + s.width / 2 + 0.3;
      const [cx, cz] = [b.x * LOT, b.z * LOT];
      for (let p = 0; p < n && people.length < budget; p++) {
        // In from the sidewalk, along the free path beside the column of answers, then across to the door.
        const aisle = s.x + (rand() < 0.5 ? -1 : 1) * (s.pitch / 2) + (rand() - 0.5) * 0.4;
        const street = cz + INNER / 2 + 1.7 + rand() * 0.5;
        const from = cx + (rand() * 2 - 1) * (INNER / 2 + 1);
        const line = Math.min(cz + INNER / 2 - 0.2, doorZ + 0.35 + rand() * 0.45);
        const path = [from, street, aisle, street, aisle, line, s.x + (rand() - 0.5) * 0.5, line, s.x, doorZ];
        let length = 0;
        for (let i = 2; i < path.length; i += 2) length += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
        const stays = rand() < 0.4;
        const at = stays ? 1 : rand() * 2;
        const pose = stays ? (rand() < 0.5 ? POSE.stand : POSE.talk) : POSE.walk;
        if (stays) {
          // A place of their own near the door.
          path[8] = s.x + (rand() * 2 - 1) * s.width * 0.5;
          path[9] = doorZ + rand() * Math.max(0.3, line - doorZ);
        }
        people.push({ questionId: b.questionId, optionId: s.optionId, look: randomLook(rand), path, length, at, speed: 0.55 + rand() * 0.25, pose, yaw: rand() * 6.3, phase: rand() * 6.3 });
      }
    });
  });
  return { k, people };
}

/** Where a person is at `t` seconds of moving time. */
export function placeOf(w: Walker, t: number, out = { x: 0, z: 0, yaw: 0, y: PODIUM_H, walked: 0, inside: false }) {
  const lap = (w.at + (w.pose === POSE.walk ? (t * w.speed) / w.length : 0)) % 2;
  const back = lap > 1;
  let left = (back ? 2 - lap : lap) * w.length;
  out.walked = lap * w.length;
  // For a moment at the door, they are inside.
  out.inside = w.pose === POSE.walk && Math.abs(lap - 1) * w.length < 0.35;
  const p = w.path;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [dx, dz] = [p[i + 2] - p[i], p[i + 3] - p[i + 1]];
    const len = Math.hypot(dx, dz);
    if (left <= len || i + 5 > p.length) {
      const f = len > 0 ? Math.min(1, left / len) : 1;
      out.x = p[i] + dx * f;
      out.z = p[i + 1] + dz * f;
      out.yaw = w.pose === POSE.walk ? Math.atan2(back ? -dx : dx, back ? -dz : dz) : w.yaw;
      out.y = i === 0 ? 0 : PODIUM_H;
      return out;
    }
    left -= len;
  }
  return out;
}
