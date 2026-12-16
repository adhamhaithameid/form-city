import { expect, type Page } from '@playwright/test';

/** Open a page and wait until it has hydrated, so the first click has a handler. */
export async function open(page: Page, path = '/app') {
  await page.goto(path);
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached();
}
