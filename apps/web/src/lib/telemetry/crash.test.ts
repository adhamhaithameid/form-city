import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { crashReport, issueUrl, keepError } from './crash';

test('a report has the version, the page, the browser, and where the code broke, and never a text of the survey', () => {
  const err = new TypeError('cannot read "Ada Lovelace, ada@example.com"');
  err.stack = `TypeError: cannot read "Ada Lovelace, ada@example.com"\n    at show (https://form.city/_app/immutable/x.js:12:34)`;
  keepError(err);
  const text = crashReport('https://form.city/app', 'Test Browser');
  expect(text).toContain('Test Browser');
  expect(text).toContain('/app');
  expect(text).toContain('TypeError\n  show /_app/immutable/x.js:12:34');
  expect(text).not.toMatch(/Ada|example/);
});

test('only the last errors stay', () => {
  for (let i = 0; i < 20; i++) keepError(new RangeError('x'));
  expect(crashReport('', '').match(/RangeError/g)!.length).toBe(5);
});

test('the address for a new issue holds the words and the report, and stays short enough for GitHub', () => {
  const url = new URL(issueUrl('The city is empty & grey\nsecond line', 'Form City 1.0.0'));
  expect(url.origin + url.pathname).toBe('https://github.com/adhamhaithameid/form-city/issues/new');
  expect(url.searchParams.get('title')).toBe('The city is empty & grey');
  expect(url.searchParams.get('words')).toContain('second line');
  expect(url.searchParams.get('report')).toBe('Form City 1.0.0');
  const form = readFileSync(new URL(`../../../../../.github/ISSUE_TEMPLATE/${url.searchParams.get('template')}`, import.meta.url), 'utf8');
  for (const id of ['words', 'report']) expect(form).toContain(`id: ${id}\n`);
  // GitHub refuses about 8,000 characters. Arabic and Japanese letters take 6 and 9 each. Half of an emoji must not break it.
  for (const long of ['\u0645', '\u6f22', '\u{1f600}', '\ud83d']) expect(issueUrl(long.repeat(5000), 'x'.repeat(9000)).length).toBeLessThan(7500);
});
