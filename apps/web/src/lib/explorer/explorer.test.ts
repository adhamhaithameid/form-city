import { aggregate, buildDataset, parseTable } from '@form-city/core';
import { generateCity } from '@form-city/city';
import { describe, expect, test } from 'vitest';
import { crumbs, detailOf, fromHash, leadOf, optionInfo, parentOf, selectBuilding, step, toHash } from './explorer';

// 6 questions, sections of 4: district 1 has q1..q4, district 2 has q5..q6.
const csv = ['Timestamp,' + [1, 2, 3, 4, 5, 6].map((i) => `Q${i}`).join(','), ...Array.from({ length: 10 }, (_, r) => `2026/11/02 9:0${r}:00 AM GMT+2,` + [1, 2, 3, 4, 5, 6].map((k) => (r < 6 ? 'a' : k % 2 ? 'b' : 'c')).join(','))].join('\n');
const table = parseTable(csv);
const dataset = buildDataset(table, { name: 'Demo' });
const aggregates = aggregate(dataset, table);
const city = generateCity(aggregates, dataset, { seed: 1 });
const q = (n: number) => dataset.questions[n - 1]!.id;

describe('selection and URL hash', () => {
  test('hash round trip at every level', () => {
    for (const sel of [{}, { districtId: 's1' }, { districtId: 's2', questionId: q(5) }]) {
      expect(fromHash(toHash(sel, city), city)).toEqual(sel);
    }
    expect(toHash({ districtId: 's2', questionId: q(5) }, city)).toBe('#district-2/question-5');
    expect(toHash({}, city)).toBe('');
  });

  test('a bad, empty, or stale hash gives the whole city; a question outside its district falls back to the district', () => {
    for (const h of ['', '#', '#foo', '#district-9', '#district-0', '#district-1/question-99']) expect(fromHash(h, city)).toEqual(h === '#district-1/question-99' ? { districtId: 's1' } : {});
    expect(fromHash('#district-1/question-5', city)).toEqual({ districtId: 's1' });
  });

  test('Esc goes up one level at a time', () => {
    const b = selectBuilding(q(2), city);
    expect(b).toEqual({ districtId: 's1', questionId: q(2) });
    expect(parentOf(b)).toEqual({ districtId: 's1' });
    expect(parentOf(parentOf(b))).toEqual({});
    expect(parentOf({})).toEqual({});
  });

  test('step moves through buildings in form order, across districts, and stops at the ends', () => {
    expect(step(selectBuilding(q(4), city), city, 1)).toEqual(selectBuilding(q(5), city));
    expect(step(selectBuilding(q(1), city), city, -1)).toEqual(selectBuilding(q(1), city));
    expect(step(selectBuilding(q(6), city), city, 1)).toEqual(selectBuilding(q(6), city));
  });

  test('step with no building selected enters the first or last building of the level', () => {
    expect(step({}, city, 1)).toEqual(selectBuilding(q(1), city));
    expect(step({}, city, -1)).toEqual(selectBuilding(q(6), city));
    const second = city.buildings.filter((b) => b.districtId === 's2').map((b) => b.questionId);
    expect(step({ districtId: 's2' }, city, 1)).toEqual(selectBuilding(second[0]!, city));
    expect(step({ districtId: 's2' }, city, -1)).toEqual(selectBuilding(second.at(-1)!, city));
    expect(step({}, { ...city, buildings: [] }, 1)).toEqual({});
  });

  test('selectBuilding with an unknown id gives the whole city', () => {
    expect(selectBuilding('nope', city)).toEqual({});
  });
});

describe('breadcrumbs and detail', () => {
  test('breadcrumbs grow with depth and each one goes to its level', () => {
    expect(crumbs({}, city, dataset).map((c) => c.label)).toEqual(['Demo']);
    const deep = crumbs(selectBuilding(q(5), city), city, dataset);
    expect(deep.map((c) => c.label)).toEqual(['Demo', 'Section 2', 'Q5']);
    expect(deep[1]!.sel).toEqual({ districtId: 's2' });
  });

  test('city detail', () => {
    expect(detailOf({}, city, dataset, aggregates)).toMatchObject({ level: 'city', districts: 2, questions: 6, responses: 10 });
  });

  test('district detail lists its questions', () => {
    const d = detailOf({ districtId: 's2' }, city, dataset, aggregates);
    expect(d).toMatchObject({ level: 'district', title: 'Section 2' });
    expect(d.level === 'district' && d.questions.map((x) => x.title)).toEqual(['Q5', 'Q6']);
  });

  test('question detail has exact counts and shares from the aggregates', () => {
    const d = detailOf(selectBuilding(q(1), city), city, dataset, aggregates);
    expect(d).toMatchObject({ level: 'question', title: 'Q1', answered: 10 });
    expect(d.level === 'question' && d.options.map((o) => [o.label, o.count, o.share])).toEqual([['a', 6], ['b', 4]].map(([l, c]) => [l, c, (c as number) / 10]));
  });

  test('text question detail has top words; other kinds have none; a published aggregate gives none', () => {
    const t = parseTable(['Id,Note', ...['slow coffee here', 'slow service here', 'good coffee', 'nice view'].map((n, i) => `${i},${n}`)].join('\n'));
    const ds = buildDataset(t, { name: 'T', overrides: { 1: 'text' } });
    const ag = aggregate(ds, t);
    const c = generateCity(ag, ds, { seed: 1 });
    const id = ds.questions.find((x) => x.title === 'Note')!.id;
    const d = detailOf(selectBuilding(id, c), c, ds, ag);
    expect(d.level === 'question' && d.themes?.map((x) => [x.label, x.count, x.share])).toEqual([['coffee', 2, 0.5], ['slow', 2, 0.5]]);
    // A snapshot-style aggregate has no themes, so the sheet cannot show any.
    const stripped = { ...ag, questions: ag.questions.map((x) => ({ questionId: x.questionId, answered: x.answered, options: x.options })) };
    expect(detailOf(selectBuilding(id, c), c, ds, stripped)).not.toHaveProperty('themes');
    expect(detailOf(selectBuilding(q(1), city), city, dataset, aggregates)).not.toHaveProperty('themes');
    // Owner path: with no repeating word the themes are an empty list, not undefined, so the UI says "none repeat", never "not shared".
    const t2 = parseTable(['Id,Note', ...['alpha', 'bravo', 'delta'].map((n, i) => `${i},${n}`)].join('\n'));
    const ds2 = buildDataset(t2, { name: 'T', overrides: { 1: 'text' } });
    const ag2 = aggregate(ds2, t2);
    const c2 = generateCity(ag2, ds2, { seed: 1 });
    expect(detailOf(selectBuilding(ds2.questions.find((x) => x.title === 'Note')!.id, c2), c2, ds2, ag2)).toMatchObject({ themes: [] });
  });

  test('an unknown question id falls back to the district level', () => {
    expect(detailOf({ districtId: 's1', questionId: 'nope' }, city, dataset, aggregates).level).toBe('district');
  });
});

test('optionInfo gives the label, exact count, and share; unknown ids give nothing', () => {
  const a = aggregates.questions[0]!.options[0]!;
  expect(optionInfo(q(1), a.id, dataset, aggregates)).toEqual({ question: 'Q1', label: 'a', count: 6, share: 0.6 });
  expect(optionInfo(q(1), 'nope', dataset, aggregates)).toBeUndefined();
});

describe('leadOf', () => {
  const d = (rows: [string, number][], kind: 'single' | 'text' = 'single') => ({ level: 'question' as const, title: 'Q', kind, answered: 10, responses: 12, options: kind === 'single' ? rows.map(([label, count], i) => ({ id: `${i}`, label, count, share: count / 10 })) : [], ...(kind === 'text' ? { themes: rows.map(([label, count], i) => ({ id: `${i}`, label, count, share: count / 10 })) } : {}) });
  test('names the top answer with its count, and both answers of a tie', () => {
    expect(leadOf(d([['Tea', 3], ['Latte', 6]]))).toBe('Latte leads, with 6 of 10.');
    expect(leadOf(d([['Tea', 5], ['Latte', 5]]))).toBe('Tea and Latte lead, with 5 of 10 each.');
    expect(leadOf(d([['coffee', 4]], 'text'))).toBe('“coffee” comes up most, in 4 of 10 answers.');
    expect(leadOf(d([['coffee', 4], ['tea', 4]], 'text'))).toBe('“coffee” and “tea” come up most, in 4 of 10 answers each.');
  });
  test('says nothing when nobody answered', () => expect([leadOf(d([])), leadOf(d([['Tea', 0]]))]).toEqual([null, null]));
});
