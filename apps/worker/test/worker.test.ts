import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import worker from '../src/index';

const call = (path: string, init?: RequestInit) => worker.fetch(new Request(`http://example.com${path}`, init), env);

describe('router', () => {
  it('answers GET /api/health', async () => {
    const res = await call('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('returns a JSON 404 error for an unknown api route', async () => {
    const res = await call('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ error: { code: 'not_found', message: expect.any(String) } });
  });

  it('returns 404 for the wrong method on a known route', async () => {
    const res = await call('/api/health', { method: 'POST' });
    expect(res.status).toBe(404);
  });
});

describe('migrations', () => {
  it('create cities and city_versions with removed_at on a clean D1', async () => {
    const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('cities','city_versions') ORDER BY name").all<{ name: string }>();
    expect(results.map((r) => r.name)).toEqual(['cities', 'city_versions']);
    const cols = await env.DB.prepare("SELECT name FROM pragma_table_info('cities')").all<{ name: string }>();
    expect(cols.results.map((c) => c.name)).toContain('removed_at');
  });

  it('enforce the visibility check', async () => {
    const insert = env.DB.prepare("INSERT INTO cities VALUES ('a','t','secret',1,'h','n','n',NULL)");
    await expect(insert.run()).rejects.toThrow();
  });
});
