import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fromMenu, open, reload } from './helpers';

const CSV = 'Name,Drink,Rating\nAda,tea,5\nBo,tea,4\nCy,latte,4\nDi,tea,3\nEd,latte,5';

async function buildFromPaste(page: Page) {
  await fromMenu(page, 'import');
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
async function shareFile(page: Page, what: 'all' | 'results' = 'all') {
  await fromMenu(page, 'share-button');
  if (what === 'all') await page.getByTestId('share-all').check();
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
  await fromMenu(page, 'share-button');
  const dialog = page.getByTestId('share-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Share this city' })).toBeVisible();
  await expect(dialog.locator('ol').getByRole('listitem')).toHaveCount(3);
  await expect(dialog.getByTestId('share-results')).toBeChecked(); // the safe choice comes first
  await dialog.getByTestId('share-all').check();
  await expect(dialog.getByTestId('share-warning')).toContainText('The file holds every response');
  await expect(page.getByTestId('share-download')).toHaveText('Download .formcity file');
  await expect(dialog.locator('ol')).toContainText('/app, choose “Import data” in the menu');
  await dialog.getByTestId('share-cancel').click();
  await expect(dialog).toBeHidden();
});

test('a shared file opens with the same question and the same light', async ({ page, browser }) => {
  await open(page, '/app#district-1/question-2');
  await page.evaluate(() => localStorage.setItem('formcity.theme', 'night'));
  await reload(page);
  await expect(page.getByTestId('breadcrumbs')).toBeVisible();
  await fromMenu(page, 'share-button');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('share-download').click()]);
  const text = readFileSync(await download.path(), 'utf8');
  expect(JSON.parse(text).view).toMatchObject({ night: true });

  const other = await (await browser.newContext({ colorScheme: 'light' })).newPage();
  await open(other);
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'day');
  await dropFile(other, 'shared.formcity', text);
  await expect(other).toHaveURL(/#district-1\/question-\d+$/);
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'night');
  const title = await page.getByTestId('breadcrumbs').innerText();
  await expect(other.getByTestId('breadcrumbs')).toHaveText(title.trim(), { useInnerText: true });
  await reload(other); // the light of the sender does not change the choice of this person
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'day');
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
  await fromMenu(other, 'import');
  const wizard = other.getByTestId('wizard');
  await wizard.getByTestId('file').setInputFiles(path);
  await wizard.getByTestId('next').click();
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
  await expect(other.getByTestId('breadcrumbs')).toContainText('Pasted data'); // no step in between
  await expect(other.getByTestId('wizard')).toBeHidden();
  await expect(other.getByTestId('city-summary')).toContainText('3 buildings');
});

test('results only: the file has no row, name, or written answer, and it opens as a city', async ({ page, browser }) => {
  await open(page);
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  const drinks = ['tea', 'tea', 'tea', 'tea', 'latte', 'latte', 'latte', 'mocha'];
  await wizard.getByTestId('paste').fill(['Email,Drink,Comment', ...drinks.map((d, i) => `secret${i}@example.com,${d},private words number ${i}`)].join('\n'));
  await wizard.getByTestId('next').click();
  await wizard.getByLabel('Type of Comment').selectOption('text');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(wizard).toBeHidden();
  await fromMenu(page, 'share-button');
  await expect(page.getByTestId('share-report')).toContainText('“Email”');
  await page.keyboard.press('Escape');
  const text = readFileSync(await shareFile(page, 'results'), 'utf8');
  expect(text).not.toMatch(/secret|private words|mocha/);
  expect(JSON.parse(text)).toMatchObject({ version: 2, table: { rows: [] } });

  const other = await (await browser.newContext()).newPage();
  await open(other);
  await dropFile(other, 'results.formcity', text);
  await expect(other.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await other.getByTestId('table-toggle').click();
  await expect(other.getByTestId('table-view')).toContainText('tea');
  await expect(other.getByTestId('table-view')).toContainText('50%');
  await expect(other.locator('main')).toHaveAttribute('data-kept', 'true');
  await reload(other); // it is saved on the other device too
  await expect(other.getByTestId('breadcrumbs')).toContainText('Pasted data', { timeout: 20000 });
});

test('drop a CSV file on the page to open it', async ({ page }) => {
  await open(page);
  await dropFile(page, 'cafe.csv', CSV);
  const wizard = page.getByTestId('wizard');
  await expect(wizard.getByLabel('Type of Rating')).toBeVisible();
});

test('a city file with no answers is refused, and it does not open an empty city', async ({ page }) => {
  await open(page);
  await dropFile(page, 'none.formcity', JSON.stringify({ format: 'formcity', version: 1, name: 'x', source: 'csv', table: { header: ['a', 'b'], rows: [['', '']] }, overrides: {}, sectionSize: 4, seed: 1 }));
  await expect(page.getByTestId('wizard-error')).toContainText('No question has any answers.');
  await expect(page.getByTestId('breadcrumbs')).toContainText('Cafe survey');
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
