import { expect, test, type Page } from '@playwright/test';
import { open, skipWithoutWebGL } from './helpers';

const frames = async (page: Page) => Number(await page.getByTestId('city-summary').getAttribute('data-frames'));

// A still city must cost no frames: no battery drain, and a free main thread for clicks.
test('an idle page draws no frames', async ({ page }) => {
  await open(page);
  // Wait for the opening to finish: the frame count must stop changing.
  let last = -1;
  await expect
    .poll(async () => {
      const now = await frames(page);
      const still = now === last;
      last = now;
      await page.waitForTimeout(700);
      return still;
    }, { timeout: 15000 })
    .toBe(true);

  const a = await frames(page);
  await page.waitForTimeout(2000);
  const b = await frames(page);
  console.log('IDLE FRAMES in 2 s:', b - a, '(total drawn', b, ')');
  expect(b - a).toBeLessThanOrEqual(1);
});

test('after a camera flight the page goes idle again', async ({ page }) => {
  await open(page, '/app#district-1/question-2');
  await page.waitForTimeout(500);
  let last = -1;
  await expect
    .poll(async () => {
      const now = await frames(page);
      const still = now === last;
      last = now;
      await page.waitForTimeout(700);
      return still;
    }, { timeout: 15000 })
    .toBe(true);
  const a = await frames(page);
  await page.waitForTimeout(1500);
  expect((await frames(page)) - a).toBeLessThanOrEqual(1);
});

// Going idle must not freeze stale pixels: a selection still changes what is drawn.
test('a selection still repaints the towers, then the page goes idle', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  await open(page);
  const settle = async () => {
    let last = -1;
    await expect
      .poll(async () => {
        const now = await frames(page);
        const still = now === last;
        last = now;
        await page.waitForTimeout(500);
        return still;
      }, { timeout: 15000 })
      .toBe(true);
  };
  const shot = () => page.locator('canvas').screenshot();
  await settle();
  const before = await shot();

  await page.goto('/app#district-1/question-1'); // enters one building: the rest fades
  await settle();
  const inside = await shot();
  expect(inside.equals(before)).toBe(false);

  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await settle();
  const after = await shot();
  expect(after.equals(inside)).toBe(false);
});
