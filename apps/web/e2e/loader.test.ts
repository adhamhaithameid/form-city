import { expect, test } from '@playwright/test';
import { skipWithoutWebGL } from './helpers';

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
