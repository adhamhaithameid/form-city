import { buildTimeline, parseTable } from '@form-city/core';
import { describe, expect, test } from 'vitest';
import large from '../../../../../fixtures/large-10000-rows.csv?raw';
import { sampleProject } from '../sample';
import { analyze } from '../wizard/wizard';
import { PLAY_SECONDS, advance, createCityReplay, stepLabel, totalFloors } from './replay';

const project = sampleProject();
const timeline = buildTimeline(project.dataset, project.table)!;
const positions = (c: typeof project.city) => c.buildings.map((b) => [b.questionId, b.x, b.z, b.archetype]);
const floors = (c: typeof project.city) => c.buildings.flatMap((b) => b.units.map((u) => u.floors));

describe('createCityReplay', () => {
  const replay = createCityReplay(project, timeline);

  test('no building moves at any step of the sample', () => {
    const n = timeline.times.length;
    for (const step of [0, 1, 2, 17, Math.floor(n / 2), n - 1, n]) expect(positions(replay.at(step).city)).toEqual(positions(project.city));
  });

  test('step 0 is flat and the last step is the full city', () => {
    expect(totalFloors(replay.at(0).city)).toBe(0);
    expect(replay.at(timeline.times.length).city).toEqual(project.city);
  });

  test.each(['share', 'count'] as const)('%s mode: no building loses a floor from one step to the next', (mode) => {
    const p = analyze(project.table, { name: 'x', source: 'csv', scaleMode: mode });
    const t = buildTimeline(p.dataset, p.table)!;
    const r = createCityReplay(p, t);
    let prev = floors(r.at(0).city);
    for (let step = 1; step <= t.times.length; step++) {
      const now = floors(r.at(step).city);
      now.forEach((f, i) => expect(f).toBeGreaterThanOrEqual(prev[i]!));
      prev = now;
    }
    expect(prev).toEqual(floors(p.city));
    if (mode === 'count') expect(r.at(10).city.legend).toEqual(p.city.legend);
  });

  test('the aggregates stay honest: shares are of the responses so far, and words are counted so far', () => {
    const part = replay.at(30).aggregates;
    expect(part.responseCount).toBe(30);
    const q = part.questions[0]!;
    expect(q.options.reduce((n, o) => n + o.count, 0)).toBe(q.answered);
    expect(q.options.reduce((n, o) => n + o.share, 0)).toBeCloseTo(1, 2);
    const text = project.aggregates.questions.find((a) => a.themes);
    const words = part.questions.find((a) => a.questionId === text?.questionId)!.themes!;
    expect(words.map((w) => w.label)).toEqual(text!.themes!.map((w) => w.label));
    words.forEach((w, i) => expect(w.count).toBeLessThanOrEqual(text!.themes![i]!.count));
    expect(replay.at(timeline.times.length).aggregates.questions.find((a) => a.questionId === text?.questionId)?.themes).toEqual(text?.themes);
  });

  test('the sample reads every timestamp', () => {
    expect(timeline.unparsed).toBe(0);
    expect(timeline.times.length).toBe(project.dataset.responseCount);
  });
});

describe('speed on 10,000 rows', () => {
  const big = analyze(parseTable(large), { name: 'large', source: 'csv' });
  const bigTime = buildTimeline(big.dataset, big.table)!;
  const n = bigTime.times.length;

  test('playing: a step forward costs under 4 ms on average', () => {
    const r = createCityReplay(big, bigTime);
    r.at(0);
    const steps = 400;
    const start = performance.now();
    for (let i = 1; i <= steps; i++) r.at(i * 25);
    const avg = (performance.now() - start) / steps;
    console.log(`REPLAY play step: ${avg.toFixed(2)} ms avg (${n} rows)`);
    expect(avg).toBeLessThan(4);
  });

  test('dragging the slider: a jump costs under 4 ms on average', () => {
    const r = createCityReplay(big, bigTime);
    let x = 12345;
    const jumps = 100;
    const start = performance.now();
    for (let i = 0; i < jumps; i++) {
      x = (x * 1103515245 + 12345) % 2147483648;
      r.at(x % (n + 1));
    }
    const avg = (performance.now() - start) / jumps;
    console.log(`REPLAY jump: ${avg.toFixed(2)} ms avg`);
    expect(avg).toBeLessThan(4);
  });
});

test('stepLabel shows the response time, read as UTC', () => {
  const p = analyze(parseTable('Timestamp,A\n2026/03/01 10:00:00 AM GMT+2,x'), { name: 'x', source: 'csv' });
  const t = buildTimeline(p.dataset, p.table)!;
  expect(stepLabel(t, 0)).toBe('Before the first response');
  expect(stepLabel(t, 1)).toBe('2026-03-01 08:00');
});

test('advance reaches the total in PLAY_SECONDS and never passes it', () => {
  let at = 0;
  for (let t = 0; t < PLAY_SECONDS; t += 0.1) at = advance(at, 120, 0.1);
  expect(at).toBeCloseTo(120);
  expect(advance(119.9, 120, 0.2)).toBe(120);
  expect(advance(0, 120, 0.1)).toBeCloseTo(1);
  // A slow computer shows the steps, and does not skip to the end.
  expect(advance(0, 120, 9)).toBeCloseTo(2.5);
});
