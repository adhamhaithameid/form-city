import { describe, expect, it } from 'vitest';
import { bucketRows, parseDsn, sanitizeProps, scrubEvent, scrubExceptionValue, scrubUrl, EVENTS } from './scrub';

const ID = 'AbCdEfGhIjKlMnOpQrStUv'; // 22 chars, like a share id
const KEY = 'k3y_' + 'x'.repeat(43); // like an edit token

describe('scrubUrl', () => {
  it('strips the fragment, which holds the recovery key', () => {
    expect(scrubUrl(`https://app.example/#key=${KEY}`)).toBe('https://app.example/');
    expect(scrubUrl(`https://app.example/#q=1&key=${KEY}`)).not.toContain(KEY);
  });
  it('strips the query string', () => {
    expect(scrubUrl('https://app.example/?editToken=abc&x=1')).toBe('https://app.example/');
  });
  it('turns a share path into /c/:id', () => {
    expect(scrubUrl(`https://app.example/c/${ID}?a=1#key=${KEY}`)).toBe('https://app.example/c/:id');
    expect(scrubUrl(`https://app.example/c/${ID}/extra`)).toBe('https://app.example/c/:id/extra');
  });
  it('masks a long id-like segment on any path', () => {
    expect(scrubUrl(`https://api.example/api/cities/${ID}`)).toBe('https://api.example/api/cities/:id');
  });
  it('returns an empty string for text that is not a URL', () => {
    expect(scrubUrl('not a url ' + KEY)).toBe('');
  });
});

describe('scrubExceptionValue', () => {
  it('keeps the error type and drops the message (Arabic cell text)', () => {
    const err = new TypeError('لا يمكن قراءة "أحمد محمد" من الخلية');
    expect(scrubExceptionValue(err)).toEqual({ type: 'TypeError', frames: expect.any(Array) });
    expect(JSON.stringify(scrubExceptionValue(err))).not.toContain('أحمد');
  });
  it('removes the message even when it sits in the stack header', () => {
    const err = new Error('secret cell text');
    err.stack = `Error: secret cell text\n    at parse (https://app.example/_app/chunk.js?v=1#${KEY}:10:5)\n    at https://app.example/c/${ID}/x.js:3:4`;
    const out = JSON.stringify(scrubExceptionValue(err));
    expect(out).not.toContain('secret');
    expect(out).not.toContain(KEY);
    expect(out).not.toContain(ID);
    const { frames } = scrubExceptionValue(err);
    // Sentry wants the oldest frame first.
    expect(frames[0]).toMatchObject({ filename: 'https://app.example/c/:id/x.js', lineno: 3, colno: 4 });
    expect(frames[1]).toMatchObject({ function: 'parse', filename: 'https://app.example/_app/chunk.js', lineno: 10, colno: 5 });
  });
  it('parses Firefox and Safari frames', () => {
    const err = new Error('x');
    err.stack = 'run@https://app.example/a.js:7:9\n@https://app.example/b.js:1:2';
    const { frames } = scrubExceptionValue(err);
    expect(frames).toEqual([
      { filename: 'https://app.example/b.js', lineno: 1, colno: 2 },
      { function: 'run', filename: 'https://app.example/a.js', lineno: 7, colno: 9 }
    ]);
  });
  it('handles a non-Error value without reading it', () => {
    expect(scrubExceptionValue('أحمد')).toEqual({ type: 'NonError', frames: [] });
    expect(scrubExceptionValue({ message: 'cell' })).toEqual({ type: 'NonError', frames: [] });
  });
  it('replaces an odd error name', () => {
    const err = new Error('x');
    err.name = 'Bad name with أحمد';
    expect(scrubExceptionValue(err).type).toBe('Error');
  });
});

describe('scrubEvent', () => {
  it('rebuilds only safe fields and drops request data, breadcrumbs, user, and messages', () => {
    const dirty = {
      message: 'cell أحمد',
      exception: { values: [{ type: 'Error', value: 'أحمد', stacktrace: { frames: [{ filename: `https://a.example/c/${ID}?x=1#${KEY}`, function: 'f', lineno: 1, colno: 2, vars: { cell: 'أحمد' }, context_line: 'secret' }] } }] },
      request: { url: `https://a.example/c/${ID}#key=${KEY}`, query_string: `editToken=${KEY}`, data: '{"answers":1}', cookies: { a: 'b' }, headers: { Authorization: `Bearer ${KEY}` } },
      breadcrumbs: [{ category: 'ui.click', message: 'button text أحمد' }],
      user: { email: 'a@b.c', ip_address: '1.2.3.4' },
      extra: { cells: ['x'] },
      tags: { release: 'r1', route: `/c/${ID}` },
      release: 'r1'
    };
    const clean = scrubEvent(dirty);
    const text = JSON.stringify(clean);
    for (const bad of ['أحمد', KEY, ID, 'secret', 'a@b.c', '1.2.3.4', 'answers', 'Authorization', 'breadcrumbs']) expect(text).not.toContain(bad);
    expect(clean.request).toEqual({ url: 'https://a.example/c/:id' });
    expect(clean.exception?.values[0]).toMatchObject({ type: 'Error', stacktrace: { frames: [{ filename: 'https://a.example/c/:id', function: 'f', lineno: 1, colno: 2 }] } });
    expect(clean.release).toBe('r1');
  });
  it('is safe on an empty event', () => {
    expect(scrubEvent({})).toEqual({});
  });
});

describe('sanitizeProps', () => {
  it('rejects names outside the allowlist', () => {
    expect(sanitizeProps('$autocapture', { $el_text: 'أحمد' })).toBeNull();
    expect(sanitizeProps('page_view', {})).toBeNull();
    expect(EVENTS).toEqual(['city_built', 'share_published', 'share_viewed', 'import_failed']);
  });
  it('keeps only allowlisted properties, with bounded values', () => {
    expect(sanitizeProps('city_built', { rows_bucket: '100-999', questions: 12, title: 'My class', shareId: ID })).toEqual({ rows_bucket: '100-999', questions: 12 });
    expect(sanitizeProps('city_built', { rows_bucket: 'أحمد', questions: -4 })).toEqual({ rows_bucket: 'other', questions: 0 });
    expect(sanitizeProps('city_built', { rows_bucket: '1-9', questions: 1e9 })).toEqual({ rows_bucket: '1-9', questions: 999 });
    expect(sanitizeProps('share_published', { shareId: ID, editToken: KEY })).toEqual({});
    expect(sanitizeProps('share_viewed', { url: `/c/${ID}` })).toEqual({});
    expect(sanitizeProps('import_failed', { reason: 'too_large', message: 'cell' })).toEqual({ reason: 'too_large' });
    expect(sanitizeProps('import_failed', { reason: 'Could not read "أحمد"' })).toEqual({ reason: 'other' });
  });
});

describe('bucketRows', () => {
  it('puts a count in a coarse bucket', () => {
    expect([0, 1, 9, 10, 99, 100, 999, 1000, 9999, 10000, 50000].map(bucketRows)).toEqual(['0', '1-9', '1-9', '10-99', '10-99', '100-999', '100-999', '1000-9999', '1000-9999', '10000+', '10000+']);
  });
});

describe('parseDsn', () => {
  it('builds the envelope URL from a DSN', () => {
    expect(parseDsn('https://abc123@o1.ingest.sentry.io/42')).toEqual({ url: 'https://o1.ingest.sentry.io/api/42/envelope/?sentry_key=abc123&sentry_version=7', dsn: 'https://abc123@o1.ingest.sentry.io/42' });
  });
  it('rejects a bad DSN', () => {
    expect(parseDsn('nope')).toBeNull();
    expect(parseDsn('http://abc@host/42')).toBeNull();
  });
});
