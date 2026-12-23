import { describe, expect, test } from 'vitest';
import { aggregate } from './aggregate';
import { buildDataset } from './dataset';
import { THEME_LIMITS, applyEdits, applyThemes, mergeThemes, parseThemes, renameTheme, splitTheme, type SavedThemes } from './themes';
import { buildTimeline, createReplay } from './timeline';
import type { RawTable } from './types';

const table: RawTable = {
  header: ['Timestamp', 'What should we improve?'],
  rows: [
    ['2026-01-01 08:00', 'faster wifi please'],
    ['2026-01-02 08:00', 'the queue is slow and the wifi drops'],
    ['2026-01-03 08:00', ''],
    ['2026-01-04 08:00', 'more tables'],
    ['2026-01-05 08:00', 'wifi and chairs']
  ]
};
const dataset = buildDataset(table, { name: 'x', kind: 'csv', overrides: { 1: 'text' } });
const col = 1;
const q = dataset.questions.find((x) => x.columnIndex === col)!;
const base = (): SavedThemes => ({
  model: 'm', promptVersion: 1, date: '2026-12-23',
  themes: [{ id: 'a', label: 'Internet', description: 'd' }, { id: 'b', label: 'Waiting', description: 'd' }, { id: 'c', label: 'Seats', description: 'd' }],
  rows: [['a'], ['a', 'b'], [], ['c'], ['a', 'c']], edits: { names: {} }
});
const themesOf = (s: SavedThemes) => applyThemes(aggregate(dataset, table), dataset, { [col]: s }).questions.find((x) => x.questionId === q.id)!.themes!;
const summary = (s: SavedThemes) => themesOf(s).map((t) => [t.label, t.count, t.share]);

test('themes take the place of the common words, with exact counts and shares of the answers', () => {
  expect(summary(base())).toEqual([['Internet', 3, 0.75], ['Seats', 2, 0.5], ['Waiting', 1, 0.25]]);
  expect(themesOf(base()).every((t) => t.source === 'ai')).toBe(true);
});

test('a question with no saved set keeps its words, and a theme with no answer is left out', () => {
  const full = aggregate(dataset, table);
  expect(applyThemes(full, dataset, {})).toEqual(full);
  const s = base();
  s.themes.push({ id: 'z', label: 'Nobody', description: '' });
  expect(summary(s).map(([l]) => l)).not.toContain('Nobody');
});

test('a theme counts once for an answer, and an unknown id counts for nothing', () => {
  const s = base();
  s.rows[0] = ['a', 'a', 'gone'];
  expect(summary(s)[0]).toEqual(['Internet', 3, 0.75]);
});

test('a replay counts the themes of the responses so far, and ends at the full numbers', () => {
  const saved = { [col]: base() };
  const full = applyThemes(aggregate(dataset, table), dataset, saved);
  const replay = createReplay(dataset, table, buildTimeline(dataset, table)!, full, saved);
  const counts = (step: number) => Object.fromEntries(replay.at(step).questions.find((x) => x.questionId === q.id)!.themes!.map((t) => [t.label, t.count]));
  expect(counts(2)).toEqual({ Internet: 2, Seats: 0, Waiting: 1 });
  expect(counts(5)).toEqual({ Internet: 3, Seats: 2, Waiting: 1 });
});

describe('the owner changes a set', () => {
  test('rename keeps the counts and remembers the change', () => {
    const s = renameTheme(base(), 'a', '  Wi-Fi  speed ');
    expect(summary(s)[0]).toEqual(['Wi-Fi speed', 3, 0.75]);
    expect(s.edits.names).toEqual({ Internet: 'Wi-Fi speed' });
    expect(renameTheme(s, 'a', 'Network').edits.names).toEqual({ Internet: 'Network', 'Wi-Fi speed': 'Network' });
  });
  test('an empty name, the same name, or an unknown theme changes nothing', () => {
    const s = base();
    for (const [id, name] of [['a', '  '], ['a', 'Internet'], ['x', 'New']] as const) expect(renameTheme(s, id, name)).toBe(s);
  });
  test('a rename to a name that exists, in any case, merges the two', () => {
    const s = renameTheme(base(), 'b', 'internet');
    expect(s.themes.map((t) => t.id)).toEqual(['a', 'c']);
    expect(summary(s)[0]).toEqual(['Internet', 3, 0.75]);
  });
  test('merge counts an answer with both themes one time', () => {
    const s = mergeThemes(base(), 'c', 'a');
    expect(summary(s)).toEqual([['Internet', 4, 1], ['Waiting', 1, 0.25]]);
    expect(s.rows[4]).toEqual(['a']);
    expect(mergeThemes(s, 'a', 'a')).toBe(s);
    expect(mergeThemes(s, 'gone', 'a')).toBe(s);
    expect(mergeThemes(s, 'a', 'gone')).toBe(s);
  });
  test('split moves the answers with a word to a theme of their own', () => {
    const s = splitTheme(base(), table, col, 'a', 'DROPS', 'Lost connection');
    expect(summary(s)).toEqual([['Internet', 2, 0.5], ['Seats', 2, 0.5], ['Waiting', 1, 0.25], ['Lost connection', 1, 0.25]]);
    expect(s.rows[1]).toEqual(['t4', 'b']);
  });
  test('split changes nothing when no answer or every answer has the word, or when the name exists', () => {
    const s = base();
    for (const [word, name] of [['pizza', 'P'], ['wifi', 'W'], ['', 'E'], ['drops', 'Seats']] as const) expect(splitTheme(s, table, col, 'a', word, name)).toBe(s);
    expect(splitTheme(s, table, col, 'gone', 'drops', 'X')).toBe(s);
  });
  test('split takes a free id, and stops at the limit', () => {
    const s = base();
    s.themes[0]!.id = 't4';
    s.rows = s.rows.map((r) => r.map((x) => (x === 'a' ? 't4' : x)));
    expect(splitTheme(s, table, col, 't4', 'drops', 'X').themes.at(-1)!.id).toBe('t5');
    const many = { ...base(), themes: Array.from({ length: THEME_LIMITS.themes }, (_, i) => ({ id: i ? `x${i}` : 'a', label: `L${i}`, description: '' })) };
    expect(splitTheme(many, table, col, 'a', 'drops', 'X')).toBe(many);
  });
  test('the changes of the owner win over a new run', () => {
    const edits = mergeThemes(renameTheme(base(), 'a', 'Wi-Fi'), 'b', 'c').edits;
    const again = applyEdits(base(), edits);
    expect(summary(again).map(([l]) => l)).toEqual(['Wi-Fi', 'Seats']);
    expect(again.edits.names).toMatchObject({ Internet: 'Wi-Fi', Waiting: 'Seats' });
    expect(applyEdits(base(), { names: {} })).toEqual(base());
  });
});

describe('a set from a file is not trusted', () => {
  const good = () => JSON.parse(JSON.stringify(base())) as Record<string, unknown>;
  test('a good set comes back the same', () => {
    expect(parseThemes(good(), 5)).toEqual(base());
    const old = good();
    delete old.edits;
    expect(parseThemes(old, 5)).toEqual(base());
  });
  test.each([
    ['no object', () => null], ['a string', () => 'x'],
    ['another number of rows', () => ({ ...good(), rows: [] })],
    ['a row with an unknown theme', () => ({ ...good(), rows: [['q'], [], [], [], []] })],
    ['a row that is not a list', () => ({ ...good(), rows: ['a', [], [], [], []] })],
    ['a row that repeats without end', () => ({ ...good(), rows: [['a', 'a', 'a', 'a'], [], [], [], []] })],
    ['no themes', () => ({ ...good(), themes: [] })],
    ['too many themes', () => ({ ...good(), themes: Array.from({ length: 25 }, (_, i) => ({ id: `${i}`, label: 'x', description: '' })) })],
    ['two themes with one id', () => ({ ...good(), themes: [{ id: 'a', label: 'x', description: '' }, { id: 'a', label: 'y', description: '' }] })],
    ['an empty label', () => ({ ...good(), themes: [{ id: 'a', label: '', description: '' }] })],
    ['an empty id', () => ({ ...good(), themes: [{ id: '', label: 'x', description: '' }] })],
    ['a label that is too long', () => ({ ...good(), themes: [{ id: 'a', label: 'x'.repeat(999), description: '' }] })],
    ['a description that is too long', () => ({ ...good(), themes: [{ id: 'a', label: 'x', description: 'x'.repeat(999) }] })],
    ['a theme that is null', () => ({ ...good(), themes: [null] })],
    ['a version that is not a whole number', () => ({ ...good(), promptVersion: 1.5 })],
    ['no model', () => ({ ...good(), model: 5 })],
    ['a date that is too long', () => ({ ...good(), date: 'x'.repeat(41) })],
    ['edits that are not text', () => ({ ...good(), edits: { names: { a: 1 } } })],
    ['edits that are null', () => ({ ...good(), edits: { names: null }, rows: 1 })]
  ])('%s', (_, make) => expect(parseThemes(make(), 5)).toBeNull());
});
