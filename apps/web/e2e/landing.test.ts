import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('the home page says it is under construction, with one h1 and a skip link', async ({ page }) => {
  await open(page, '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByTestId('status')).toContainText(/under construction/i);
  await expect(page.getByTestId('build-log').getByRole('listitem')).toHaveCount(3);
  await expect(page.locator('canvas')).toHaveCount(0); // no WebGL on the home page
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
});

test('the home page has SEO tags', async ({ page }) => {
  await open(page, '/');
  const meta = (sel: string, attr = 'content') => page.locator(sel).getAttribute(attr);
  await expect(page).toHaveTitle(/Form City/);
  expect(await meta('meta[name="description"]')).toMatch(/Google Forms/);
  expect(await meta('meta[property="og:title"]')).toMatch(/Form City/);
  expect(await meta('meta[property="og:description"]')).toBeTruthy();
  expect(await meta('link[rel="canonical"]', 'href')).toBe('https://form-city.adhamhaithameid.is-a.dev/');
});

test('the demo link is quiet but reachable by keyboard, and opens the app', async ({ page }) => {
  await open(page, '/');
  const demo = page.getByRole('link', { name: /try the early demo/i });
  await expect(demo).toHaveCount(1); // the only link a screen reader hears; the crane hook is a mouse shortcut
  const size = await demo.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(size).toBeLessThanOrEqual(14); // small on purpose
  await demo.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByTestId('import')).toBeVisible();
});

test('the crane hook also opens the app, but stays out of the tab order', async ({ page }) => {
  await open(page, '/');
  const hook = page.getByTestId('crane-hook');
  await expect(hook).toHaveAttribute('tabindex', '-1');
  await expect(hook).toHaveAttribute('aria-hidden', 'true');
  await hook.click();
  await expect(page).toHaveURL(/\/app$/);
});

test('with reduced motion the skyline does not move', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/');
  const moving = await page.locator('[data-testid="skyline"] *').evaluateAll((els) => els.filter((e) => getComputedStyle(e).animationName !== 'none').length);
  expect(moving).toBe(0);
});

test('an old app link with a fragment moves to /app', async ({ page }) => {
  await page.goto('/#district-1/question-2');
  await expect(page).toHaveURL(/\/app#district-1\/question-2$/);
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached();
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

test('the demo link shows a visible focus ring', async ({ page }) => {
  await open(page, '/');
  await page.keyboard.press('Tab'); // skip link
  await page.keyboard.press('Tab');
  const demo = page.getByRole('link', { name: /try the early demo/i });
  // Tab until the demo link, so :focus-visible applies
  for (let i = 0; i < 6 && !(await demo.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(demo).toBeFocused();
  const style = await demo.evaluate((e) => getComputedStyle(e).outlineStyle);
  expect(style).not.toBe('none');
});
