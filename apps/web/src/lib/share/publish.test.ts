import { parseTable } from '@form-city/core';
import { describe, expect, test } from 'vitest';
import { parseShareKey } from '../storage/share';
import { analyze } from '../wizard/wizard';
import { isShareId, keyFromHash, prepare, recoveryLink, shareLink, updateCheck } from './publish';

const csv = ['Email,Drink,Comment'];
for (let i = 0; i < 6; i++) csv.push(`p${i}@example.com,${i < 5 ? 'tea' : 'latte'},secret note ${i}`);
const project = analyze(parseTable(csv.join('\n')), { name: 'Club', source: 'csv', overrides: { 2: 'text' } });

describe('prepare', () => {
  test('personal columns are left out by default, with a reason', () => {
    const { detected, snapshot, report } = prepare(project, 'night');
    expect(detected.map((c) => c.header)).toEqual(['Email']);
    expect(report.removedColumns).toMatchObject([{ index: 0, title: 'Email' }]);
    expect(report.removedColumns[0]?.reason).toMatch(/email/i);
    expect(JSON.stringify(snapshot)).not.toContain('example.com');
    expect(snapshot.theme).toBe('night');
    expect(snapshot.city).toEqual({ seed: project.seed });
  });

  test('the owner can keep a detected column', () => {
    const { report } = prepare(project, 'system', new Set([0]));
    expect(report.removedColumns).toEqual([]);
  });

  test('a kept name column is published, a left-out one is not', () => {
    const named = analyze(parseTable('Name,Drink\nAda,tea\nAda,tea\nBo,tea\nBo,tea\nBo,tea\nAda,tea'), { name: 'N', source: 'csv' });
    const titles = (keep: number[]) => prepare(named, 'system', new Set(keep)).snapshot.dataset.questions.map((q) => q.title);
    expect(titles([])).toEqual(['Drink']);
    expect(titles([0])).toEqual(['Name', 'Drink']);
  });

  test('the report counts hidden options and count-only questions; text answers never leave', () => {
    const { report, snapshot } = prepare(project, 'system');
    expect(report.hiddenOptions).toBeGreaterThan(0); // "latte" was chosen by 1 person
    expect(report.countOnlyQuestions).toEqual(['Comment']);
    expect(JSON.stringify(snapshot)).not.toContain('secret note');
  });
});

describe('prepare city config', () => {
  test('scale mode and tiers travel with the seed when the project has them', () => {
    const tiers = { m: 5, l: 15, xl: 30, lOptions: 4, xlOptions: 8 };
    const custom = { ...project, scaleMode: 'count' as const, tiers };
    expect(prepare(custom, 'system').snapshot.city).toEqual({ seed: project.seed, scaleMode: 'count', tiers });
  });
});

describe('updateCheck (TM-003: no two versions may reveal the last few respondents)', () => {
  test('blocks a change of 1 or 2 responses, in either direction', () => {
    for (const [from, to] of [[10, 11], [10, 12], [10, 9], [10, 8]] as const) {
      const r = updateCheck(from, to);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toMatch(/at least 3 new responses/);
    }
  });
  test('allows no change, and a change of 3 or more', () => {
    for (const [from, to] of [[10, 10], [10, 13], [10, 50], [10, 7], [0, 0], [0, 5]] as const) expect(updateCheck(from, to).ok).toBe(true);
  });
  test('a first publish has nothing to compare', () => {
    expect(updateCheck(null, 4).ok).toBe(true);
  });
});

describe('links and keys', () => {
  const key = 'k'.repeat(43);
  const ID = 'A'.repeat(22);
  test('links', () => {
    expect(shareLink('https://x.test', 'abc')).toBe('https://x.test/c/abc');
    expect(recoveryLink('https://x.test', 'abc', key)).toBe(`https://x.test/c/abc#key=${key}`);
  });
  test('keyFromHash reads a recovery fragment only', () => {
    expect(keyFromHash(`#key=${key}`)).toBe(key);
    for (const bad of ['', '#', '#key=', '#key=short', '#district-1/question-2', `#key=${key}&x=1`, `#key=${key}/`, '#key=<script>alert(1)</script>aaaaaaaaaaaaaaa']) expect(keyFromHash(bad)).toBeNull();
  });
  test('isShareId', () => {
    expect(isShareId('A'.repeat(22))).toBe(true);
    for (const bad of ['', '../x', 'a b', 'a'.repeat(65)]) expect(isShareId(bad)).toBe(false);
  });
  test('parseShareKey ignores damaged records', () => {
    expect(parseShareKey({ shareId: ID, editToken: key, version: 2, responseCount: 12 })).toEqual({ shareId: ID, editToken: key, version: 2, responseCount: 12 });
    expect(parseShareKey({ shareId: ID, editToken: key, version: 0 })).toEqual({ shareId: ID, editToken: key, version: 0 });
    for (const bad of [null, 'x', {}, { shareId: ID, editToken: 'short', version: 1 }, { shareId: ID, editToken: key, version: -1 }, { shareId: 'abc', editToken: key, version: 1 }, { shareId: ID, editToken: key, version: 1, responseCount: -1 }, { shareId: ID, editToken: key, version: 1, responseCount: 1.5 }]) expect(parseShareKey(bad)).toBeNull();
  });
});
