import { expect, test } from '@playwright/test';

test('home page draws the sample city in a WebGL canvas with no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box!.width).toBeGreaterThan(100);
  const hasWebGL = await canvas.evaluate((c: HTMLCanvasElement) => !!(c.getContext('webgl2') ?? c.getContext('webgl')));
  expect(hasWebGL).toBe(true);
  await expect(page.getByTestId('city-summary')).toContainText('7 buildings');
  await page.waitForTimeout(500); // let the first frame finish
  await page.screenshot({ path: 'test-results/city.png' });
  expect(errors).toEqual([]);
});
