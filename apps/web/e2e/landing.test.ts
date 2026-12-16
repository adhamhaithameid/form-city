import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

const frames = async (page: Page) => Number(await page.getByTestId('city-summary').getAttribute('data-frames'));

test('the landing page has one h1, a skip link, and sections with headings', async ({ page }) => {
  await open(page, '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(3);
  await expect(page.getByRole('listitem').filter({ hasText: /^Step \d/ })).toHaveCount(3);
  await expect(page.getByText('fewer than 3')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
});

test('the landing page has SEO tags', async ({ page }) => {
  await open(page, '/');
  const meta = (sel: string, attr = 'content') => page.locator(sel).getAttribute(attr);
  await expect(page).toHaveTitle(/Form City/);
  expect(await meta('meta[name="description"]')).toMatch(/Google Forms/);
  expect(await meta('meta[property="og:title"]')).toMatch(/Form City/);
  expect(await meta('meta[property="og:description"]')).toBeTruthy();
  expect(await meta('link[rel="canonical"]', 'href')).toBe('https://form-city.adhamhaithameid.is-a.dev/');
});

test('the demo city is drawn, and the button opens the app', async ({ page }) => {
  await open(page, '/');
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByTestId('city-summary')).toContainText('7 buildings');
  await page.getByTestId('cta').click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached();
  await expect(page.getByTestId('import')).toBeVisible();
});

test('an old app link with a fragment moves to /app', async ({ page }) => {
  await page.goto('/#district-1/question-2');
  await expect(page).toHaveURL(/\/app#district-1\/question-2$/);
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached();
});

test('the landing page draws no frames when idle, also with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/');
  let last = -1;
  await expect
    .poll(async () => {
      const now = await frames(page);
      const still = now === last;
      last = now;
      await page.waitForTimeout(700);
      return still;
    }, { timeout: 15000 })
    .toBe(true);
  const a = await frames(page);
  await page.waitForTimeout(2000);
  expect((await frames(page)) - a).toBeLessThanOrEqual(1);
});

// A device without WebGL must get a readable page, not a 500 error page.
test.describe('without WebGL', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (/webgl/.test(type)) return null;
        return (get as (...a: unknown[]) => unknown).call(this, type, ...rest) as never;
      } as typeof get;
    });
  });

  test('the landing page still shows the heading, a note, and the button', async ({ page }) => {
    await open(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId('no-3d')).toBeVisible();
    await expect(page.getByTestId('cta')).toBeVisible();
  });

  test('the app still shows the toolbar and the table view', async ({ page }) => {
    await open(page, '/app');
    await expect(page.getByTestId('no-3d')).toBeVisible();
    await expect(page.getByTestId('import')).toBeVisible();
    await page.getByTestId('table-toggle').click();
    await expect(page.getByRole('table').first()).toBeVisible();
  });
});

test('the app and share pages are not indexed, and the share rule is in _redirects', async ({ page }) => {
  await open(page, '/app');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  const rules = readFileSync(join(process.cwd(), 'build', '_redirects'), 'utf8');
  expect(rules).toMatch(/^\/c\/\*\s+\/200\.html\s+200$/m);
});

test('the focus ring is visible on the button', async ({ page }) => {
  await open(page, '/');
  await page.getByTestId('header-open').focus();
  await page.keyboard.press('Tab'); // keyboard focus, so :focus-visible applies
  await expect(page.getByTestId('cta')).toBeFocused();
  const outline = await page.getByTestId('cta').evaluate((e) => getComputedStyle(e).outlineColor);
  expect(outline).toBe('oklch(0.443 0.11 240.79)'); // sky-800, not the white of the button text
});
