import { open } from './helpers';
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (name: string) => fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url));
const CSV = 'Name,Drink,Rating\nAda,tea,5\nBo,tea,4\nCy,latte,4\nDi,tea,3\nEd,latte,5';

test('paste cells, fix a type, and build', async ({ page }) => {
  await open(page, '/app');
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await expect(wizard).toBeVisible();

  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill(CSV);
  await wizard.getByTestId('next').click();

  // Step 2: the guess is shown, and the user can fix it.
  const rating = wizard.getByLabel('Type of Rating');
  await expect(rating).toHaveValue('scale');
  await rating.selectOption('single');
  await expect(rating).toHaveValue('single');
  await expect(wizard.getByTestId('columns').locator('tbody tr')).toHaveCount(3);
  await wizard.getByTestId('next').click();

  await expect(wizard).toContainText('3 buildings');
  await wizard.getByTestId('build').click();
  await expect(wizard).toBeHidden();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await expect(page.getByTestId('city-summary')).toContainText('3 buildings');
});

test('upload the Arabic CSV with a BOM', async ({ page }) => {
  await open(page, '/app');
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByTestId('file').setInputFiles(fixture('arabic-club-survey.csv'));
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('columns')).toContainText('ما هي كليتك؟');
  await expect(wizard.getByTestId('columns').locator('tbody tr')).toHaveCount(5);
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('breadcrumbs')).toContainText('arabic-club-survey.csv');
  await expect(page.getByTestId('city-summary')).toContainText('5 buildings');
});

test('bad input shows a readable error and keeps the dialog open', async ({ page }) => {
  await open(page, '/app');
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('wizard-error')).toContainText('Choose a CSV or Excel file first');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('just one column\nwith rows');
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('wizard-error')).toContainText('only one column');
});

test('an over-long pasted cell is refused with a readable error', async ({ page }) => {
  await open(page, '/app');
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  // One cell over MAX_CELL_CHARS exercises the whole paste path: worker parse, readable error, no build.
  // The 10 MiB paste limit itself is unit-tested on loadText; a 10 MB textarea is too slow to lay out in WebKit CI.
  await wizard.getByTestId('paste').fill('x'.repeat(10_001));
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('wizard-error')).toContainText('A cell is too long');
  await expect(wizard).toBeVisible();
});

test('a CSV over the size limit is refused without reading it', async ({ page }) => {
  await open(page, '/app');
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByTestId('file').setInputFiles({
    name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.alloc(10_485_761, 0x61),
  });
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('wizard-error')).toContainText('larger than 10 MB');
  await expect(wizard).toBeVisible();
});

test('cancel, Escape, and the sample button', async ({ page }) => {
  await open(page, '/app');
  await page.getByTestId('import').click();
  await page.getByTestId('wizard').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('wizard')).toBeHidden();

  await page.getByTestId('import').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('wizard')).toBeHidden();
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(1); // Esc did not also move the explorer

  await page.getByTestId('import').click();
  await page.getByRole('button', { name: 'Use the sample' }).click();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Cafe survey');
});

test('upload an XLSX workbook, build, and pick the second sheet', async ({ page }) => {
  await open(page, '/app');
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByTestId('file').setInputFiles(fixture('cafe-survey.xlsx'));
  await wizard.getByTestId('next').click();

  const picker = wizard.getByTestId('sheet');
  await expect(picker).toBeVisible();
  await expect(picker.locator('option')).toHaveCount(2);
  await expect(wizard.getByTestId('columns').locator('tbody tr').first()).toBeVisible();

  // The second sheet is a note, not a survey. The wizard must answer with a readable error and stay usable.
  const second = await picker.locator('option').nth(1).getAttribute('value');
  await picker.selectOption(second);
  await expect(wizard).toBeVisible();
  await expect(wizard.getByTestId('wizard-error')).toBeVisible();
  await picker.selectOption({ index: 0 });
  await expect(wizard.getByTestId('wizard-error')).toBeHidden();

  await wizard.getByTestId('next').click();
  await expect(wizard).toContainText('buildings');
  await wizard.getByTestId('build').click();
  await expect(wizard).toBeHidden();
  await expect(page.getByTestId('breadcrumbs')).toContainText('cafe-survey.xlsx');
  await expect(page.getByTestId('city-summary')).toContainText('buildings');
});

test('an XLSX file over 10 MB is refused with a clear message', async ({ page }) => {
  await open(page, '/app');
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByTestId('file').setInputFiles({ name: 'big.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('wizard-error')).toContainText('larger than 10 MB');
});
