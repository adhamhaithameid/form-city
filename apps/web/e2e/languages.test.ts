import { expect, test, type Page } from '@playwright/test';
import { LANGUAGES } from '../src/lib/i18n/languages';
import { fromMenu, open, reload } from './helpers';

const choose = (page: Page, language: string) => page.addInitScript((l) => localStorage.setItem('formcity.language', l), language);
/** Controls that are wider than the screen, or whose words are cut. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const seen = [...document.querySelectorAll<HTMLElement>('.fc-bar, .fc-panel, .fc-btn, .fc-tab, .fc-segments, dialog[open]')].filter((e) => e.offsetParent !== null || e.tagName === 'DIALOG');
    return seen.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1 || (e.matches('.fc-btn, .fc-tab') && e.scrollWidth > e.clientWidth + 1)); }).map((e) => `${e.className} ${e.textContent?.trim().slice(0, 40)}`);
  });

test('the reader chooses a language: the words, the direction, and the numbers follow, and the choice stays', async ({ page }) => {
  await open(page);
  await fromMenu(page, 'settings-open');
  await page.getByTestId('language').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByRole('dialog', { name: 'الإعدادات' })).toBeVisible();
  await page.keyboard.press('Escape');
  await reload(page);
  await expect(page.getByTestId('search')).toHaveAccessibleName('بحث'); // a browser with no 3D has it too
  await expect(page.getByTestId('city-summary')).toContainText('الطابق الواحد = ‎4%');
  // The home page is in English, and it runs from the left again.
  await fromMenu(page, 'whats-new');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test.describe('the language of the browser', () => {
  test.use({ locale: 'fr-CA' });
  test('is the first language of the app', async ({ page }) => {
    await open(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.getByTestId('search')).toHaveAccessibleName('Rechercher');
  });
});

test('no language is too long for the screen of a phone', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, '/app#district-1/question-2');
  const bad: Record<string, string[]> = {};
  await fromMenu(page, 'settings-open');
  for (const [id] of LANGUAGES) {
    await page.getByTestId('language').selectOption(id);
    await expect(page.locator('html')).toHaveAttribute('lang', id);
    const list = await tooWide(page);
    if (list.length) bad[id] = list;
  }
  expect(bad).toEqual({});
});

test('a file is read, checked, and built in another language', async ({ page }) => {
  await choose(page, 'ja');
  await open(page);
  await fromMenu(page, 'import');
  await page.getByRole('radio', { name: 'セル' }).or(page.locator('input[value=paste]')).first().check();
  await page.getByTestId('paste').fill('色\t食べ物\n赤\tすし\n青\tすし\n赤\tラーメン');
  await page.getByTestId('next').click();
  await expect(page.getByTestId('columns')).toContainText('色');
  await page.getByTestId('next').click();
  await page.getByTestId('build').click();
  await expect(page.getByTestId('city-summary')).toContainText('1階');
});
