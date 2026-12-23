import { describe, expect, test, vi } from 'vitest';
import { FRESH, GRACE, PLAIN, isActive, isOpen, logoSize, needsCheck, parseBrand, parseLicence, polar, type Licence, type Seller } from './licence';

const SELLER: Seller = { org: 'org-1', benefit: 'pro', month: 'https://buy/m', year: 'https://buy/y', api: 'https://polar.test' };
const NOW = Date.UTC(2026, 11, 24);
const licence = (over: Partial<Licence> = {}): Licence => ({ key: 'CITY-1', device: 'dev-1', ends: null, checked: NOW, ...over });
/** A Polar that answers each path with a status and a body. */
const service = (replies: Record<string, [number, unknown]>) => {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const doFetch = vi.fn((url: string, init: RequestInit) => {
    const path = url.split('/').at(-1)!;
    calls.push({ path, body: JSON.parse(init.body as string) as Record<string, unknown> });
    const [status, body] = replies[path]!;
    return Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });
  });
  return { calls, at: polar(SELLER, doFetch as unknown as typeof fetch, () => NOW) };
};
const good = { status: 'granted', benefit_id: 'pro', expires_at: null };

test('nothing is for sale until every public value is there', () => {
  expect(isOpen(SELLER)).toBe(true);
  for (const k of ['org', 'benefit', 'month', 'year'] as const) expect(isOpen({ ...SELLER, [k]: '' })).toBe(false);
});

describe('a stored licence', () => {
  test('works until its end, and 30 days with no internet', () => {
    expect(isActive(null, NOW)).toBe(false);
    expect(isActive(licence(), NOW)).toBe(true);
    expect(isActive(licence({ checked: NOW - GRACE + 1000 }), NOW)).toBe(true);
    expect(isActive(licence({ checked: NOW - GRACE - 1 }), NOW)).toBe(false);
    expect(isActive(licence({ ends: '2026-12-23T00:00:00Z' }), NOW)).toBe(false);
    expect(isActive(licence({ checked: NOW + 400 * 86_400_000 }), NOW)).toBe(false); // a clock that somebody moved
  });
  test('asks again after some days', () => {
    expect(needsCheck(licence(), NOW)).toBe(false);
    expect(needsCheck(licence({ checked: NOW - FRESH - 1 }), NOW)).toBe(true);
  });
  test('comes back from storage, and damage is no licence', () => {
    expect(parseLicence(JSON.stringify(licence()))).toEqual(licence());
    for (const bad of [null, '', '{', '[]', '{"key":""}', '{"key":"x"}', '7']) expect(parseLicence(bad)).toBeNull();
    expect(parseLicence('{"key":"x","checked":5,"ends":9}')).toEqual({ key: 'x', checked: 5, device: null, ends: null });
  });
});

describe('a key goes to Polar', () => {
  test('a good key: it is checked, and this browser takes a place', async () => {
    const { calls, at } = service({ validate: [200, good], activate: [200, { id: 'dev-9' }] });
    expect(await at.enter('  CITY-1 ', 'Chrome')).toEqual({ ok: true, licence: licence({ device: 'dev-9' }) });
    expect(calls).toEqual([
      { path: 'validate', body: { organization_id: 'org-1', key: 'CITY-1', benefit_id: 'pro' } },
      { path: 'activate', body: { organization_id: 'org-1', key: 'CITY-1', label: 'Chrome' } }
    ]);
  });
  test.each([
    ['a wrong key', { validate: [404, null] }, 'unknown'],
    ['a key of another product', { validate: [200, { ...good, benefit_id: 'other' }] }, 'unknown'],
    ['a subscription that ended', { validate: [200, { ...good, status: 'revoked' }] }, 'ended'],
    ['a date in the past', { validate: [200, { ...good, expires_at: '2026-01-01T00:00:00Z' }] }, 'ended'],
    ['too many devices', { validate: [200, good], activate: [403, null] }, 'devices'],
    ['a service with a problem', { validate: [503, null] }, 'offline']
  ] as [string, Record<string, [number, unknown]>, string][])('%s', async (_, replies, why) => expect(await service(replies).at.enter('CITY-1', 'x')).toEqual({ ok: false, why }));
  test('no key, and no internet', async () => {
    expect(await service({}).at.enter('  ', 'x')).toEqual({ ok: false, why: 'unknown' });
    const down = polar(SELLER, () => Promise.reject(new Error('offline')), () => NOW);
    expect(await down.enter('CITY-1', 'x')).toEqual({ ok: false, why: 'offline' });
    expect(await down.check('CITY-1', 'dev-1')).toEqual({ ok: false, why: 'offline' });
    expect(await down.leave(licence())).toBe(false);
  });
  test('a later check names this browser, and leaving frees its place', async () => {
    const { calls, at } = service({ validate: [200, good], deactivate: [204, null] });
    expect((await at.check('CITY-1', 'dev-1')).ok).toBe(true);
    expect(calls[0]!.body.activation_id).toBe('dev-1');
    expect(await at.leave(licence())).toBe(true);
    expect(await at.leave(licence({ device: null }))).toBe(true);
    expect(calls).toHaveLength(2);
  });
});

test('a stored logo and colour: only a small PNG and a plain colour come back', () => {
  const mine = { logo: 'data:image/png;base64,AA', color: '#aa3300' };
  expect(parseBrand(JSON.stringify(mine))).toEqual(mine);
  for (const bad of [null, '{', '{"logo":"https://x.test/a.png","color":"red"}', '{"logo":"data:image/svg+xml,<svg onload=x>"}', '7']) expect(parseBrand(bad)).toEqual(PLAIN);
});
test('a logo keeps its shape and gets small', () => {
  expect(logoSize(3200, 1600)).toEqual([320, 160]);
  expect(logoSize(80, 40)).toEqual([80, 40]);
  expect(logoSize(0, 0)).toEqual([320, 320]);
  expect(logoSize(9000, 2)).toEqual([320, 1]);
});
