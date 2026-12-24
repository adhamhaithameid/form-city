import { expect, test } from '@playwright/test';
import { fromMenu, open } from './helpers';

test('table view shows every question as a real table with exact counts', async ({ page }) => {
  await open(page);
  await page.getByTestId('table-toggle').click();
  const view = page.getByTestId('table-view');
  await expect(view).toBeVisible();

  // Coupled to the sample cafe survey (fixtures/cafe-survey.csv): 7 questions, one table each. The text question's table lists top words.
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
  await page.getByRole('button', { name: /Show in the city ?: How often do you visit the cafe\?/ }).click();
  await expect(page.getByTestId('table-view')).toBeHidden();
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(3);
});

test('the table view works for a project built from the wizard', async ({ page }) => {
  await open(page);
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Name,Drink\nAda,tea\nBo,tea\nCy,latte');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await page.getByTestId('table-toggle').click();
  await expect(page.getByTestId('table-view').getByRole('table')).toHaveCount(2);
});

test('the sample text question lists its top words in the sheet and the table view', async ({ page }) => {
  // Coupled to the sample layout: question 7 ("What should we improve?") is the text question.
  await open(page, '/#district-2/question-7');
  const sheet = page.getByTestId('sheet');
  await expect(sheet.getByTestId('lead')).toContainText(/comes? up most, in \d+ of \d+ answers/);
  await expect(sheet).not.toContainText('not shared'); // the owner path
  const first = sheet.getByTestId('themes').locator('li').first();
  await expect(first).toContainText(/\d+ · \d+(\.\d)?%/);
  await page.getByTestId('table-toggle').click();
  const words = page.getByTestId('table-view').getByTestId('themes-table');
  await expect(words.getByRole('columnheader')).toHaveText(['Word', 'Answers', 'Share']);
  expect(await words.getByRole('row').count()).toBeGreaterThan(1);
});

test('the search in the table view looks in the questions and in the answers', async ({ page }) => {
  await open(page);
  await page.getByTestId('table-toggle').click();
  const view = page.getByTestId('table-view');
  await view.getByTestId('table-find').fill('karak');
  await expect(view.getByRole('table')).toHaveCount(1);
  await expect(view.getByRole('table').locator('caption')).toContainText('Which drinks do you order?');
  await view.getByTestId('table-find').fill('no such text');
  await expect(view).toContainText('Nothing has this text.');
  await view.getByTestId('table-find').fill('');
  await expect(view.getByRole('table')).toHaveCount(7);
});

test('the flat map names every answer, and a click opens its question', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('formcity.prefs', '{"flat":true}'));
  await open(page);
  const card = page.getByTestId('flat-map').getByRole('button', { name: /Which drinks do you order/ });
  await expect(card).toContainText('Hot chocolate');
  await expect(card).toContainText('43%');
  await card.click();
  await expect(page.getByTestId('sheet')).toBeVisible();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
});
