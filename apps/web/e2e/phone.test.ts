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

/** A finger on the 3D view. Playwright can tap but not hold, so the test sends the events that a finger makes. */
const finger = (page: Page, type: string, x: number, y: number) =>
  page.locator('canvas').first().evaluate((el, [t, clientX, clientY]) => el.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, clientX, clientY })), [type, x, y] as const);
const arrow = (page: Page) => page.getByTestId('minimap').locator('path').getAttribute('transform');

test('walking with a thumb: the stick shows, the player moves, and the map takes you to a block', async ({ page }) => {
  await open(page);
  await skipWithoutWebGL(page);
  await page.getByTestId('mode-walk').tap();
  await expect(page.getByTestId('minimap').locator('path')).toBeAttached();
  await expect(page.getByText('Left thumb to move, right thumb to look')).toBeVisible();
  await expect(page.getByTestId('stick')).toBeVisible();
  const before = await arrow(page);
  const y = page.viewportSize()!.height * 0.7;
  await finger(page, 'pointerdown', 90, y);
  await finger(page, 'pointermove', 90, y + 100); // back, away from the building, and far: run
  await expect(page.getByTestId('stick')).toHaveAttribute('data-run', 'true');
  await expect.poll(() => arrow(page), { timeout: 15000 }).not.toBe(before);
  await finger(page, 'pointerup', 90, y + 100);
  await expect(page.getByTestId('stick')).toHaveAttribute('data-held', 'false');
  const walked = await arrow(page);
  await page.getByTestId('minimap').tap({ position: { x: 90, y: 30 } }); // the last block, without a good aim
  await expect.poll(() => arrow(page), { timeout: 15000 }).not.toBe(walked);
  await page.getByTestId('view-city').tap();
  await expect(page.locator('main')).toHaveAttribute('data-camera', 'orbit');
});

test('on its side: an open question does not cover the buttons, and the whole menu can be reached', async ({ page }) => {
  const height = 390;
  await page.setViewportSize({ width: 844, height });
  await open(page, '/app#district-1/question-2');
  await skipWithoutWebGL(page);
  const box = async (id: string) => (await page.getByTestId(id).boundingBox())!;
  await expect(page.getByTestId('dock')).toBeVisible();
  const [dock, sheet] = [await box('dock'), await box('sheet')];
  expect(dock.x).toBeGreaterThanOrEqual(0);
  expect(dock.x + dock.width).toBeLessThanOrEqual(sheet.x);
  await page.getByTestId('menu-button').tap();
  const menu = await box('menu');
  expect(menu.y + menu.height).toBeLessThanOrEqual(height);
  await page.getByTestId('whats-new').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('whats-new')).toBeInViewport({ ratio: 1 });
  expect(await sticksOut(page)).toBeLessThanOrEqual(0);
});

test('Share gives the file to the apps of the phone, and that file opens as a city', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const got = globalThis as unknown as { sent?: Promise<[string, string]> };
    Object.assign(navigator, { canShare: () => true, share: (d: ShareData) => { got.sent = d.files![0]!.text().then((text) => [d.files![0]!.name, text]); return Promise.resolve(); } });
  });
  await page.getByTestId('menu-button').tap();
  await page.getByTestId('share-button').tap();
  await expect(page.getByTestId('share-dialog').locator('ol').getByRole('listitem')).toHaveCount(2);
  await page.getByTestId('share-download').tap();
  const [name, text] = await page.evaluate(() => (globalThis as unknown as { sent: Promise<[string, string]> }).sent);
  expect(name).toBe('Cafe-survey.formcity.txt'); // Chrome on Android shares no unknown kind of file
  await page.getByTestId('share-cancel').tap();
  await page.getByTestId('menu-button').tap();
  await page.getByTestId('import').tap();
  await page.getByTestId('file').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
  await page.getByTestId('next').tap();
  await expect(page.getByTestId('wizard')).toBeHidden();
  await expect(page.locator('main')).toHaveAttribute('data-kept', 'true');
});
