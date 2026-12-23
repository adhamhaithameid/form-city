import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const read = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url));

test('cafe CSV has a header, 120 rows, and a Timestamp column', () => {
  const lines = read('cafe-survey.csv').toString('utf8').trimEnd().split('\r\n');
  expect(lines).toHaveLength(121);
  expect(lines[0]).toMatch(/^Timestamp,/);
});

test('XLSX is a zip with two sheets', () => {
  const buf = read('cafe-survey.xlsx');
  expect(buf.subarray(0, 2).toString()).toBe('PK');
  const names = buf.toString('latin1');
  expect(names).toContain('xl/worksheets/sheet1.xml');
  expect(names).toContain('xl/worksheets/sheet2.xml');
});

test('Arabic CSV starts with a UTF-8 BOM and holds Arabic text', () => {
  const buf = read('arabic-club-survey.csv');
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(buf.toString('utf8')).toMatch(/[؀-ۿ]/);
});

test('large CSV has 10,000 data rows', () => {
  const text = read('large-10000-rows.csv').toString('utf8').trimEnd();
  expect(text.split('\r\n')).toHaveLength(10001);
});

test('generate.py reproduces the committed files byte for byte', () => {
  const out = mkdtempSync(join(tmpdir(), 'fc-fixtures-'));
  const run = spawnSync('python3', [new URL('./generate.py', import.meta.url).pathname, out]);
  expect(run.status, run.stderr.toString()).toBe(0);
  for (const name of ['cafe-survey.csv', 'cafe-survey.xlsx', 'arabic-club-survey.csv', 'large-10000-rows.csv', 'course-survey.csv', 'event-survey.csv']) {
    expect(readFileSync(join(out, name)).equals(read(name)), name).toBe(true);
  }
});
