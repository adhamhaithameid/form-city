import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { fromMenu, open } from './helpers';

const rootVersion: string | undefined = JSON.parse(readFileSync(fileURLToPath(new URL('../../../package.json', import.meta.url)), 'utf8')).version;

test('the changelog page shows headings, release sections, and bullets as text', async ({ page }) => {
  await open(page, '/changelog');
  await expect(page.getByRole('heading', { level: 1, name: /what.s new/i })).toBeVisible();
  expect(await page.getByRole('heading', { level: 2 }).count()).toBeGreaterThanOrEqual(2);
  expect(await page.getByRole('listitem').count()).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { level: 2, name: /^Version \d+\.\d+\.\d+/ }).first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Unreleased' })).toHaveCount(0); // every change is in a release
  await expect(page.getByTestId('changelog').getByText('Release notes', { exact: true })).toBeVisible();
  // Rendered as text: no element made from the file's text, and backtick spans become <code>.
  expect(await page.getByTestId('changelog').locator('img, script, iframe').count()).toBe(0);
  expect(await page.getByTestId('changelog').locator('code').count()).toBeGreaterThan(0);
  expect(await page.getByTestId('changelog').innerText()).not.toContain('`');
});

test('the changelog shows the app version from the root package.json', async ({ page }) => {
  await open(page, '/changelog');
  if (rootVersion) await expect(page.getByTestId('app-version')).toHaveText(`Version ${rootVersion}`);
  else await expect(page.getByTestId('app-version')).toHaveCount(0);
});

test('the app links to the changelog', async ({ page }) => {
  await open(page, '/app');
  await fromMenu(page, 'whats-new');
  await expect(page).toHaveURL(/\/changelog$/);
});
