import { parseTable } from '@form-city/core';
import { expect, test } from 'vitest';
import { VIEW_DIR, frameOf, lookOf, type Frame } from '../city/camera/frame';
import { analyze } from '../wizard/wizard';
import { fromFile, resultsOf, savedOf, toShare } from './saved';
import { parseView, selectionOf } from './view';

const rows = Array.from({ length: 12 }, (_, i) => `Person ${i},${i < 7 ? 'tea' : 'latte'}`);
const project = analyze(parseTable(['Full name,Drink', ...rows].join('\n')), { name: 'Club', source: 'csv', overrides: { 0: 'single' } });
const [person, drink] = project.dataset.questions.map((q) => q.id) as [string, string];
const districtId = project.city.districts[0]!.id;
const look = { dir: [0.6, 0.8, 0], zoom: 0.5, shift: [0.1, 0, -0.2] };
const opened = (text: string) => {
  const r = fromFile(text);
  if (!r.ok) throw new Error(r.error);
  return r.saved;
};

test('a file keeps the open question, the side, and the light', () => {
  const view = { districtId, questionId: drink, night: true, look: look as never };
  const saved = opened(toShare(savedOf(project), view));
  expect(saved.view).toEqual(view);
  expect(selectionOf(saved.view, project.city)).toEqual({ districtId, questionId: drink });
});

test('results only: an open question that is left out is not named in the file', () => {
  const made = resultsOf(project);
  if (!made.ok) throw new Error(made.error);
  const text = toShare(made.saved, { districtId, questionId: person });
  expect(opened(text).view).toEqual({ districtId });
  expect(opened(toShare(made.saved, { districtId, questionId: drink })).view).toEqual({ districtId, questionId: drink });
});

test('a strange view is dropped, and the data still opens', () => {
  const file = JSON.parse(toShare(savedOf(project), {}));
  for (const view of [null, 'x', 7, [], { look: { ...look, zoom: 1e99 } }, { look: { ...look, dir: [0, -1, 0] } }, { look: { ...look, dir: [0, 0, 0] } }, { look: { ...look, shift: [1e9, 0, 0] } }, { look: { ...look, dir: ['a', 1, 0] } }, { questionId: 'x'.repeat(201) }, { questionId: { a: 1 }, top: 'yes', night: 1 }])
    expect(opened(JSON.stringify({ ...file, view })).view ?? {}).toEqual({});
  expect(selectionOf(parseView({ districtId: '__proto__', questionId: 'gone' }), project.city)).toEqual({});
});

test('a moved camera comes back on a screen of another shape; one that did not move is left out', () => {
  const goal: Frame = { target: [10, 2, 10], distance: 100, dir: VIEW_DIR };
  expect(lookOf(goal, goal)).toBeUndefined();
  const now: Frame = { target: [20, 2, 0], distance: 40, dir: [0.6, 0.8, 0] };
  const l = lookOf(now, goal)!;
  const back = frameOf(l, goal);
  expect(back.distance).toBeCloseTo(40);
  back.target.forEach((n, i) => expect(n).toBeCloseTo(now.target[i]!));
  expect(frameOf(l, { ...goal, distance: 200 }).distance).toBeCloseTo(80);
});
