import { aggregate, buildDataset, buildSnapshot, parseSnapshot, parseTable, type Snapshot } from '@form-city/core';
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { MAX_BYTES } from '../src/cities';
import { STORAGE_LIMIT_BYTES, today } from '../src/quota';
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
/** Stored bodies for one version of a city (0 or 1). */
const stored = async (shareId: string, v: number) =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM city_versions WHERE share_id = ? AND version = ? AND length(body) > 0').bind(shareId, v).first<{ n: number }>())!.n;
const storedTotal = async () => (await env.DB.prepare("SELECT value FROM counters WHERE name = 'stored_bytes'").first<{ value: number }>())!.value;
const setStoredTotal = (n: number) => env.DB.prepare("UPDATE counters SET value = ? WHERE name = 'stored_bytes'").bind(n).run();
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

  it('stores the body in D1 with title, bytes, and sha256', async () => {
    const { shareId } = await create();
    const v = await env.DB.prepare('SELECT body, bytes, sha256 FROM city_versions WHERE share_id = ? AND version = 1').bind(shareId).first<{ body: string; bytes: number; sha256: string }>();
    const bytes = new TextEncoder().encode(v!.body);
    const city = await env.DB.prepare('SELECT title, current_version FROM cities WHERE share_id = ?').bind(shareId).first();
    expect(city).toEqual({ title: 'club.csv', current_version: 1 });
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    expect({ bytes: v!.bytes, sha256: v!.sha256 }).toEqual({ bytes: bytes.byteLength, sha256: [...digest].map((b) => b.toString(16).padStart(2, '0')).join('') });
    const parsed = parseSnapshot(JSON.parse(v!.body));
    expect(parsed.ok).toBe(true);
  });

  it('has no r2_key column any more', async () => {
    const cols = await env.DB.prepare("SELECT name FROM pragma_table_info('city_versions')").all<{ name: string }>();
    expect(cols.results.map((c) => c.name)).not.toContain('r2_key');
    expect(cols.results.map((c) => c.name)).toContain('body');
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

  it('caps a snapshot at 1.5 MB, under the 2 MB D1 row limit', () => {
    expect(MAX_BYTES).toBe(1_500_000);
  });

  it('rejects a body over 1.5 MB by Content-Length', async () => {
    const res = await post(JSON.stringify(snapshot), undefined, { 'Content-Length': String(MAX_BYTES + 1) });
    expect(res.status).toBe(413);
    expect(await errorOf(res)).toBe('too_large');
  });

  it('rejects a body over 1.5 MB by actual bytes', async () => {
    const res = await post(' '.repeat(MAX_BYTES + 1) + JSON.stringify(snapshot));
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

describe('edge cache', () => {
  it('serves the second read from the Cache API, not from D1', async () => {
    const { shareId } = await create();
    const first = await call(`/api/cities/${shareId}`);
    expect(first.status).toBe(200);
    const original = await first.text();
    await env.DB.prepare("UPDATE city_versions SET body = '{\"tampered\":true}' WHERE share_id = ?").bind(shareId).run();
    const second = await call(`/api/cities/${shareId}`);
    expect(await second.text()).toBe(original);
  });

  it('keys the cache by version: an update shows at once', async () => {
    const { shareId, editToken } = await create();
    await call(`/api/cities/${shareId}`);
    await call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(make('fresh')) });
    expect(((await (await call(`/api/cities/${shareId}`)).json()) as Snapshot).title).toBe('fresh');
  });

  it('answers 404 right after a take-down even when the body is cached', async () => {
    const { shareId, editToken } = await create();
    expect((await call(`/api/cities/${shareId}`)).status).toBe(200);
    await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer(editToken) });
    expect((await call(`/api/cities/${shareId}`)).status).toBe(404);
  });
});

describe('storage counter and guard', () => {
  it('adds the bytes on create, update, and takes them off on prune and delete', async () => {
    const base = await storedTotal();
    const { shareId, editToken } = await create();
    const size = (await env.DB.prepare('SELECT bytes FROM city_versions WHERE share_id = ?').bind(shareId).first<{ bytes: number }>())!.bytes;
    expect(await storedTotal()).toBe(base + size);
    const put = () => call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(snapshot) });
    await put();
    await put(); // version 3: version 1 is pruned
    expect(await storedTotal()).toBe(base + 2 * size);
    await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer(editToken) });
    expect(await storedTotal()).toBe(base);
    await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer(editToken) }); // idempotent
    expect(await storedTotal()).toBe(base);
  });

  it('does not count a lost update twice', async () => {
    const { shareId, editToken } = await create();
    const before = await storedTotal();
    const put = (t: string) => call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(make(t)) });
    await Promise.all([put('A'), put('B')]);
    const sum = (await env.DB.prepare('SELECT COALESCE(SUM(bytes),0) AS n FROM city_versions').first<{ n: number }>())!.n;
    expect(await storedTotal()).toBe(sum);
    expect(before).toBeGreaterThan(0);
  });

  it('refuses a create with 503 storage_full above 3 GB, and does not use daily quota', async () => {
    const real = await storedTotal();
    await setStoredTotal(STORAGE_LIMIT_BYTES + 1);
    try {
      const globalBefore = (await env.DB.prepare("SELECT count FROM usage WHERE key = '*' AND day = ?").bind(today()).first<{ count: number }>())?.count ?? 0;
      const res = await post(snapshot);
      expect(res.status).toBe(503);
      expect(await errorOf(res)).toBe('storage_full');
      const globalAfter = (await env.DB.prepare("SELECT count FROM usage WHERE key = '*' AND day = ?").bind(today()).first<{ count: number }>())?.count ?? 0;
      expect(globalAfter).toBe(globalBefore);
      expect(STORAGE_LIMIT_BYTES).toBe(3_000_000_000);
    } finally {
      await setStoredTotal(real);
    }
    expect((await post(snapshot)).status).toBe(201);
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
  it('removes the city and its stored bodies, then get is 404', async () => {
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
    expect(res.headers.get('Access-Control-Allow-Headers')).toBe('Authorization, Content-Type, If-Match');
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

describe('fc-kdy.19 hardening', () => {
  const put = (shareId: string, token: string, body: unknown, headers: Record<string, string> = {}) =>
    call(`/api/cities/${shareId}`, { method: 'PUT', headers: { ...bearer(token), ...headers }, body: JSON.stringify(body) });
  const versionsOf = async (shareId: string) =>
    (await env.DB.prepare('SELECT version FROM city_versions WHERE share_id = ? ORDER BY version').bind(shareId).all<{ version: number }>()).results.map((r) => r.version);
  const rows = (n: number): Snapshot => {
    const t = parseTable(['Drink,Rating', ...Array.from({ length: n }, (_, i) => `${i % 2 ? 'Tea' : 'Coffee'},${1 + (i % 5)}`)].join('\n'));
    const d = buildDataset(t, { name: 'club.csv' });
    return buildSnapshot({ dataset: d, aggregates: aggregate(d, t), city: { seed: 7 }, theme: 'day' }).snapshot;
  };

  it('answers 409 conflict for a stale If-Match and writes nothing', async () => {
    const { shareId, editToken } = await create();
    expect((await put(shareId, editToken, make('v2'), { 'If-Match': '1' })).status).toBe(200);
    const stale = await put(shareId, editToken, make('v3'), { 'If-Match': '1' });
    expect(stale.status).toBe(409);
    expect(await errorOf(stale)).toBe('conflict');
    expect(await stored(shareId, 3)).toBe(0);
  });

  it('accepts a quoted If-Match at the current version, and no If-Match at all', async () => {
    const { shareId, editToken } = await create();
    expect(((await (await put(shareId, editToken, make('v2'), { 'If-Match': '"1"' })).json()) as { version: number }).version).toBe(2);
    expect((await put(shareId, editToken, make('v3'))).status).toBe(200);
  });

  it('answers 400 for an If-Match that is not a version', async () => {
    const { shareId, editToken } = await create();
    expect((await put(shareId, editToken, make('v2'), { 'If-Match': 'abc' })).status).toBe(400);
  });

  it('sends no-store on 201 create and on PUT 200', async () => {
    const created = await post(snapshot);
    expect(created.headers.get('Cache-Control')).toBe('no-store');
    const { shareId, editToken } = (await created.json()) as { shareId: string; editToken: string };
    expect((await put(shareId, editToken, make('v2'))).headers.get('Cache-Control')).toBe('no-store');
  });

  it('rejects an update that changes the response count by 1 or 2 (TM-003), and allows 0 and 3', async () => {
    const res = await post(rows(12));
    const { shareId, editToken } = (await res.json()) as { shareId: string; editToken: string };
    for (const n of [13, 14, 11, 10]) {
      const r = await put(shareId, editToken, rows(n));
      expect(r.status).toBe(400);
      expect(await errorOf(r)).toBe('invalid_snapshot');
    }
    expect((await put(shareId, editToken, rows(12))).status).toBe(200);
    expect((await put(shareId, editToken, rows(15))).status).toBe(200);
    expect(await versionsOf(shareId)).toEqual([2, 3]);
  });

  it('handles a weak validator and a list in If-None-Match', async () => {
    const { shareId } = await create();
    const etag = (await call(`/api/cities/${shareId}`)).headers.get('ETag')!;
    for (const v of [`W/${etag}`, `"other", ${etag}`, `W/"other", W/${etag}`, '*']) {
      expect((await call(`/api/cities/${shareId}`, { headers: { 'If-None-Match': v } })).status).toBe(304);
    }
    expect((await call(`/api/cities/${shareId}`, { headers: { 'If-None-Match': '"other"' } })).status).toBe(200);
  });

  it('allows If-Match in the CORS preflight', async () => {
    const res = await call('/api/cities', { method: 'OPTIONS', headers: { Origin: 'https://form.example', 'Access-Control-Request-Method': 'PUT' } }, withEnv({ ALLOWED_ORIGIN: 'https://form.example' }));
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('If-Match');
  });
});
