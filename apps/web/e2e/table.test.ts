import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('table view shows every question as a real table with exact counts', async ({ page }) => {
  await open(page);
  await page.getByTestId('table-toggle').click();
  const view = page.getByTestId('table-view');
  await expect(view).toBeVisible();

  const tables = view.getByRole('table');
  await expect(tables).toHaveCount(7);
  const first = tables.first();
  await expect(first.locator('caption')).toContainText('How often do you visit the cafe?');
  await expect(first.getByRole('columnheader')).toHaveText(['Answer', 'Count', 'Share']);
  const weekly = first.getByRole('row', { name: /Weekly/ });
  await expect(weekly.getByRole('rowheader')).toHaveText('Weekly');
  await expect(weekly.getByRole('cell').first()).toHaveText('44'); // same as the tooltip and the sheet
});

test('Esc closes the table view, and "Show in the city" enters that building', async ({ page }) => {
  await open(page);
  await page.getByTestId('table-toggle').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('table-view')).toBeHidden();
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(1);

  await page.getByTestId('table-toggle').click();
  await page.getByRole('button', { name: /Show “How often do you visit the cafe\?” in the city/ }).click();
  await expect(page.getByTestId('table-view')).toBeHidden();
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(3);
});

test('the table view works for a project built from the wizard', async ({ page }) => {
  await open(page);
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Name,Drink\nAda,tea\nBo,tea\nCy,latte');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await page.getByTestId('table-toggle').click();
  await expect(page.getByTestId('table-view').getByRole('table')).toHaveCount(2);
});
