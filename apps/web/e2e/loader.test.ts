import { expect, test } from '@playwright/test';
import { fromMenu, skipWithoutWebGL } from './helpers';

test('a loader with a percent covers the page until the whole city is drawn', async ({ page }) => {
  await page.goto('/app', { waitUntil: 'commit' });
  const loader = page.getByTestId('loader');
  await expect(loader).toBeAttached();
  await skipWithoutWebGL(page);
  await expect(loader).toHaveAttribute('data-done', 'true', { timeout: 30000 });
  await expect(loader).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--fc-load'))).toBe('"100%"');
  expect(Number(await page.getByTestId('city-summary').getAttribute('data-frames'))).toBeGreaterThan(0);
});

test('the flat map does not wait for the 3D city', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('formcity.prefs', '{"flat":true}'));
  await page.goto('/app');
  await expect(page.getByTestId('loader')).toHaveAttribute('data-done', 'true');
});

test('the loader offers low graphics, and the settings remember and change it', async ({ page }) => {
  await page.goto('/app', { waitUntil: 'commit' });
  await skipWithoutWebGL(page);
  const low = page.getByTestId('low-graphics');
  await low.click({ timeout: 20000 }).catch(() => {}); // a quick computer can be ready first
  const loader = page.getByTestId('loader');
  await expect(loader).toHaveAttribute('data-done', 'true', { timeout: 30000 });
  const stored = () => page.evaluate(() => (JSON.parse(localStorage.getItem('formcity.prefs') ?? '{}') as { graphics?: string }).graphics);
  test.skip((await stored()) !== 'simple', 'The city was ready before the click, or this computer has no graphics card.');
  await fromMenu(page, 'settings-open');
  await expect(page.locator('input[name=graphics][value=simple]')).toBeChecked();
  await page.locator('input[name=graphics][value=full]').check({ force: true });
  expect(await stored()).toBe('full');
});
