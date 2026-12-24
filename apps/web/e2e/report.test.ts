import { expect, test } from '@playwright/test';
import { fromMenu, open } from './helpers';

test('the report has every question, its numbers, and only paper in print', async ({ page }) => {
  await open(page);
  await fromMenu(page, 'report-open');
  const report = page.getByTestId('report');
  await expect(report.getByRole('heading', { level: 1, name: 'Cafe survey' })).toBeVisible();
  await expect(report.getByRole('heading', { level: 3 })).toHaveCount(7);
  await expect(report.getByTestId('main-results')).toContainText('Weekly37%');
  await expect(report).toContainText('Made with Form City');
  await expect(report).toContainText('1 floor = 4% of answers');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('report-print')).toBeHidden();
  await expect(page.locator('canvas').first()).toBeHidden();
  // A long report goes over many pages: nothing cuts it at the height of the window.
  expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight * 1.5)).toBe(true);
  await page.emulateMedia({ media: 'screen' });
  await page.keyboard.press('Escape');
  await expect(report).toHaveCount(0);
});

for (const [id, title] of [['course', 'Course feedback'], ['event', 'Event feedback']] as const)
  test(`the ${id} sample builds a city`, async ({ page }) => {
    await open(page);
    await fromMenu(page, 'import');
    await page.getByTestId(`sample-${id}`).click();
    await expect(page.getByTestId('breadcrumbs')).toContainText(title);
    await expect(page.getByTestId('city-summary')).toContainText('7 buildings');
  });
