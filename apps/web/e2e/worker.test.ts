import { open } from './helpers';
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const big = fileURLToPath(new URL('../../../fixtures/large-10000-rows.csv', import.meta.url));

// PLAN 12.2 criterion 3: parsing a 10,000-row file does not block the UI.
test('the 10,000-row import leaves the main thread free', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __long: number[] };
    w.__long = [];
    new PerformanceObserver((list) => list.getEntries().forEach((e) => w.__long.push(e.duration))).observe({ type: 'longtask', buffered: true });
  });
  await open(page, '/app');
  await page.waitForTimeout(1500); // let the page settle: its own long tasks are not what we measure
  await page.evaluate(() => ((window as unknown as { __long: number[] }).__long.length = 0));

  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  const reset = () => page.evaluate(() => ((window as unknown as { __long: number[] }).__long.length = 0));
  const read = () => page.evaluate(() => (window as unknown as { __long: number[] }).__long);

  // Ambient noise first: on CI's software WebGL the page itself renders slowly (about 50 to 150 ms per frame).
  // The import must not add a long task on top of what an idle page already has.
  await reset();
  await page.waitForTimeout(1500);
  const idle = await read();

  await reset();
  await wizard.getByTestId('file').setInputFiles(big);
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('columns').locator('tbody tr')).toHaveCount(7, { timeout: 15000 });
  await page.waitForTimeout(300); // let late tasks show up
  const long = await read(); // read, parse, and analysis only: drawing the new city is a different cost
  console.log('IDLE LONG TASKS (ms):', JSON.stringify(idle.map(Math.round)), 'IMPORT LONG TASKS (ms):', JSON.stringify(long.map(Math.round)));
  expect(Math.max(0, ...long)).toBeLessThan(Math.max(100, Math.max(0, ...idle) + 60));

  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('city-summary')).toContainText('7 buildings');
});
