import { buildSnapshot, type Snapshot } from '@form-city/core';
import { describe, expect, test, vi } from 'vitest';
import { sampleProject } from '../sample';
import { ApiError, MESSAGES, createApi, type ErrorCode } from './api';

const p = sampleProject();
const snapshot: Snapshot = buildSnapshot({ dataset: p.dataset, aggregates: p.aggregates, city: { seed: 1 }, theme: 'system' }).snapshot;
const TOKEN = 'T'.repeat(43);
const ID = 'A'.repeat(22);
const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body), { status });
const apiWith = (res: Response | Error) => {
  const fetchMock = vi.fn(async () => {
    if (res instanceof Error) throw res;
    return res;
  });
  return { api: createApi('https://w.example', fetchMock as unknown as typeof fetch), fetchMock };
};
const codeOf = async (promise: Promise<unknown>) => (await promise.then(() => null, (e: unknown) => e)) as ApiError;

describe('requests', () => {
  test('create posts the snapshot as JSON to the base URL', async () => {
    const { api, fetchMock } = apiWith(reply(201, { shareId: ID, editToken: TOKEN, version: 1 }));
    expect(await api.create(snapshot)).toEqual({ shareId: ID, editToken: TOKEN, version: 1 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://w.example/api/cities');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(JSON.parse(JSON.stringify(snapshot)));
  });

  test('base defaults to the same origin', async () => {
    const fetchMock = vi.fn(async () => reply(204));
    await createApi('', fetchMock as unknown as typeof fetch).remove(ID, TOKEN);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(`/api/cities/${ID}`);
  });

  test('update sends the known version as If-Match, and nothing when it is unknown', async () => {
    const a = apiWith(reply(200, { version: 3 }));
    await a.api.update(ID, TOKEN, snapshot, 2);
    expect(((a.fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>)['if-match']).toBe('2');
    const b = apiWith(reply(200, { version: 3 }));
    await b.api.update(ID, TOKEN, snapshot);
    expect(((b.fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>)['if-match']).toBeUndefined();
  });

  test('a 409 conflict maps to a clear message', async () => {
    const e = await codeOf(apiWith(reply(409, { error: { code: 'conflict', message: 'x' } })).api.update(ID, TOKEN, snapshot, 1));
    expect(e.code).toBe('conflict');
    expect(e.message).toMatch(/changed|another/i);
    expect((await codeOf(apiWith(reply(409)).api.update(ID, TOKEN, snapshot, 1))).code).toBe('conflict');
  });

  test('update and delete send the bearer token', async () => {
    const put = apiWith(reply(200, { version: 2 }));
    expect(await put.api.update(ID, TOKEN, snapshot)).toEqual({ version: 2 });
    const init = (put.fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.method).toBe('PUT');
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${TOKEN}`);
    const del = apiWith(reply(204));
    await del.api.remove(ID, TOKEN);
    expect((del.fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe('DELETE');
  });

  test('get returns a validated snapshot', async () => {
    const got = await apiWith(reply(200, snapshot)).api.get(ID);
    expect(got.title).toBe(snapshot.title);
    expect(got.aggregates.responseCount).toBe(snapshot.aggregates.responseCount);
  });

  test('the share id is encoded in the path', async () => {
    const { api, fetchMock } = apiWith(reply(404));
    await codeOf(api.get('a/b?c'));
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('https://w.example/api/cities/a%2Fb%3Fc');
  });
});

describe('errors', () => {
  const cases: ErrorCode[] = ['invalid_snapshot', 'too_large', 'not_found', 'unauthorized', 'rate_limited', 'storage_full'];
  test.each(cases)('code %s maps to its plain message and ignores the server text', async (code) => {
    const e = await codeOf(apiWith(reply(400, { error: { code, message: '<b>server words</b>' } })).api.create(snapshot));
    expect(e).toBeInstanceOf(ApiError);
    expect(e.code).toBe(code);
    expect(e.message).toBe(MESSAGES[code]);
    expect(e.message).not.toContain('server words');
  });

  test.each([
    [400, 'invalid_snapshot'],
    [401, 'unauthorized'],
    [404, 'not_found'],
    [413, 'too_large'],
    [429, 'rate_limited'],
    [503, 'storage_full'],
    [500, 'unknown']
  ] as const)('status %i without a usable body maps to %s', async (status, code) => {
    expect((await codeOf(apiWith(reply(status, 'not json')).api.get(ID))).code).toBe(code);
    expect((await codeOf(apiWith(reply(status, { error: 'x' })).api.get(ID))).code).toBe(code);
  });

  test('an unknown code falls back to the status; a client-only code is not accepted from the server', async () => {
    expect((await codeOf(apiWith(reply(429, { error: { code: 'weird' } })).api.get(ID))).code).toBe('rate_limited');
    expect((await codeOf(apiWith(reply(500, { error: { code: 'offline' } })).api.get(ID))).code).toBe('unknown');
  });

  test('a network failure is offline', async () => {
    expect((await codeOf(apiWith(new TypeError('Failed to fetch')).api.get(ID))).code).toBe('offline');
  });
});

describe('defensive parsing', () => {
  test.each([
    ['not an object', 'text'],
    ['null', null],
    ['no editToken', { shareId: ID, version: 1 }],
    ['short token', { shareId: ID, editToken: 'x', version: 1 }],
    ['bad version', { shareId: ID, editToken: TOKEN, version: '1' }],
    ['zero version', { shareId: ID, editToken: TOKEN, version: 0 }],
    ['bad share id', { shareId: '../x', editToken: TOKEN, version: 1 }]
  ])('create rejects a 2xx answer with %s', async (_n, body) => {
    expect((await codeOf(apiWith(reply(201, body === 'text' ? '{oops' : body)).api.create(snapshot))).code).toBe('unknown');
  });

  test('update rejects a 2xx answer without a version', async () => {
    expect((await codeOf(apiWith(reply(200, {})).api.update(ID, TOKEN, snapshot))).code).toBe('unknown');
  });

  test('get rejects a snapshot that fails parseSnapshot, and invalid JSON', async () => {
    expect((await codeOf(apiWith(reply(200, { ...snapshot, aggregates: 1 })).api.get(ID))).code).toBe('invalid_snapshot');
    expect((await codeOf(apiWith(reply(200, '{oops')).api.get(ID))).code).toBe('invalid_snapshot');
  });
});
