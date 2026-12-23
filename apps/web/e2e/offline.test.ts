import { expect, test } from '@playwright/test';
import { open } from './helpers';

test.use({ serviceWorkers: 'allow' });

test('the app opens with no internet after the first visit, with a saved city and all its parts', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot take WebKit offline with a service worker.');
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => { const k = (await caches.keys())[0]; return k ? (await (await caches.open(k)).keys()).length : 0; }), { timeout: 30000 }).toBeGreaterThan(20);
  await context.setOffline(true);
  await open(page, '/app#district-1/question-2');
  await expect(page.getByTestId('sheet')).toBeVisible();
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await context.setOffline(false);
});

test('the kept copy holds no survey data', async ({ page }) => {
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const paths = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat());
  for (const p of paths) expect(p).toMatch(/^\/($|app|changelog|privacy|terms|studio|_app\/|icon|apple|manifest|robots|sitemap)/);
});

for (const [path, title] of [['/privacy', 'Privacy'], ['/terms', 'Terms']] as const)
  test(`${path} is a page of plain text that links to the others`, async ({ page }) => {
    await open(page, path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Pages' }).getByRole('link')).toHaveCount(4);
  });

test('the browser can install the app: the manifest and its icons are there', async ({ page, request }) => {
  await open(page);
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await request.get(href!)).json() as { start_url: string; icons: { src: string }[] };
  expect(manifest.start_url).toBe('/app');
  for (const i of manifest.icons) expect((await request.get(i.src)).ok()).toBe(true);
});
