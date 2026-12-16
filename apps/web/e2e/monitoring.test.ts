import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { open } from './helpers';

// This build has no PUBLIC_SENTRY_DSN and no PUBLIC_POSTHOG_KEY, so monitoring must be fully off.
test('with no keys set, no request goes to Sentry or PostHog, even after an error', async ({ page }) => {
  const hosts: string[] = [];
  page.on('request', (r) => hosts.push(new URL(r.url()).host));
  await open(page);
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('cell text');
    });
    void Promise.reject(new Error('cell text'));
  });
  await page.waitForTimeout(500);
  expect(hosts.filter((h) => /sentry|posthog/i.test(h))).toEqual([]);
});

// The sender loads on demand: the entry code must not hold it, and one separate file must.
test('the sender is a separate chunk that the entry files do not contain', () => {
  const dir = join(process.cwd(), 'build/_app/immutable');
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.js') ? [join(d, e.name)] : []));
  const files = walk(dir);
  const withSender = files.filter((f) => readFileSync(f, 'utf8').includes('/capture/'));
  expect(withSender).toHaveLength(1);
  const entries = files.filter((f) => /[\\/]entry[\\/]/.test(f));
  expect(entries.length).toBeGreaterThan(0);
  for (const f of entries) expect(readFileSync(f, 'utf8')).not.toContain('/capture/');
});
