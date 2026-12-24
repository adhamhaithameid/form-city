import { expect, test } from 'vitest';
import { crashReport, keepError } from './crash';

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
