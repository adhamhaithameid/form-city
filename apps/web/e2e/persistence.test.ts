import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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
  await wizard.getByLabel('Type of Rating').selectOption('single');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved'); // the write is done
}

test('a project survives a reload', async ({ page }) => {
  await open(page);
  await buildFromPaste(page);
  await reload(page);
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await expect(page.getByTestId('city-summary')).toContainText('3 buildings');
});

test('save a .formcity file and open it in a fresh browser profile', async ({ page, browser }) => {
  await open(page);
  await buildFromPaste(page);
  await fromMenu(page, 'share-button');
  await page.getByTestId('share-all').check();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('share-download').click()]);
  expect(download.suggestedFilename()).toBe('Pasted-data.formcity');
  const path = join(mkdtempSync(join(tmpdir(), 'fc-')), 'saved.formcity');
  await download.saveAs(path);

  const other = await (await browser.newContext()).newPage(); // empty storage: another device
  await open(other);
  await expect(other.getByTestId('breadcrumbs')).toContainText('Cafe survey');
  await fromMenu(other, 'import');
  const wizard = other.getByTestId('wizard');
  await wizard.getByTestId('file').setInputFiles(path);
  await wizard.getByTestId('next').click();
  await expect(wizard).toBeHidden(); // no more steps: the city is ready
  await expect(other.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await expect(other.getByTestId('city-summary')).toContainText('3 buildings');
  // The user's type fix came along in the file.
  await fromMenu(other, 'share-button');
  await other.getByTestId('share-all').check();
  const [again] = await Promise.all([other.waitForEvent('download'), other.getByTestId('share-download').click()]);
  expect(Object.values(JSON.parse(readFileSync(await again.path(), 'utf8')).overrides)).toEqual(['single']);
});

test('a bad file is refused with a message', async ({ page }) => {
  await open(page);
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  const bad = join(mkdtempSync(join(tmpdir(), 'fc-')), 'bad.formcity');
  writeFileSync(bad, JSON.stringify({ format: 'formcity', version: 1, name: 'x', source: 'csv', table: { header: ['a'], rows: [[1]] }, sectionSize: 4, seed: 1 }));
  await wizard.getByTestId('file').setInputFiles(bad);
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('wizard-error')).toContainText('not valid');
});

test('damaged stored data is ignored and the sample stays', async ({ page }) => {
  await open(page);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.open('form-city'); // any version: the app may have upgraded it
        req.onupgradeneeded = () => req.result.createObjectStore('projects');
        req.onsuccess = () => {
          const tx = req.result.transaction('projects', 'readwrite');
          tx.objectStore('projects').put({ format: 'formcity', version: 1, name: 5 }, 'current');
          tx.oncomplete = () => resolve();
        };
      })
  );
  await reload(page);
  await expect(page.getByTestId('breadcrumbs')).toContainText('Cafe survey');
});
