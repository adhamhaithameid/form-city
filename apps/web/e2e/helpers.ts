import { expect, type Page } from '@playwright/test';

/** Open a page and wait until it has hydrated, so the first click has a handler. */
export async function open(page: Page, path = '/app') {
  await page.goto(path);
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached();
}

/** Wait until the city has stopped drawing frames: the opening and any camera flight are over. */
export async function waitForIdleCity(page: Page) {
  const frames = async () => Number(await page.getByTestId('city-summary').getAttribute('data-frames'));
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await frames();
        const still = now > 0 && now === last;
        last = now;
        await page.waitForTimeout(500);
        return still;
      },
      { timeout: 20000 }
    )
    .toBe(true);
}
