import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { open } from './helpers';

const fixture = (name: string) => fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url));

test('open the palette with the keyboard, search, press Enter: the selection and the URL fragment follow', async ({ page }) => {
  await open(page);
  await page.getByTestId('table-toggle').focus();
  await page.keyboard.press('ControlOrMeta+k');
  const input = page.getByRole('combobox');
  await expect(input).toBeFocused();
  await input.fill('weekly');
  const first = page.getByRole('option').first();
  await expect(first).toContainText('Weekly');
  await expect(first).toHaveAttribute('aria-selected', 'true');
  await expect(input).toHaveAttribute('aria-activedescendant', (await first.getAttribute('id')) ?? '');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('palette')).toBeHidden();
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(3);
  await expect(page.getByTestId('sheet')).toContainText('How often do you visit the cafe?');
  await expect(page).toHaveURL(/#district-\d+\/question-\d+$/);
});

test('arrow keys move the choice, Esc closes and focus returns', async ({ page }) => {
  await open(page);
  const trigger = page.getByTestId('theme-toggle');
  await trigger.focus();
  await page.keyboard.press('ControlOrMeta+k');
  const input = page.getByRole('combobox');
  await input.fill('a');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('palette')).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(1); // Esc did not also go up a level
});

test('the active option scrolls into view with the arrow keys', async ({ page }) => {
  await open(page);
  await page.keyboard.press('ControlOrMeta+k');
  for (let i = 0; i < 15; i++) await page.keyboard.press('ArrowDown');
  const active = page.locator('[role="option"][aria-selected="true"]');
  await expect(active).toHaveAttribute('id', 'palette-opt-15');
  await expect
    .poll(async () => {
      const list = (await page.getByTestId('palette-list').boundingBox())!;
      const box = (await active.boundingBox())!;
      return box.y >= list.y && box.y + box.height <= list.y + list.height + 1;
    })
    .toBe(true);
});

test('focus is not lost when the action closes the table view', async ({ page }) => {
  await open(page);
  await page.getByTestId('table-toggle').click();
  await page.getByRole('button', { name: 'Back to the city' }).focus(); // inside the view that the action will close
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('weekly');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('table-view')).toBeHidden();
  await expect(page.locator('main')).toBeFocused();
});

test('actions: table view and theme', async ({ page }) => {
  await open(page);
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('table');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('table-view')).toBeVisible();

  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('theme');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('theme-toggle')).toHaveAttribute('data-mode', 'day');

  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('import');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('wizard')).toBeVisible();
});

test('Arabic data: labels use dir=auto, render, and are found by the palette', async ({ page }) => {
  await open(page);
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByTestId('file').setInputFiles(fixture('arabic-club-survey.csv'));
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(wizard).toBeHidden();

  const crumb = page.getByTestId('breadcrumbs').locator('[dir]').first();
  await expect(crumb).toHaveAttribute('dir', 'auto');

  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('كليتك');
  const hit = page.getByRole('option').first();
  await expect(hit).toContainText('ما هي كليتك؟');
  await expect(hit.locator('[dir]').first()).toHaveAttribute('dir', 'auto');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(3);

  const sheet = page.getByTestId('sheet');
  await expect(sheet.locator('h2')).toHaveAttribute('dir', 'auto');
  await expect(sheet.getByTestId('options').locator('span[dir="auto"]').first()).toContainText('الحاسبات');
  const count = sheet.getByTestId('options').locator('span[dir="ltr"]').first();
  await expect(count).toContainText(/\d/);

  await page.getByTestId('table-toggle').click();
  const view = page.getByTestId('table-view');
  await expect(view.locator('caption').first()).toHaveAttribute('dir', 'auto');
  await expect(view.getByRole('rowheader').first()).toHaveAttribute('dir', 'auto');
  await expect(view.getByRole('rowheader').first()).not.toHaveText('');
  const label = view.getByRole('rowheader').first();
  expect(await label.evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');
});
