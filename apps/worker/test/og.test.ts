import { describe, expect, it } from 'vitest';
import { MAX_TITLE, applyTitle, cleanTitle, fetchTitle } from '../../web/functions/_lib/og';

const ID = 'A'.repeat(22);
const shell = (head = '') =>
  new Response(
    `<!doctype html><html><head>${head}<meta property="og:type" content="website"></head><body></body></html>`,
    { headers: { 'Content-Type': 'text/html' } }
  );
const reply = (body: unknown, status = 200): typeof fetch => async () => new Response(JSON.stringify(body), { status });

describe('applyTitle', () => {
  it('escapes a hostile title in meta, <title> and the added <title>', async () => {
    const evil = '"><script>alert(1)</script> & "q"';
    for (const head of ['', '<title>Form City</title>']) {
      const html = await applyTitle(shell(head), evil, 'https://x/c/1').text();
      // Attributes: the quote is escaped, so the value cannot end early. Text: < and > are escaped too.
      expect(html).toContain('content="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;q&quot; | Form City"');
      expect(html).toMatch(/<title>"?(&quot;)?&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; ("|&quot;)q("|&quot;) \| Form City<\/title>/);
      expect(html.replace(/content="[^"]*"/g, '')).not.toContain('<script');
      expect(html.match(/<title>/g)).toHaveLength(1);
    }
  });

  it('sets og:title, twitter:title and og:url', async () => {
    const html = await applyTitle(shell(), 'Tea club', 'https://x/c/1').text();
    expect(html).toContain('property="og:title" content="Tea club | Form City"');
    expect(html).toContain('name="twitter:title" content="Tea club | Form City"');
    expect(html).toContain('property="og:url" content="https://x/c/1"');
    expect(html).toContain('<title>Tea club | Form City</title>');
    expect(html.match(/property="og:title"/g)).toHaveLength(1);
  });

  it('passes the page through when there is no title', async () => {
    const res = shell();
    expect(applyTitle(res, '')).toBe(res);
  });
});

describe('cleanTitle', () => {
  it('caps the length, drops control characters, rejects non-strings', () => {
    expect([...cleanTitle('x'.repeat(500))]).toHaveLength(MAX_TITLE);
    expect(cleanTitle('a\n\u0000b   c')).toBe('a b c');
    expect(cleanTitle(42)).toBe('');
  });
});

describe('fetchTitle', () => {
  it('returns the cleaned title', async () => {
    expect(await fetchTitle('https://w.example/', ID, reply({ title: '  Tea  ' }))).toBe('Tea');
  });
  it('returns empty on error status, bad JSON, throw, timeout, bad id, or no URL', async () => {
    expect(await fetchTitle('https://w', ID, reply({}, 404))).toBe('');
    expect(await fetchTitle('https://w', ID, async () => new Response('nope'))).toBe('');
    expect(await fetchTitle('https://w', ID, async () => Promise.reject(new Error('boom')))).toBe('');
    const hang: typeof fetch = (_u, init) => new Promise((_r, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('abort'))));
    expect(await fetchTitle('https://w', ID, hang)).toBe('');
    expect(await fetchTitle('https://w', 'bad id', reply({ title: 'x' }))).toBe('');
    expect(await fetchTitle(undefined, ID, reply({ title: 'x' }))).toBe('');
  });
});
