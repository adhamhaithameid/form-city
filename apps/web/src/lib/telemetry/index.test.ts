import { describe, expect, it, vi } from 'vitest';
import { createTelemetry, optedOut } from './index';
import { createSender, listen } from './sender';

const off = { sentryDsn: '', posthogKey: '', posthogHost: 'https://ph.example' };
const on = { sentryDsn: 'https://abc@o1.ingest.sentry.io/42', posthogKey: 'phc_key', posthogHost: 'https://ph.example/' };
const KEY = 'k3y_' + 'x'.repeat(43);

describe('telemetry with no keys', () => {
  it('never loads the sender and never calls fetch', async () => {
    const load = vi.fn();
    const f = vi.spyOn(globalThis, 'fetch');
    const t = createTelemetry(off, () => false, load);
    t.init();
    t.track('city_built', { rows_bucket: '1-9', questions: 3 });
    t.captureError(new Error('x'));
    await Promise.resolve();
    expect(t.enabled()).toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
  });
  it('does nothing when the visitor opted out, even with keys', () => {
    const load = vi.fn();
    const t = createTelemetry(on, () => true, load);
    t.init();
    t.track('share_viewed');
    expect(load).not.toHaveBeenCalled();
  });
});

describe('optedOut', () => {
  it('reads Do Not Track and Global Privacy Control', () => {
    expect(optedOut({ doNotTrack: '1' })).toBe(true);
    expect(optedOut({ doNotTrack: null })).toBe(false);
    expect(optedOut({ doNotTrack: '0', globalPrivacyControl: true })).toBe(true);
  });
});

describe('sender', () => {
  const make = () => {
    const calls: { url: string; body: string; init: RequestInit }[] = [];
    const f = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), body: String(init?.body), init: init ?? {} });
      return new Response('');
    }) as unknown as typeof fetch;
    return { calls, sender: createSender(on, f, () => `https://app.example/c/AbCdEfGhIjKlMnOpQrStUv?x=1#key=${KEY}`) };
  };

  it('sends a scrubbed Sentry envelope with no message, no fragment, no id', () => {
    const { calls, sender } = make();
    const err = new TypeError('لا يمكن قراءة "أحمد"');
    sender.error(err);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://o1.ingest.sentry.io/api/42/envelope/?sentry_key=abc&sentry_version=7');
    expect(calls[0]!.init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', method: 'POST' });
    const [, , payload] = calls[0]!.body.split('\n');
    const event = JSON.parse(payload!);
    expect(event.request).toEqual({ url: 'https://app.example/c/:id' });
    expect(event.exception.values[0].type).toBe('TypeError');
    expect(calls[0]!.body).not.toContain('أحمد');
    expect(calls[0]!.body).not.toContain(KEY);
    expect(calls[0]!.body).not.toContain('AbCdEfGhIjKlMnOpQrStUv');
  });

  it('drops an error with no type and no frames ("Script error.")', () => {
    const { calls, sender } = make();
    sender.error(null);
    sender.error('Script error.');
    expect(calls).toHaveLength(0);
  });

  it('never throws, even when fetch or the page URL throws', () => {
    const boom = createSender(on, (() => { throw new Error('x'); }) as unknown as typeof fetch, () => { throw new Error('y'); });
    expect(() => boom.error(new Error('x'))).not.toThrow();
    expect(() => boom.event('share_viewed')).not.toThrow();
  });

  it('caps events per page load', () => {
    const { calls, sender } = make();
    for (let i = 0; i < 80; i++) sender.event('share_viewed');
    expect(calls).toHaveLength(50);
  });

  it('caps errors per page load', () => {
    const { calls, sender } = make();
    for (let i = 0; i < 50; i++) sender.error(new Error('x'));
    expect(calls).toHaveLength(10);
  });

  it('sends allowlisted events only, with no person profile and no IP', () => {
    const { calls, sender } = make();
    sender.event('city_built', { rows_bucket: '100-999', questions: 8, title: 'Class 4B' });
    sender.event('$autocapture', { $el_text: 'أحمد' });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://ph.example/capture/');
    const body = JSON.parse(calls[0]!.body);
    expect(body.event).toBe('city_built');
    expect(body.properties).toEqual({ rows_bucket: '100-999', questions: 8, $process_person_profile: false, $geoip_disable: true });
  });

  it('reports uncaught errors and rejections from the window', () => {
    const target = new EventTarget();
    const seen: unknown[] = [];
    listen(target, (e) => seen.push(e));
    const boom = new Error('x');
    target.dispatchEvent(Object.assign(new Event('error'), { error: boom }));
    target.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: 'r' }));
    expect(seen).toEqual([boom, 'r']);
  });
});

describe('telemetry with keys', () => {
  it('loads once and forwards events', async () => {
    const event = vi.fn();
    const error = vi.fn();
    const load = vi.fn(async () => ({ createSender: () => ({ event, error }), listen: () => undefined }) as unknown as typeof import('./sender'));
    vi.stubGlobal('window', new EventTarget());
    const t = createTelemetry(on, () => false, load);
    t.track('share_published');
    t.captureError(new Error('x'));
    await vi.waitFor(() => expect(event).toHaveBeenCalledWith('share_published', undefined));
    expect(error).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
