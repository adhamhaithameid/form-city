import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open } from './helpers';

const CSV = 'Name,Drink,Rating\nAda,tea,5\nBo,tea,4\nCy,latte,4\nDi,tea,3\nEd,latte,5';

async function buildFromPaste(page: Page) {
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill(CSV);
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(wizard).toBeHidden();
  await expect(page.getByTestId('city-summary')).toContainText('3 buildings');
}

/** The Share dialog: download the file, as the owner would. */
async function shareFile(page: Page) {
  await page.getByTestId('share-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('share-download').click()]);
  expect(download.suggestedFilename()).toBe('Pasted-data.formcity');
  const path = join(mkdtempSync(join(tmpdir(), 'fc-')), 'shared.formcity');
  await download.saveAs(path);
  return path;
}

/** Drop a file on the page, like a user dragging it from the desktop. */
async function dropFile(page: Page, name: string, text: string) {
  await page.evaluate(
    ({ name, text }) => {
      const dt = new DataTransfer();
      dt.items.add(new File([text], name));
      for (const type of ['dragover', 'drop']) document.body.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
    },
    { name, text }
  );
}

test('the share dialog gives the steps and a warning', async ({ page }) => {
  await open(page);
  await page.getByTestId('share-button').click();
  const dialog = page.getByTestId('share-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Share this city' })).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveCount(3);
  await expect(dialog.getByTestId('share-warning')).toContainText('The file holds every response');
  await expect(page.getByTestId('share-download')).toHaveText('Download .formcity file');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('a shared file is a valid .formcity and opens in a fresh browser profile', async ({ page, browser }) => {
  await open(page);
  await buildFromPaste(page);
  const path = await shareFile(page);
  const file = JSON.parse(readFileSync(path, 'utf8'));
  expect(file).toMatchObject({ format: 'formcity', version: 1, name: 'Pasted data' });
  expect(file.table.rows).toHaveLength(5);

  const other = await (await browser.newContext()).newPage(); // empty storage: the recipient
  await open(other);
  await other.getByTestId('open-file').click();
  const wizard = other.getByTestId('wizard');
  await expect(wizard.getByLabel('Form City file')).toBeChecked();
  await wizard.getByTestId('file').setInputFiles(path);
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(other.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await expect(other.getByTestId('city-summary')).toContainText('3 buildings');
});

test('drop a .formcity file on the page to open it', async ({ page, browser }) => {
  await open(page);
  await buildFromPaste(page);
  const text = readFileSync(await shareFile(page), 'utf8');

  const other = await (await browser.newContext()).newPage();
  await open(other);
  await other.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['x'], 'x.formcity'));
    document.body.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await expect(other.getByTestId('drop-hint')).toContainText('Drop a .formcity');
  await dropFile(other, 'shared.formcity', text);
  await expect(other.getByTestId('drop-hint')).toBeHidden();
  const wizard = other.getByTestId('wizard');
  await expect(wizard).toBeVisible();
  await expect(wizard.getByLabel('Type of Rating')).toBeVisible(); // already on the review step
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(other.getByTestId('city-summary')).toContainText('3 buildings');
});

test('drop a CSV file on the page to open it', async ({ page }) => {
  await open(page);
  await dropFile(page, 'cafe.csv', CSV);
  const wizard = page.getByTestId('wizard');
  await expect(wizard.getByLabel('Type of Rating')).toBeVisible();
});

test('a dropped file that is not a city shows a readable error', async ({ page }) => {
  await open(page);
  await dropFile(page, 'notes.formcity', '{"hello": 1}');
  await expect(page.getByTestId('wizard-error')).toContainText('This is not a Form City file.');
  await dropFile(page, 'empty.csv', '');
  await expect(page.getByTestId('wizard')).toBeVisible();
});

test('the command palette opens the share dialog', async ({ page }) => {
  await open(page);
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('Share');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('share-dialog')).toBeVisible();
});
