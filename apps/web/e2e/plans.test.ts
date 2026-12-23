import { expect, test, type Page } from '@playwright/test';
import { fromMenu, open } from './helpers';

/**
 * Two builds, two worlds. A build with no public values for the shop shows nothing about money. For the other tests, build
 * with `PUBLIC_POLAR_ORG=org PUBLIC_POLAR_BENEFIT=pro PUBLIC_POLAR_MONTH=https://buy.test/m PUBLIC_POLAR_YEAR=https://buy.test/y
 * PUBLIC_DONATE_URL=https://give.test pnpm build`, and set the same values for this run.
 */
const SELLS = Boolean(process.env.PUBLIC_POLAR_ORG);

test('with no shop, nothing about money shows', async ({ page }) => {
  test.skip(SELLS, 'This build has a shop.');
  await open(page);
  await page.getByTestId('menu-button').click();
  await expect(page.getByTestId('report-open')).toBeVisible();
  await expect(page.getByTestId('plans-open')).toHaveCount(0);
  await expect(page.getByTestId('donate')).toHaveCount(0);
});

const shop = async (page: Page, status = 'granted') => {
  const calls: string[] = [];
  await page.route('https://api.polar.sh/**', (r) => {
    const path = new URL(r.request().url()).pathname.split('/').at(-1)!;
    calls.push(`${path} ${r.request().postData()}`);
    const key = (r.request().postDataJSON() as { key: string }).key;
    if (key !== 'CITY-GOOD') return r.fulfill({ status: 404, json: {} });
    if (path === 'activate') return r.fulfill({ status: 200, json: { id: 'device-1' } });
    if (path === 'deactivate') return r.fulfill({ status: 204 });
    return r.fulfill({ status: 200, json: { status, benefit_id: 'pro', expires_at: null } });
  });
  return calls;
};

test('a key turns Pro on, the logo and the colour go on the report, and the key can leave', async ({ page }) => {
  test.skip(!SELLS, 'This build has no shop.');
  const calls = await shop(page);
  await open(page);
  await fromMenu(page, 'plans-open');
  await expect(page.getByTestId('buy-year')).toHaveAttribute('href', 'https://buy.test/y');
  await page.getByTestId('plans-key').fill('CITY-BAD');
  await page.getByTestId('plans-enter').click();
  await expect(page.getByTestId('plans-error')).toContainText('not known');
  await page.getByTestId('plans-key').fill('CITY-GOOD');
  await page.getByTestId('plans-enter').click();
  await expect(page.getByRole('dialog', { name: 'Your Pro plan' })).toBeVisible();
  await page.getByTestId('brand-logo').setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="green"/></svg>') });
  await expect(page.getByRole('img', { name: 'Your logo' })).toBeVisible();
  await page.getByTestId('brand-color').fill('#aa3300');
  await page.keyboard.press('Escape');
  await page.reload();
  await fromMenu(page, 'report-open');
  await expect(page.getByTestId('report')).not.toContainText('Made with Form City');
  await expect(page.getByTestId('report').locator('header img')).toBeVisible();
  await page.keyboard.press('Escape');
  await fromMenu(page, 'plans-open');
  await page.getByTestId('plans-leave').click();
  await expect(page.getByTestId('buy-month')).toBeVisible();
  expect(calls.map((c) => c.split(' ')[0])).toEqual(['validate', 'validate', 'activate', 'deactivate']);
  for (const c of calls) expect(c).not.toMatch(/cafe|survey/i); // the shop never hears about the data
});
