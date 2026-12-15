/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at untrusted JSON */
import { aggregate, buildDataset, buildSnapshot, parseTable, type Snapshot } from '@form-city/core';
import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from '../src/index';
import { CLIENT_DAILY_CAP, GLOBAL_DAILY_CAP, NO_IP_DAILY_CAP, clientKey, today } from '../src/quota';

const csv = ['Drink,Rating,Note', ...Array.from({ length: 16 }, (_, i) => `${i < 9 ? 'Tea' : 'Coffee'},${1 + (i % 5)},note number ${i} is long enough`)].join('\n');
const table = parseTable(csv);
const dataset = buildDataset(table, { name: 'club.csv' });
const snapshot: Snapshot = buildSnapshot({ dataset, aggregates: aggregate(dataset, table), city: { seed: 7 }, theme: 'day' }).snapshot;

const allow = { limit: async () => ({ success: true }) };
const withEnv = (over: Partial<Env> = {}): Env => ({ DB: env.DB, SNAPSHOTS: env.SNAPSHOTS, CREATE_LIMITER: allow, UPDATE_LIMITER: allow, ...over });
const call = (path: string, init?: RequestInit, e: Env = withEnv()) => worker.fetch(new Request(`http://example.com${path}`, init), e);
const IP = '198.51.100.7';
const post = (body: unknown, headers: Record<string, string> = { 'CF-Connecting-IP': IP }, e?: Env) =>
  call('/api/cities', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }, e);
const bearer = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });
const errorOf = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;
const create = async (): Promise<{ shareId: string; editToken: string }> => {
  const res = await post(snapshot);
  expect(res.status).toBe(201);
  return res.json();
};
const setUsage = (key: string, count: number, day = today()) =>
  env.DB.prepare('INSERT INTO usage (day, key, count) VALUES (?, ?, ?) ON CONFLICT(day, key) DO UPDATE SET count = excluded.count').bind(day, key, count).run();
const usageOf = async (key: string) => (await env.DB.prepare('SELECT count FROM usage WHERE day = ? AND key = ?').bind(today(), key).first<{ count: number }>())?.count ?? 0;
const stored = async (shareId: string, v: number) => (await env.SNAPSHOTS.list({ prefix: `cities/${shareId}/v${v}-` })).objects.length;
const versionsOf = async (shareId: string) =>
  (await env.DB.prepare('SELECT version FROM city_versions WHERE share_id = ? ORDER BY version').bind(shareId).all<{ version: number }>()).results.map((r) => r.version);

afterEach(() => vi.restoreAllMocks());

describe('W1 daily quotas', () => {
  it('keys clients: IPv4 whole, IPv6 by its /64 prefix, missing IP apart', () => {
    expect(clientKey('203.0.113.9')).toBe('203.0.113.9');
    expect(clientKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe(clientKey('2001:db8:1:2::1'));
    expect(clientKey('2001:DB8:1:2::1')).toBe(clientKey('2001:db8:1:2::1'));
    expect(clientKey('2001:db8:1:3::1')).not.toBe(clientKey('2001:db8:1:2::1'));
    expect(clientKey('::1')).toBe(clientKey('0:0:0:0:ffff:0:0:1'));
    expect(clientKey(null)).not.toBe(clientKey('203.0.113.9'));
    expect(NO_IP_DAILY_CAP).toBeLessThan(CLIENT_DAILY_CAP);
  });

  it('counts every create against the client and the global total', async () => {
    const ip = '203.0.113.50';
    for (let i = 0; i < 2; i++) expect((await post(snapshot, { 'CF-Connecting-IP': ip })).status).toBe(201);
    expect(await usageOf(ip)).toBe(2);
    expect(await usageOf('*')).toBeGreaterThanOrEqual(2);
  });

  it('answers 429 rate_limited with Retry-After once a client used its daily creates', async () => {
    const ip = '203.0.113.51';
    await setUsage(ip, CLIENT_DAILY_CAP);
    const res = await post(snapshot, { 'CF-Connecting-IP': ip });
    expect(res.status).toBe(429);
    expect(await errorOf(res)).toBe('rate_limited');
    expect(res.headers.get('Retry-After')).toBeTruthy();
    expect((await post(snapshot, { 'CF-Connecting-IP': '203.0.113.52' })).status).toBe(201);
  });

  it('shares one budget across an IPv6 /64', async () => {
    await setUsage(clientKey('2001:db8:aa:bb::1'), CLIENT_DAILY_CAP);
    expect((await post(snapshot, { 'CF-Connecting-IP': '2001:db8:aa:bb:1234:5678:9abc:def0' })).status).toBe(429);
    expect((await post(snapshot, { 'CF-Connecting-IP': '2001:db8:aa:cc::1' })).status).toBe(201);
  });

  it('gives a request with no CF-Connecting-IP its own, stricter budget', async () => {
    await setUsage(clientKey(null), NO_IP_DAILY_CAP);
    const res = await post(snapshot, {});
    expect(res.status).toBe(429);
    // Clients with an IP are not hurt by the shared "no IP" bucket.
    expect((await post(snapshot, { 'CF-Connecting-IP': '203.0.113.53' })).status).toBe(201);
  });

  it('stops everybody at the global daily cap', async () => {
    await setUsage('*', GLOBAL_DAILY_CAP);
    const res = await post(snapshot, { 'CF-Connecting-IP': '203.0.113.54' });
    expect(res.status).toBe(429);
    expect(await errorOf(res)).toBe('rate_limited');
    await setUsage('*', 0);
  });

  it('writes nothing when the quota refuses', async () => {
    const before = (await env.SNAPSHOTS.list({ prefix: 'cities/' })).objects.length;
    await setUsage('203.0.113.55', CLIENT_DAILY_CAP);
    await post(snapshot, { 'CF-Connecting-IP': '203.0.113.55' });
    expect((await env.SNAPSHOTS.list({ prefix: 'cities/' })).objects.length).toBe(before);
  });

  it('forgets usage rows of earlier days', async () => {
    await setUsage('203.0.113.56', 3, '2000-01-01');
    await post(snapshot, { 'CF-Connecting-IP': '203.0.113.56' });
    const old = await env.DB.prepare("SELECT COUNT(*) AS n FROM usage WHERE day < ?").bind(today()).first<{ n: number }>();
    expect(old!.n).toBe(0);
  });
});

describe('W1 retention: the last 2 versions only', () => {
  it('prunes older versions from R2 and D1 on update', async () => {
    const { shareId, editToken } = await create();
    const put = (t: string) => call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify({ ...snapshot, title: t }) });
    for (const t of ['two', 'three', 'four']) expect((await put(t)).status).toBe(200);
    expect(await versionsOf(shareId)).toEqual([3, 4]);
    expect(await stored(shareId, 1)).toBe(0);
    expect(await stored(shareId, 2)).toBe(0);
    expect(await stored(shareId, 3)).toBe(1);
    expect(await stored(shareId, 4)).toBe(1);
    expect(((await (await call(`/api/cities/${shareId}`)).json()) as Snapshot).title).toBe('four');
  });

  it('still answers 200 and retries the prune on the next update when R2 cannot delete', async () => {
    const { shareId, editToken } = await create();
    const put = (e?: Env) => call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(snapshot) }, e);
    await put();
    const broken = { get: (k: string) => env.SNAPSHOTS.get(k), put: (k: string, v: ArrayBuffer | Uint8Array, o?: R2PutOptions) => env.SNAPSHOTS.put(k, v, o), delete: async () => { throw new Error('r2 down'); } } as unknown as R2Bucket;
    expect((await put(withEnv({ SNAPSHOTS: broken }))).status).toBe(200); // version 3: v1 should go, R2 fails
    expect(await versionsOf(shareId)).toEqual([1, 2, 3]);
    expect((await put()).status).toBe(200); // version 4: retry removes v1 and v2
    expect(await versionsOf(shareId)).toEqual([3, 4]);
    expect(await stored(shareId, 1)).toBe(0);
    expect(await stored(shareId, 2)).toBe(0);
  });
});

describe('W3 the Worker checks privacy, not only shape', () => {
  const edit = (f: (s: any) => void) => {
    const s = JSON.parse(JSON.stringify(snapshot));
    f(s);
    return s;
  };
  const note = () => dataset.questions.find((q) => q.title === 'Note')!.id;
  const rejected: Array<[string, any]> = [
    ['stats.min on a number question', edit((s) => (s.aggregates.questions[1].stats = { mean: 1, median: 1, min: 1, max: 5 }))],
    ['options on a text question', edit((s) => s.aggregates.questions.find((q: any) => q.questionId === note()).options.push({ id: 'x', label: 'leak', count: 4, share: 0.3 }))],
    ['a visible count of 1', edit((s) => Object.assign(s.aggregates.questions[0].options[0], { count: 1, share: 0.1 }))],
    ['a hidden option with a count', edit((s) => s.aggregates.questions[0].options.push({ id: 'h', label: 'Fewer than 3', hidden: true, count: 2, share: 0.1 }))]
  ];
  it.each(rejected)('rejects %s with 400 invalid_snapshot, on create and on update', async (_n, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toBe('invalid_snapshot');
    const { shareId, editToken } = await create();
    const upd = await call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(body) });
    expect(upd.status).toBe(400);
    expect(await errorOf(upd)).toBe('invalid_snapshot');
    expect(await versionsOf(shareId)).toEqual([1]);
  });

  it('accepts what buildSnapshot makes', async () => {
    expect((await post(snapshot)).status).toBe(201);
  });
});

describe('W4 a 500 logs the error name only', () => {
  it('never logs the message, the id, or the token', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const secretId = 'S'.repeat(22);
    const boom = { prepare: () => { throw new TypeError('db said token=hunter2 id=' + secretId); } } as unknown as D1Database;
    const res = await call(`/api/cities/${secretId}`, undefined, withEnv({ DB: boom }));
    expect(res.status).toBe(500);
    const lines = log.mock.calls.map((c) => String(c[0])).join('\n');
    expect(lines).toContain('"error":"TypeError"');
    expect(lines).not.toContain('hunter2');
    expect(lines).not.toContain(secretId);
  });
});

describe('W6 delete can be retried', () => {
  it('a second DELETE with the right token finishes the R2 cleanup after the first one failed', async () => {
    const { shareId, editToken } = await create();
    const del = (e?: Env, token = editToken) => call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer(token) }, e);
    const broken = { get: () => null, put: () => null, delete: async () => { throw new Error('r2 down'); } } as unknown as R2Bucket;
    expect((await del(withEnv({ SNAPSHOTS: broken }))).status).toBe(500);
    expect((await call(`/api/cities/${shareId}`)).status).toBe(404); // already taken down
    expect(await stored(shareId, 1)).toBe(1); // objects still there
    expect((await del()).status).toBe(204);
    expect(await stored(shareId, 1)).toBe(0);
    expect((await del()).status).toBe(204); // idempotent
  });

  it('does not tell a stranger that a removed city existed', async () => {
    const { shareId, editToken } = await create();
    await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer(editToken) });
    const res = await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: bearer('wrong') });
    expect(res.status).toBe(404);
    expect((await call(`/api/cities/${shareId}`, { method: 'DELETE' })).status).toBe(404);
  });
});

describe('W7 conflicts come from a conditional write, not from an error message', () => {
  it('a stale update answers 409 conflict and leaves no object behind', async () => {
    const { shareId, editToken } = await create();
    const sql = 'SELECT share_id, title, current_version, edit_token_hash, removed_at FROM cities WHERE share_id = ?';
    const stale = await env.DB.prepare(sql).bind(shareId).first(); // current_version 1
    const put = (e?: Env) => call(`/api/cities/${shareId}`, { method: 'PUT', headers: bearer(editToken), body: JSON.stringify(snapshot) }, e);
    expect((await put()).status).toBe(200); // now version 2
    // The loser read the city before the winner wrote: its D1 read still says version 1.
    const staleDb = {
      prepare: (q: string) => (q.includes('edit_token_hash, removed_at') ? { bind: () => ({ first: async () => stale }) } : env.DB.prepare(q)),
      batch: (s: D1PreparedStatement[]) => env.DB.batch(s)
    } as unknown as D1Database;
    const res = await put(withEnv({ DB: staleDb }));
    expect(res.status).toBe(409);
    expect(await errorOf(res)).toBe('conflict');
    expect(await versionsOf(shareId)).toEqual([1, 2]);
    expect(await stored(shareId, 2)).toBe(1);
    const row = await env.DB.prepare('SELECT current_version FROM cities WHERE share_id = ?').bind(shareId).first<{ current_version: number }>();
    expect(row!.current_version).toBe(2);
  });
});

describe('migrations', () => {
  it('0002 adds the usage table', async () => {
    const cols = await env.DB.prepare("SELECT name FROM pragma_table_info('usage') ORDER BY cid").all<{ name: string }>();
    expect(cols.results.map((c) => c.name)).toEqual(['day', 'key', 'count']);
  });
});
