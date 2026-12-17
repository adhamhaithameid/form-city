import { aggregate, buildDataset, buildSnapshot, parseTable } from '@form-city/core';
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import worker, { type Env } from '../src/index';

const csv = ['Drink,Rating', ...Array.from({ length: 12 }, (_, i) => `${i < 7 ? 'Tea' : 'Coffee'},${1 + (i % 5)}`)].join('\n');
const table = parseTable(csv);
const dataset = buildDataset(table, { name: 'club.csv' });
const snapshot = { ...buildSnapshot({ dataset, aggregates: aggregate(dataset, table), city: { seed: 7 }, theme: 'day' }).snapshot, title: 'Tea club' };

const allow = { limit: async () => ({ success: true }) };
const e: Env = { DB: env.DB, CREATE_LIMITER: allow, UPDATE_LIMITER: allow };
const call = (path: string, init?: RequestInit) => worker.fetch(new Request(`http://example.com${path}`, init), e);

async function create(): Promise<{ shareId: string; editToken: string }> {
  const res = await call('/api/cities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot) });
  expect(res.status).toBe(201);
  return res.json();
}

describe('GET /api/cities/:shareId/meta', () => {
  it('returns only the title, with a short public cache', async () => {
    const { shareId } = await create();
    const res = await call(`/api/cities/${shareId}/meta`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(await res.json()).toEqual({ title: 'Tea club' });
  });

  it('is 404 for an unknown or malformed id', async () => {
    expect((await call(`/api/cities/${'A'.repeat(22)}/meta`)).status).toBe(404);
    expect((await call('/api/cities/short/meta')).status).toBe(404);
  });

  it('is 404 after a take-down', async () => {
    const { shareId, editToken } = await create();
    await call(`/api/cities/${shareId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${editToken}` } });
    expect((await call(`/api/cities/${shareId}/meta`)).status).toBe(404);
  });
});
