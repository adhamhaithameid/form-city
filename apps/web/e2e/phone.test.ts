import { expect, test, type Page } from '@playwright/test';
import { open, openReplay, skipWithoutWebGL } from './helpers';

// Runs on phone settings only (Pixel 7 with Chrome, iPhone 15 with Safari): touch, a small screen, and a dense display.
const sticksOut = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};

test('the home page opens, fits, and leads to the app', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  expect(await sticksOut(page)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('a pasted table becomes a city, with fingers only', async ({ page }) => {
  const errors = errorsOf(page);
  await open(page);
  await page.getByTestId('menu-button').tap();
  await page.getByTestId('import').tap();
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Name,Drink\nAda,tea\nBo,tea\nCy,latte');
  for (const step of ['next', 'next', 'build']) await wizard.getByTestId(step).tap();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  expect(await sticksOut(page)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('the replay and an open question fit together', async ({ page }) => {
  await open(page);
  await openReplay(page); // the bar at the bottom makes room for an open question, so the replay starts first
  await page.getByRole('slider', { name: /respon/i }).fill('60'); // in progress: it stays
  await page.evaluate(() => (location.hash = '#district-1/question-2'));
  await expect(page.getByTestId('sheet')).toHaveAttribute('data-stop');
  const [line, screen] = [(await page.getByTestId('timeline').boundingBox())!, page.viewportSize()!];
  expect(line.x).toBeGreaterThanOrEqual(0);
  expect(line.x + line.width).toBeLessThanOrEqual(screen.width);
  expect(line.y + line.height).toBeLessThanOrEqual(screen.height);
  expect(await sticksOut(page)).toBeLessThanOrEqual(0);
});

test('the studio shows an asset and its list on one screen', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  const errors = errorsOf(page);
  await page.goto('/studio#model/bench');
  const studio = page.getByTestId('studio');
  await expect(studio).toHaveAttribute('data-asset', 'model/bench');
  for (const part of [page.getByTestId('facts'), page.getByRole('toolbar'), page.getByLabel('Find an asset')]) await expect(part).toBeInViewport({ ratio: 1 });
  expect(await sticksOut(page)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('the sheet follows a finger, stops at three heights, and has a button for the same', async ({ page }) => {
  await open(page, '/app#district-1/question-2');
  const sheet = page.getByTestId('sheet');
  await expect(sheet).toHaveAttribute('data-stop', '1');
  const grab = sheet.locator('.fc-grab');
  const drag = async (by: number) => {
    await grab.hover(); // waits until the sheet has stopped moving
    const b = (await grab.boundingBox())!;
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(x, y + (by * i) / 8);
    await page.waitForTimeout(150);
    await page.mouse.move(x, y + by + 1);
    await page.mouse.up();
  };
  await drag(-300);
  await expect(sheet).toHaveAttribute('data-stop', '2');
  await drag(560);
  await expect(sheet).toHaveAttribute('data-stop', '0');
  await grab.focus();
  await page.keyboard.press('Enter');
  await expect(sheet).toHaveAttribute('data-stop', '1');
});

test('nothing sticks out of the screen, in any state', async ({ page }) => {
  await open(page, '/app');
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await wide()).toBeLessThanOrEqual(0);
  await page.getByTestId('menu-button').click();
  expect(await wide()).toBeLessThanOrEqual(0);
  const menu = (await page.getByTestId('menu').boundingBox())!;
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.getByTestId('settings-open').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  expect(await wide()).toBeLessThanOrEqual(0);
});
