import { expect, test, type Page } from '@playwright/test';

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

/**
 * Skip a test that needs a 3D canvas when this browser has no WebGL.
 * Headless Firefox on the Linux CI runner has no WebGL, so the app shows its text fallback there.
 * The fallback has its own test in landing.test.ts. Every other run still draws the city.
 */
export async function skipWithoutWebGL(page: Page) {
  const ok = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  });
  test.skip(!ok, 'This browser has no WebGL here (headless Firefox on Linux CI). The text fallback is tested in landing.test.ts.');
}
