import Anthropic from '@anthropic-ai/sdk';
import { afterEach, expect, test, vi } from 'vitest';
import { anthropic, readReply, reasonOf } from './anthropic';
import { ANTHROPIC } from './price';
import { AiError } from './provider';

afterEach(() => vi.unstubAllGlobals());
const ask = { system: 's', user: 'u', schema: { type: 'object' }, maxTokens: 100 };
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const message = (text: string, stop_reason = 'end_turn') => ({ id: 'm', type: 'message', role: 'assistant', model: ANTHROPIC.model, content: [{ type: 'text', text }], stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });

test('a call goes only to the host that the consent text names, with the key in a header and never in the address', async () => {
  const calls: { url: URL; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => { calls.push({ url: new URL(url), init }); return Promise.resolve(answer(message('{"ok":true}'))); });
  await expect(anthropic('sk-test-123').ask(ask)).resolves.toEqual({ ok: true });
  expect(calls).toHaveLength(1);
  expect(calls[0]!.url.host).toBe(ANTHROPIC.host);
  expect(calls[0]!.url.href).not.toContain('sk-test-123');
  expect(new Headers(calls[0]!.init.headers).get('authorization')).toBe('Bearer sk-test-123');
  const body = JSON.parse(calls[0]!.init.body as string) as Record<string, unknown>;
  expect(body).toMatchObject({ model: ANTHROPIC.model, system: 's', output_config: { format: { type: 'json_schema' } } });
  expect(JSON.stringify(body)).not.toContain('sk-test-123');
});

test.each([[401, 'key'], [403, 'key'], [400, 'service']] as const)('status %i gives the reason %s, and no detail', async (status, reason) => {
  vi.stubGlobal('fetch', () => Promise.resolve(answer({ type: 'error', error: { type: 'x', message: 'secret detail' } }, status)));
  const e = await anthropic('k').ask(ask).then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(AiError);
  expect((e as AiError).reason).toBe(reason);
  expect(String(e)).not.toContain('secret');
});

test('the other failures have their own reason', () => {
  const headers = new Headers();
  expect(reasonOf(new Anthropic.RateLimitError(429, {}, 'x', headers)).reason).toBe('limit');
  expect(reasonOf(new Anthropic.APIConnectionError({ message: 'x' })).reason).toBe('network');
  expect(reasonOf(new Anthropic.APIUserAbortError()).reason).toBe('stopped');
  expect(reasonOf(new Anthropic.BadRequestError(400, { type: 'error', error: { message: 'Your credit balance is too low' } }, undefined, headers)).reason).toBe('credit');
  expect(reasonOf(new Error('?')).reason).toBe('service');
});

test('a refusal, a cut reply, and broken JSON are never used', () => {
  const reply = (text: string, stop: string) => message(text, stop) as unknown as Parameters<typeof readReply>[0];
  const reason = (f: () => unknown) => { try { f(); return 'none'; } catch (e) { return (e as AiError).reason; } };
  expect(reason(() => readReply(reply('{}', 'refusal')))).toBe('refused');
  expect(reason(() => readReply(reply('{"a":', 'max_tokens')))).toBe('invalid');
  expect(reason(() => readReply(reply('no json', 'end_turn')))).toBe('invalid');
  expect(readReply(reply('[1]', 'end_turn'))).toEqual([1]);
});
