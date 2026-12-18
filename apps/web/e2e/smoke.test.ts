import { open, skipWithoutWebGL } from './helpers';
import { expect, test } from '@playwright/test';

test('home page draws the sample city in a WebGL canvas with no console errors', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  await open(page, '/app');
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box!.width).toBeGreaterThan(100);
  const hasWebGL = await canvas.evaluate((c: HTMLCanvasElement) => !!(c.getContext('webgl2') ?? c.getContext('webgl')));
  expect(hasWebGL).toBe(true);
  await expect(page.getByTestId('city-summary')).toContainText('7 buildings');
  // Nudge the camera so a second frame renders; the counter reads the previous frame.
  await page.mouse.move(640, 360);
  await page.mouse.wheel(0, 50);
  const summary = page.getByTestId('city-summary');
  await expect.poll(async () => Number(await summary.getAttribute('data-draw-calls'))).toBeGreaterThan(0);
  // PLAN 7.4: fewer than 150 draw calls on desktop. One instanced mesh keeps us far below.
  expect(Number(await summary.getAttribute('data-draw-calls'))).toBeLessThan(150);
  await page.screenshot({ path: 'test-results/city.png' });
  expect(errors).toEqual([]);
});
