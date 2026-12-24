import { expect, test } from '@playwright/test';

const ready = 'main[data-hydrated="true"]';

test('the first visit says what the city is, once', async ({ page }) => {
  await page.goto('/app');
  await expect(page.locator(ready)).toBeAttached({ timeout: 30000 });
  const card = page.getByTestId('welcome');
  if ((await page.getByTestId('dock').count()) === 0) test.skip(true, 'No 3D here: the flat map explains itself.');
  await expect(card).toContainText('This city is a survey');
  await page.getByTestId('welcome-look').click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('hint')).toBeVisible();
  await page.reload();
  await expect(page.locator(ready)).toBeAttached({ timeout: 30000 });
  await expect(card).toHaveCount(0);
});

test('from the first visit to your own city, with a grid question', async ({ page }) => {
  await page.goto('/app');
  await expect(page.locator(ready)).toBeAttached({ timeout: 30000 });
  if ((await page.getByTestId('dock').count()) === 0) test.skip(true, 'No 3D here: the flat map explains itself.');
  await page.getByTestId('welcome-import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Timestamp,How good was it? [Food],How good was it? [Music],Drinks\n' + Array.from({ length: 12 }, (_, i) => `2026/11/02 9:${10 + i}:00 AM GMT+2,${i % 2 ? 'Good' : 'Bad'},Good,${['Tea;Coffee', 'Tea', 'Coffee'][i % 3]}`).join('\n'));
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('columns')).toContainText('How good was it?');
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('plan')).toContainText('3 buildings');
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await expect(page.getByTestId('welcome')).toHaveCount(0);
  await page.evaluate(() => (location.hash = '#district-1'));
  await expect(page.getByTestId('sheet')).toContainText('How good was it?');
  await expect(page.getByTestId('sheet')).toContainText('Food');
});
