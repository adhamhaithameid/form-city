import { expect, test, type Page } from '@playwright/test';
import { fromMenu, open, reload } from './helpers';

async function build(page: Page, text: string) {
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill(text);
  for (const step of ['next', 'next', 'build']) await wizard.getByTestId(step).click();
  await expect(page.locator('main')).toHaveAttribute('data-kept', 'true');
}

test('a deleted city is gone after a reload, and Undo brings it back', async ({ page }) => {
  await open(page);
  await build(page, 'Name,Drink\nAda,tea\nBo,tea\nCy,latte');
  await fromMenu(page, 'library-open');
  await page.getByTestId('library-item').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('library-item')).toHaveCount(1);
  await reload(page);
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data', { timeout: 20_000 });

  await fromMenu(page, 'library-open');
  await page.getByTestId('library-item').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('library-item')).toHaveCount(0);
  const left = () => page.evaluate(() => new Promise((done) => { const r = indexedDB.open('form-city'); r.onsuccess = () => { const q = r.result.transaction('projects').objectStore('projects').getAllKeys(); q.onsuccess = () => { r.result.close(); done(q.result); }; }; }));
  await expect.poll(left).toEqual([]); // no copy of the answers stays on the computer
  await reload(page);
  await expect(page.getByTestId('breadcrumbs')).toContainText('Cafe survey');
});

test('a kept key of Claude goes away with the tick, without a request', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.getItem('once') || (sessionStorage.setItem('once', '1'), localStorage.setItem('formcity.aiKey', 'sk-ant-aaaaaaaaaaaaaaaaaaaaaaaa')));
  await open(page, '/app#district-2/question-7');
  await page.getByTestId('themes-open').click();
  await expect(page.getByTestId('themes-keep')).toBeChecked();
  await page.getByTestId('themes-keep').uncheck();
  expect(await page.evaluate(() => localStorage.getItem('formcity.aiKey'))).toBeNull();
});

test('an unknown address says so, and leads to the app', async ({ page }) => {
  await page.goto('/404'); // the page that the host shows for every address that it does not know
  await expect(page.getByTestId('error-page')).toContainText('This page does not exist');
  await page.getByRole('link', { name: 'Open the app' }).click();
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached({ timeout: 30_000 });
  await expect(page.getByTestId('breadcrumbs')).toBeVisible();
});
