import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { aggregate, applySmallGroupRule, buildDataset, buildSnapshot, detectPersonalColumns, parseSnapshot, parseTable } from '@form-city/core';
import { generateCity } from '@form-city/city';

const load = (name: string) => {
  const table = parseTable(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'));
  const dataset = buildDataset(table, { name });
  return { table, dataset, aggregates: aggregate(dataset, table) };
};
const publish = (name: string) => {
  const { table, dataset, aggregates } = load(name);
  const built = buildSnapshot({ dataset, aggregates, city: { seed: 42 }, theme: 'night' }, { personalColumns: detectPersonalColumns(table) });
  return { table, dataset, aggregates, ...built };
};

describe.each(['cafe-survey.csv', 'arabic-club-survey.csv'])('snapshot of %s', (name) => {
  test('contains no cell of a text question and parses back the same', () => {
    const { table, dataset, snapshot } = publish(name);
    const json = JSON.stringify(snapshot);
    for (const q of dataset.questions.filter((x) => x.kind === 'text' || x.kind === 'date')) {
      for (const row of table.rows) {
        const cell = (row[q.columnIndex] ?? '').trim();
        if (cell.length >= 6) expect(json).not.toContain(JSON.stringify(cell).slice(1, -1));
      }
    }
    expect(parseSnapshot(JSON.parse(json))).toEqual({ ok: true, snapshot });
  });

  // The words of a text question never leave the device, so a viewer gets an empty site for it.
  test('a viewer regenerates the owner city: same buildings and floors, without the words of text answers', () => {
    const { dataset, aggregates, snapshot } = publish(name);
    expect(snapshot.dataset.questions).toHaveLength(dataset.questions.length); // these fixtures hold no personal column
    // The owner sees the city built from the hidden aggregates. Only hidden option ids differ.
    const shape = (c: ReturnType<typeof generateCity>) =>
      c.buildings.map((b) => ({ ...b, units: b.kind === 'text' ? [] : b.units.map((u) => u.floors) }));
    const owner = generateCity(applySmallGroupRule(aggregates), dataset, { seed: 42 });
    const sent = parseSnapshot(JSON.parse(JSON.stringify(snapshot)));
    if (!sent.ok) throw new Error(sent.error);
    const viewer = generateCity(sent.snapshot.aggregates, sent.snapshot.dataset, sent.snapshot.city);
    expect(shape(viewer)).toEqual(shape(owner));
    expect(viewer.buildings.filter((b) => b.kind === 'text').every((b) => b.units.length === 0)).toBe(true);
    expect(viewer.districts).toEqual(owner.districts);
    expect(viewer.legend).toEqual(owner.legend);
  });

  test('a hidden option has zero floors, never a size', () => {
    const { snapshot } = publish(name);
    const viewer = generateCity(snapshot.aggregates, snapshot.dataset, snapshot.city);
    const hidden = new Set(snapshot.aggregates.questions.flatMap((q) => q.options.filter((o) => o.hidden).map((o) => `${q.questionId}/${o.id}`)));
    for (const b of viewer.buildings) for (const u of b.units) if (hidden.has(`${b.questionId}/${u.optionId}`)) expect(u.floors).toBe(0);
  });
});

test('cafe: text feedback is count only, report lists it', () => {
  const { report, snapshot } = publish('cafe-survey.csv');
  expect(report.countOnlyQuestions).toEqual(['What should we improve?']);
  const q = snapshot.dataset.questions.find((x) => x.kind === 'text')!;
  expect(snapshot.aggregates.questions.find((a) => a.questionId === q.id)).toMatchObject({ options: [] });
});
