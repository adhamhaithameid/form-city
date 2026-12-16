import { expect, test } from '@playwright/test';
import { open } from '../e2e/helpers';

test('publish to the real Worker, open the link elsewhere, then take it down', async ({ page, browser }) => {
  await open(page);
  const total = Number((await page.getByTestId('city-summary').textContent())!.match(/(\d+) buildings/)![1]);

  await page.getByTestId('publish').click();
  const dialog = page.getByTestId('publish-dialog');
  await dialog.getByTestId('publish-go').click();
  const link = await dialog.getByTestId('share-link').inputValue();
  expect(link).toMatch(/\/c\/[A-Za-z0-9_-]{22}$/);

  // Another browser profile: no stored key, just the link.
  const viewer = await (await browser.newContext()).newPage();
  await viewer.goto(link);
  await expect(viewer.getByTestId('city-summary')).toContainText(`${total} buildings`);
  await viewer.getByTestId('table-toggle').click();
  // Same exact numbers as the owner: the first count of the first table.
  const ownerCount = await (async () => {
    await page.keyboard.press('Escape');
    await page.getByTestId('table-toggle').click();
    return page.getByTestId('table-view').getByRole('table').first().getByRole('cell').first().textContent();
  })();
  await expect(viewer.getByTestId('table-view').getByRole('table').first().getByRole('cell').first()).toHaveText(ownerCount!);
  await expect(viewer.getByTestId('publish')).toHaveCount(0);

  // Take it down: the link stops working.
  await page.keyboard.press('Escape');
  await page.getByTestId('publish').click();
  await dialog.getByTestId('takedown').click();
  await dialog.getByTestId('confirm-takedown').click();
  await expect(dialog.getByTestId('publish-go')).toBeVisible();
  await viewer.reload();
  await expect(viewer.getByText(/not found/i).first()).toBeVisible();
});

test('the real Worker refuses a wrong edit key', async ({ request }) => {
  const res = await request.put('http://127.0.0.1:8787/api/cities/AAAAAAAAAAAAAAAAAAAAAA', {
    headers: { Authorization: 'Bearer nope', 'Content-Type': 'application/json' },
    data: '{}'
  });
  expect([401, 404]).toContain(res.status());
});
