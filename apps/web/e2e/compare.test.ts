import { expect, test, type Page } from '@playwright/test';
import { fromMenu, open } from './helpers';

const rows = (n: number, row: string) => Array.from({ length: n }, () => row);
const older = ['Drink,Happy?,Old one', ...rows(30, 'Tea,Yes,a'), ...rows(70, 'Coffee,No,b')].join('\n');
const newer = ['Drink,Happy?,New one', ...rows(60, 'Tea,Yes,a'), ...rows(35, 'Coffee,No,b'), ...rows(5, 'Juice,Yes,b')].join('\n');

async function build(page: Page, text: string) {
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill(text);
  for (const step of ['next', 'next', 'build']) await wizard.getByTestId(step).click();
  await expect(page.locator('main')).toHaveAttribute('data-kept', 'true');
}

test('two surveys: what changed, the marks in the panel, and back', async ({ page }) => {
  await open(page);
  await build(page, older);
  await fromMenu(page, 'compare-open');
  await expect(page.getByTestId('compare-none')).toBeVisible(); // this city alone has nothing to compare with
  await page.keyboard.press('Escape');
  await build(page, newer);

  await fromMenu(page, 'compare-open');
  await page.getByTestId('compare-pick').click();
  const changes = page.getByTestId('changes');
  const coffee = changes.getByRole('button', { name: /Coffee/ });
  await expect(coffee).toContainText('70% before, 35% now');
  await expect(changes).not.toContainText('Juice'); // 5 people are too few
  const dialog = page.getByTestId('compare-surveys');
  await expect(dialog).toContainText('New one');
  await expect(dialog).toContainText('Old one');

  await coffee.click(); // opens the question
  const sheet = page.getByTestId('sheet');
  await expect(sheet.getByTestId('was').filter({ hasText: '30% before. Clearly higher now.' })).toHaveCount(1);
  await expect(sheet.getByTestId('was').filter({ hasText: '0% before. About the same.' })).toHaveCount(1);
  await page.evaluate(() => (location.hash = '#district-1/question-3'));
  await expect(sheet.getByTestId('not-compared')).toBeVisible();

  await page.getByTestId('compared').getByRole('button', { name: 'Stop comparing' }).click();
  await expect(page.getByTestId('compared')).toHaveCount(0);
  await expect(sheet.getByTestId('was')).toHaveCount(0);
});
