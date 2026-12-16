import { aggregate, buildDataset, buildSnapshot, parseSnapshot, parseTable, type Snapshot } from '@form-city/core';
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import worker, { type Env } from '../src/index';

const csv = ['Drink,Rating', ...Array.from({ length: 12 }, (_, i) => `${i < 7 ? 'Tea' : 'Coffee'},${1 + (i % 5)}`)].join('\n');
const table = parseTable(csv);
const dataset = buildDataset(table, { name: 'club.csv' });
const make = (title = 'club.csv'): Snapshot => ({
  ...buildSnapshot({ dataset, aggregates: aggregate(dataset, table), city: { seed: 7 }, theme: 'day' }).snapshot,
  title
});
const snapshot = make();

const allow = { limit: async () => ({ success: true }) };
function counting(max: number) {
  const seen = new Map<string, number>();
  return {
    keys: seen,
    limit: async ({ key }: { key: string }) => {
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      return { success: n <= max };
    }
  };
}
const withEnv = (over: Partial<Env> = {}): Env => ({
  DB: env.DB,
  SNAPSHOTS: env.SNAPSHOTS,
  CREATE_LIMITER: allow,
  UPDATE_LIMITER: allow,
  ...over
});
const call = (path: string, init?: RequestInit, e: Env = withEnv()) => worker.fetch(new Request(`http://example.com${path}`, init), e);
const post = (body: unknown, e?: Env, headers: Record<string, string> = {}) =>
  call('/api/cities', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.1', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }, e);
const bearer = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });
async function create(): Promise<{ shareId: string; editToken: string }> {
  const res = await post(snapshot);
  expect(res.status).toBe(201);
  return res.json();
}
/** R2 objects stored for one version of a city (keys carry a random suffix). */
const stored = async (shareId: string, v: number) => (await env.SNAPSHOTS.list({ prefix: `cities/${shareId}/v${v}-` })).objects.length;
const errorOf = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

describe('create and get', () => {
  it('round trips: the stored snapshot equals the parseSnapshot output', async () => {
    const res = await post(snapshot);
    expect(res.status).toBe(201);
    const { shareId, editToken, version } = (await res.json()) as { shareId: string; editToken: string; version: number };
    expect(shareId).toHaveLength(22);
    expect(editToken).toHaveLength(43);
    expect(version).toBe(1);

    const got = await call(`/api/cities/${shareId}`);
    expect(got.status).toBe(200);
    expect(got.headers.get('Cache-Control')).toBe('public, no-cache');
    const body = await got.json();
    const parsed = parseSnapshot(snapshot);
    expect(parsed.ok && body).toEqual(parsed.ok && parsed.snapshot);
  });

  it('writes R2 and D1 with title, bytes, and sha256', async () => {
    const { shareId } = await create();
    const key = (await env.DB.prepare('SELECT r2_key FROM city_versions WHERE share_id = ? AND version = 1').bind(shareId).first<{ r2_key: string }>())!.r2_key;
    const obj = await env.SNAPSHOTS.get(key);
    const bytes = new Uint8Array(await obj!.arrayBuffer());
    const city = await env.DB.prepare('SELECT title, current_version FROM cities WHERE share_id = ?').bind(shareId).first();
    expect(city).toEqual({ title: 'club.csv', current_version: 1 });
    const v = await env.DB.prepare('SELECT bytes, sha256 FROM city_versions WHERE share_id = ?').bind(shareId).first<{ bytes: number; sha256: string }>();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    expect(v).toEqual({ bytes: bytes.byteLength, sha256: [...digest].map((b) => b.toString(16).padStart(2, '0')).join('') });
  });

  it('keeps only the token hash in D1', async () => {
    const { shareId, editToken } = await create();
    const rows = [
      ...(await env.DB.prepare('SELECT * FROM cities').all()).results,
      ...(await env.DB.prepare('SELECT * FROM city_versions').all()).results
    ];
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain(editToken);
    const row = await env.DB.prepare('SELECT edit_token_hash FROM cities WHERE share_id = ?').bind(shareId).first<{ edit_token_hash: string }>();
    expect(row!.edit_token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('returns 404 for a missing id and for a bad id shape', async () => {
    expect((await call('/api/cities/' + 'A'.repeat(22))).status).toBe(404);
    const bad = await call('/api/cities/not-a-share-id');
    expect(bad.status).toBe(404);
    expect(await errorOf(bad)).toBe('not_found');
  });
});

describe('validation', () => {
  it('rejects invalid JSON', async () => {
    const res = await post('{nope');
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toBe('invalid_snapshot');
  });

  it('rejects a body that is not a snapshot', async () => {
    const res = await post({ ...snapshot, snapshotVersion: 99 });
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toBe('invalid_snapshot');
  });

  it('rejects a non-JSON content type', async () => {
    const res = await post(snapshot, undefined, { 'Content-Type': 'text/plain' });
    expect(res.status).toBe(415);
    expect(await errorOf(res)).toBe('invalid_snapshot');
  });

  it('rejects a body over 5 MB by Content-Length', async () => {
    const res = await post(JSON.stringify(snapshot), undefined, { 'Content-Length': String(5 * 1024 * 1024 + 1) });
    expect(res.status).toBe(413);
    expect(await errorOf(res)).toBe('too_large');
  });

  it('rejects a body over 5 MB by actual bytes', async () => {
    const res = await post(' '.repeat(5 * 1024 * 1024 + 1) + JSON.stringify(snapshot));
    expect(res.status).toBe(413);
    expect(await errorOf(res)).toBe('too_large');
  });
});

describe('update', () => {
  it('adds a version with the right token and serves the newest', async () => {
    const { shareId, editToken } = await create();
    const res = await call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(make('second')) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ version: 2 });
    const got = (await (await call(`/api/cities/${shareId}`)).json()) as Snapshot;
    expect(got.title).toBe('second');
    expect(await stored(shareId, 1)).toBe(1);
    expect(await stored(shareId, 2)).toBe(1);
  });

  it('answers 401 for a wrong token and writes nothing', async () => {
    const { shareId, editToken } = await create();
    const res = await call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken + 'x'), body: JSON.stringify(snapshot) });
    expect(res.status).toBe(401);
    expect(await errorOf(res)).toBe('unauthorized');
    expect(await stored(shareId, 2)).toBe(0);
  });

  it('answers 401 with no token', async () => {
    const { shareId } = await create();
    const res = await call(`/api/cities/${shareId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot) });
    expect(res.status).toBe(401);
  });

  it('validates the new snapshot', async () => {
    const { shareId, editToken } = await create();
    const res = await call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: '{}' });
    expect(res.status).toBe(400);
  });
});

describe('caching', () => {
  it('sends an ETag and no-cache, answers 304 when unchanged, and 404 after a take-down', async () => {
    const { shareId, editToken } = await create();
    const first = await call(`/api/cities/${shareId}`);
    expect(first.headers.get('Cache-Control')).toBe('public, no-cache');
    const etag = first.headers.get('ETag')!;
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
    expect((await call(`/api/cities/${shareId}`, { headers: { 'If-None-Match': etag } })).status).toBe(304);
    await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer(editToken) });
    expect((await call(`/api/cities/${shareId}`, { headers: { 'If-None-Match': etag } })).status).toBe(404);
  });
});

describe('concurrent updates', () => {
  it('two updates at once never corrupt the city: each wins a version or gets 409, never 500', async () => {
    const { shareId, editToken } = await create();
    const put = (t: string) => call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(make(t)) });
    const [a, b] = await Promise.all([put('A'), put('B')]);
    const statuses = [a.status, b.status].sort();
    expect(statuses.every((x) => x === 200 || x === 409)).toBe(true);
    expect(statuses).toContain(200);
    const ok = statuses.filter((x) => x === 200).length;
    // Every live version has exactly one object, and the served snapshot is one of the two bodies.
    for (let v = 1; v <= 1 + ok; v++) expect(await stored(shareId, v)).toBe(1);
    const got = (await (await call(`/api/cities/${shareId}`)).json()) as Snapshot;
    expect(['A', 'B']).toContain(got.title);
    if (statuses.includes(409)) expect(await errorOf(a.status === 409 ? a : b)).toBe('conflict');
  });
});

describe('delete', () => {
  it('removes the city and its R2 objects, then get is 404', async () => {
    const { shareId, editToken } = await create();
    await call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(snapshot) });
    const res = await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer(editToken) });
    expect(res.status).toBe(204);
    expect((await call(`/api/cities/${shareId}`)).status).toBe(404);
    expect(await stored(shareId, 1)).toBe(0);
    expect(await stored(shareId, 2)).toBe(0);
    const row = await env.DB.prepare('SELECT removed_at FROM cities WHERE share_id = ?').bind(shareId).first<{ removed_at: string | null }>();
    expect(row!.removed_at).not.toBeNull();
    const again = await call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(snapshot) });
    expect(again.status).toBe(404);
  });

  it('needs the right token', async () => {
    const { shareId } = await create();
    const res = await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer('wrong') });
    expect(res.status).toBe(401);
    expect((await call(`/api/cities/${shareId}`)).status).toBe(200);
  });
});

describe('rate limits', () => {
  it('answers 429 with Retry-After on create, keyed by client IP', async () => {
    const limiter = counting(2);
    const e = withEnv({ CREATE_LIMITER: limiter });
    const ip = { 'CF-Connecting-IP': '203.0.113.9' };
    expect((await post(snapshot, e, ip)).status).toBe(201);
    expect((await post(snapshot, e, ip)).status).toBe(201);
    const res = await post(snapshot, e, ip);
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBeTruthy();
    expect(await errorOf(res)).toBe('rate_limited');
    expect([...limiter.keys.keys()]).toEqual(['203.0.113.9']);
    // A different IP has its own budget.
    expect((await post(snapshot, e, { 'CF-Connecting-IP': '203.0.113.10' })).status).toBe(201);
  });

  it('limits updates and deletes with the update limiter', async () => {
    const { shareId, editToken } = await create();
    const e = withEnv({ UPDATE_LIMITER: counting(1) });
    const put = () => call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(snapshot) }, e);
    expect((await put()).status).toBe(200);
    expect((await put()).status).toBe(429);
    expect((await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer(editToken) }, e)).status).toBe(429);
  });
});

describe('cors', () => {
  it('fails closed when ALLOWED_ORIGIN is not set: no allow-origin header, no localhost fallback', async () => {
    const pre = await call('/api/cities', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'PUT' } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBeNull();
    const res = await call('/api/health', { headers: { Origin: 'http://localhost:5173' } });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(res.headers.get('Vary')).toBe('Origin');
  });

  it('answers the preflight for the configured origin', async () => {
    const res = await call('/api/cities', { method: 'OPTIONS', headers: { Origin: 'https://form.example', 'Access-Control-Request-Method': 'PUT' } }, withEnv({ ALLOWED_ORIGIN: 'https://form.example' }));
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://form.example');
    expect(res.headers.get('Access-Control-Allow-Methods')).toBe('GET, POST, PUT, DELETE, OPTIONS');
    expect(res.headers.get('Access-Control-Allow-Headers')).toBe('Authorization, Content-Type');
  });

  it('uses ALLOWED_ORIGIN and adds the header to normal responses', async () => {
    const e = withEnv({ ALLOWED_ORIGIN: 'https://form.example' });
    expect((await call('/api/health', undefined, e)).headers.get('Access-Control-Allow-Origin')).toBe('https://form.example');
    expect((await call('/api/cities/bad', undefined, e)).headers.get('Access-Control-Allow-Origin')).toBe('https://form.example');
  });

  it('accepts a comma-separated list and echoes only a listed request origin', async () => {
    const e = withEnv({ ALLOWED_ORIGIN: 'https://a.example, https://b.example' });
    const fromB = await call('/api/health', { headers: { Origin: 'https://b.example' } }, e);
    expect(fromB.headers.get('Access-Control-Allow-Origin')).toBe('https://b.example');
    const pre = await call('/api/cities', { method: 'OPTIONS', headers: { Origin: 'https://a.example', 'Access-Control-Request-Method': 'PUT' } }, e);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('https://a.example');
    const evil = await call('/api/health', { headers: { Origin: 'https://evil.example' } }, e);
    expect(evil.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect((await call('/api/health', undefined, e)).headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});
