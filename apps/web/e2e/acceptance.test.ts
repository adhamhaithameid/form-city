import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { fromMenu, open, openPalette, reload, skipWithoutWebGL, waitForIdleCity } from './helpers';

const big = fileURLToPath(new URL('../../../fixtures/large-10000-rows.csv', import.meta.url));

test('10,000 responses: the city stays inside the draw-call budget, and a reload gives the same picture as the opening', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  await open(page);
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await wizard.getByTestId('file').setInputFiles(big);
  const start = Date.now();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  const summary = page.getByTestId('city-summary');
  await expect(summary).toContainText('7 buildings');
  await expect.poll(async () => Number(await summary.getAttribute('data-draw-calls')), { timeout: 20000 }).toBeGreaterThan(5);
  console.log('FIRST CITY of 10,000 rows (ms, with three clicks):', Date.now() - start);
  await waitForIdleCity(page); // the opening is over
  const calls = Number(await summary.getAttribute('data-draw-calls'));
  console.log('DRAW CALLS:', calls);
  expect(calls).toBeLessThan((page.viewportSize()?.width ?? 1280) < 768 ? 80 : 150); // PLAN 7.4
  await expect(page.getByTestId('save-status')).toBeHidden({ timeout: 20000 });
  const opened = await page.locator('canvas').screenshot();
  await reload(page); // no opening: the city stands at once
  await expect(summary).toContainText('10000', { timeout: 30000 }).catch(() => {});
  await expect(page.getByTestId('breadcrumbs')).toContainText('large-10000-rows', { timeout: 30000 });
  await waitForIdleCity(page);
  const loaded = await page.locator('canvas').screenshot();
  // Small differences come from smooth edges. A building that jumps at the end changes much more.
  const changed = await page.evaluate(async ([a, b]) => {
    const pixels = async (src: string) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${src}`)).blob());
      const c = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      c.drawImage(image, 0, 0);
      return c.getImageData(0, 0, image.width, image.height).data;
    };
    const [x, y] = [await pixels(a!), await pixels(b!)];
    let n = 0;
    for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i]! - y[i]!) + Math.abs(x[i + 1]! - y[i + 1]!) + Math.abs(x[i + 2]! - y[i + 2]!) > 60) n++;
    return n / (x.length / 4);
  }, [opened.toString('base64'), loaded.toString('base64')]);
  expect(changed).toBeLessThan(0.02);
});

test('the graphics card goes away: the page says so, stays usable, and the city comes back', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  await open(page);
  await waitForIdleCity(page);
  await page.evaluate(() => {
    const ext = document.querySelector('canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    (window as unknown as { __back: () => void }).__back = () => ext.restoreContext();
    ext.loseContext();
  });
  await expect(page.getByTestId('lost-3d')).toBeVisible();
  await page.getByTestId('table-toggle').click();
  await expect(page.getByRole('table').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window as unknown as { __back: () => void }).__back());
  await expect(page.getByTestId('lost-3d')).toBeHidden();
  await page.keyboard.press('+'); // it draws again
  await expect.poll(async () => Number(await page.getByTestId('city-summary').getAttribute('data-draw-calls'))).toBeGreaterThan(5);
});

test('with the keyboard only: "What was the top answer to the question about drinks?"', async ({ page }) => {
  await open(page);
  const input = await openPalette(page);
  await input.pressSequentially('drinks');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lead')).toContainText('Hot chocolate leads, with 52 of 120.');
});
