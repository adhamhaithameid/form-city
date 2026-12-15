import { parseTable } from '@form-city/core';
import { describe, expect, test } from 'vitest';
import { parseShareKey } from '../storage/share';
import { analyze } from '../wizard/wizard';
import { isShareId, keyFromHash, prepare, recoveryLink, shareLink } from './publish';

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

describe('links and keys', () => {
  const key = 'k'.repeat(43);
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
    expect(parseShareKey({ shareId: 'abc', editToken: key, version: 2 })).toEqual({ shareId: 'abc', editToken: key, version: 2 });
    for (const bad of [null, 'x', {}, { shareId: 'abc', editToken: 'short', version: 1 }, { shareId: 'abc', editToken: key, version: -1 }, { shareId: 'a b', editToken: key, version: 1 }]) expect(parseShareKey(bad)).toBeNull();
  });
});
