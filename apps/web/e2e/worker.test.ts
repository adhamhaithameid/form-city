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
  await open(page, '/');
  await page.waitForTimeout(1500); // let the page settle: its own long tasks are not what we measure
  await page.evaluate(() => ((window as unknown as { __long: number[] }).__long.length = 0));

  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await page.evaluate(() => ((window as unknown as { __long: number[] }).__long.length = 0)); // measure from here
  await wizard.getByTestId('file').setInputFiles(big);
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('columns').locator('tbody tr')).toHaveCount(7, { timeout: 15000 });
  await page.waitForTimeout(300); // let late tasks show up
  // Only the read, parse, and analysis phase counts. Drawing the new city is a different cost:
  // on CI's software WebGL every frame takes about 50 ms, which has nothing to do with parsing.
  const long = await page.evaluate(() => (window as unknown as { __long: number[] }).__long);

  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('city-summary')).toContainText('7 buildings');
  console.log('LONG TASKS (ms):', JSON.stringify(long.map(Math.round)));
  expect(Math.max(0, ...long)).toBeLessThan(100);
});
