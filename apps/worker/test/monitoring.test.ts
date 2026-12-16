import { env } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import worker, { type Env } from '../src/index';
import wrangler from '../wrangler.jsonc?raw';

const allow = { limit: async () => ({ success: true }) };
const withEnv = (): Env => ({ DB: env.DB, SNAPSHOTS: env.SNAPSHOTS, CREATE_LIMITER: allow, UPDATE_LIMITER: allow });

describe('Workers Logs', () => {
  it('logs one JSON line per request with method, route pattern, status, and ms only', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const shareId = 'AbCdEfGhIjKlMnOpQrStUv';
    await worker.fetch(new Request(`http://example.com/api/cities/${shareId}?token=secret`, { headers: { Authorization: 'Bearer secret' } }), withEnv());
    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0]![0]);
    expect(Object.keys(JSON.parse(line)).sort()).toEqual(['method', 'ms', 'route', 'status']);
    expect(JSON.parse(line).route).toBe('/api/cities/:shareId');
    expect(line).not.toContain(shareId);
    expect(line).not.toContain('secret');
    log.mockRestore();
  });

  it('turns observability on but turns the automatic request log off (it holds the full URL)', () => {
    expect(wrangler).toMatch(/"observability":\s*\{\s*"enabled":\s*true/);
    expect(wrangler).toMatch(/"invocation_logs":\s*false/);
  });
});
