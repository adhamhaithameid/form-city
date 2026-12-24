import { expect, test } from '@playwright/test';
import { fromMenu, open } from './helpers';

test('Settings leads to a report of a problem, and nothing is sent before the person goes on to GitHub', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => new URL(r.url()).hostname.endsWith('github.com') && outside.push(r.url()));
  await open(page);
  await fromMenu(page, 'settings-open');
  await page.getByTestId('report-problem').click();
  const dialog = page.getByTestId('problem');
  await expect(dialog.getByTestId('problem-report')).toContainText('Form City');
  await dialog.getByTestId('problem-words').fill('The river is on the road');
  const link = new URL((await dialog.getByTestId('problem-go').getAttribute('href'))!);
  expect(link.hostname).toBe('github.com');
  expect(link.searchParams.get('title')).toBe('The river is on the road');
  expect(link.searchParams.get('report')).not.toContain('Cafe survey');
  expect(outside).toEqual([]);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});
