import { expect, test, type Page } from '@playwright/test';
import { fromMenu, open, skipWithoutWebGL, waitForIdleCity } from './helpers';

/** Where the player is, from the arrow on the small map. */
const place = async (page: Page) => {
  const t = await page.getByTestId('minimap').locator('path').getAttribute('transform');
  const [x, z] = (t ?? '').match(/-?\d+(\.\d+)?/g)!.map(Number);
  return { x: x!, z: z! };
};
const ready = async (page: Page, path = '/app') => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await open(page, path);
  return errors;
};

test('walk: the keys move you, Escape brings the city back, and the page goes idle again', async ({ page }) => {
  const errors = await ready(page, '/app#district-1/question-2');
  await page.getByTestId('sheet-close').click();
  await page.getByTestId('mode-walk').click();
  await expect(page.getByTestId('explore')).toHaveAttribute('data-mode', 'walk');
  await expect(page.getByTestId('dock')).toHaveCount(0);
  const from = await place(page);
  await page.keyboard.down('w');
  await expect.poll(async () => { const p = await place(page); return Math.hypot(p.x - from.x, p.z - from.z); }, { timeout: 20000 }).toBeGreaterThan(1);
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  await expect(page.locator('main')).toHaveAttribute('data-camera', 'orbit');
  await expect(page.getByTestId('dock')).toBeVisible();
  await waitForIdleCity(page);
  expect(errors).toEqual([]);
});

for (const mode of ['drone', 'bird', 'car', 'bike'] as const)
  test(`${mode}: it starts, moves, and leaves with no errors`, async ({ page }) => {
    const errors = await ready(page);
    await page.getByTestId('ways-button').click();
    await page.getByTestId(`mode-${mode}`).click();
    await expect(page.getByTestId('explore')).toHaveAttribute('data-mode', mode);
    await expect(page.getByTestId('minimap').locator('path')).toBeVisible({ timeout: 20000 });
    const from = await place(page);
    await page.keyboard.down('w');
    await expect.poll(async () => { const p = await place(page); return Math.hypot(p.x - from.x, p.z - from.z); }, { timeout: 20000 }).toBeGreaterThan(1);
    await page.keyboard.up('w');
    await page.keyboard.press('v');
    await page.getByTestId('explore-exit').click();
    await expect(page.locator('main')).toHaveAttribute('data-camera', 'orbit');
    expect(errors).toEqual([]);
  });

test('inside: you enter from the sheet, and Escape goes out one step at a time', async ({ page }) => {
  const errors = await ready(page, '/app#district-1/question-2');
  await page.getByTestId('enter-building').click();
  await expect(page.getByTestId('explore')).not.toHaveAttribute('data-inside', '');
  await expect(page.getByTestId('explore-exit')).toHaveText('Go outside');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('explore')).toHaveAttribute('data-inside', '');
  await expect(page.getByTestId('go-inside')).toBeVisible({ timeout: 20000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('main')).toHaveAttribute('data-camera', 'orbit');
  expect(errors).toEqual([]);
});

test('a bar in the sheet and its answer in the city point at each other', async ({ page }) => {
  await ready(page, '/app#district-1/question-2');
  await waitForIdleCity(page);
  const before = await page.locator('canvas').screenshot();
  await page.getByTestId('options').getByRole('button').first().hover();
  await expect(page.locator('.fc-bar-on')).toHaveCount(1);
  await waitForIdleCity(page);
  expect((await page.locator('canvas').screenshot()).equals(before)).toBe(false); // the outline shows
});

test('compare shows a second question on the same scale', async ({ page }) => {
  await open(page, '/app#district-1/question-2');
  await page.getByTestId('compare').selectOption({ label: 'How often do you visit the cafe?' });
  const second = page.getByTestId('comparison');
  await expect(second).toContainText('How often do you visit the cafe?');
  await expect(second.getByTestId('options').locator('li').first()).toContainText(/\d+ · \d+/);
});

test('settings: count mode changes the legend and survives a reload of a saved city', async ({ page }) => {
  await open(page);
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Name,Drink\nAda,tea\nBo,tea\nCy,latte');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await fromMenu(page, 'settings-open');
  await page.getByTestId('settings').getByRole('radio', { name: /^Count/ }).check();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('legend')).toContainText('1 floor = 1 answer');
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved');
  await page.reload();
  await expect(page.getByTestId('legend')).toContainText('1 floor = 1 answer', { timeout: 20000 });
});

test('my cities: an import never replaces another city, and a delete can be undone', async ({ page }) => {
  await open(page);
  for (const drink of ['tea', 'cocoa']) {
    await fromMenu(page, 'import');
    const wizard = page.getByTestId('wizard');
    await wizard.getByLabel('Paste cells').check();
    await wizard.getByTestId('paste').fill(`Name,Drink\nAda,${drink}\nBo,${drink}\nCy,latte`);
    await wizard.getByTestId('next').click();
    await wizard.getByTestId('next').click();
    await wizard.getByTestId('build').click();
    await expect(wizard).toBeHidden();
    await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved');
  }
  await fromMenu(page, 'library-open');
  const items = page.getByTestId('library-item');
  await expect(items).toHaveCount(2);
  await items.first().getByRole('button', { name: 'Rename' }).click();
  await page.getByLabel('New name').fill('Cocoa club');
  await page.keyboard.press('Enter');
  await expect(items.first()).toContainText('Cocoa club');
  await items.nth(1).getByRole('button', { name: 'Delete' }).click();
  await expect(items).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(items).toHaveCount(2);
  await items.nth(1).getByRole('button').first().click(); // open the older one
  await expect(page.getByTestId('library')).toBeHidden();
  await page.getByTestId('table-toggle').click();
  await expect(page.getByTestId('table-view')).toContainText('tea');
  await expect(page.getByTestId('table-view')).not.toContainText('cocoa');
});

test('present: the keys go through the questions, with the top answer', async ({ page }) => {
  await ready(page);
  await fromMenu(page, 'present-open');
  await page.getByTestId('present-start').click();
  const card = page.getByTestId('presenting');
  await expect(card).toContainText('How often do you visit the cafe?');
  await expect(card).toContainText('Weekly, 37%');
  await page.keyboard.press('ArrowRight');
  await expect(card).toContainText('Hot chocolate, 43%');
  await expect(card).toContainText('2/7');
  await expect(page.getByTestId('menu-button')).toHaveCount(0); // only the city and the card
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu-button')).toBeVisible();
});

test('save image: a PNG with the picture and a strip for the scale', async ({ page }) => {
  await ready(page);
  await waitForIdleCity(page);
  await fromMenu(page, 'photo-open');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('photo-save').click()]);
  expect(file.suggestedFilename()).toBe('Cafe-survey.png');
  const size = await file.createReadStream().then(async (s) => { let n = 0; for await (const c of s) n += (c as Buffer).length; return n; });
  expect(size).toBeGreaterThan(200_000);
});

test('map and city views, and the zoom keys, change the picture', async ({ page }) => {
  await ready(page);
  await waitForIdleCity(page);
  const shots = [await page.locator('canvas').screenshot()];
  await page.getByTestId('view-top').click();
  await waitForIdleCity(page);
  shots.push(await page.locator('canvas').screenshot());
  await page.getByTestId('view-city').click();
  await waitForIdleCity(page);
  await page.keyboard.press('+');
  await waitForIdleCity(page);
  shots.push(await page.locator('canvas').screenshot());
  expect(shots[1]!.equals(shots[0]!)).toBe(false);
  expect(shots[2]!.equals(shots[0]!)).toBe(false);
});

test('studio: every asset draws with no errors, one at a time', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await skipWithoutWebGL(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && /THREE|shader|WebGL/i.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.goto('/studio');
  const studio = page.getByTestId('studio');
  await expect(studio).toHaveAttribute('data-hydrated', 'true');
  const total = await studio.getByRole('navigation').getByRole('button').count();
  expect(total).toBeGreaterThan(100);
  await page.keyboard.press('n'); // night: the harder light
  const seen = new Set<string>();
  for (let i = 0; i < total; i++) {
    seen.add((await studio.getAttribute('data-asset'))!);
    await expect(page.getByTestId('facts')).not.toHaveText(/^0 triangles/);
    await page.keyboard.press('ArrowDown');
  }
  expect(seen.size).toBe(total);
  expect(errors.filter((e) => !/GPU stall|software/i.test(e))).toEqual([]);
});

test('studio: search, a link to one asset, and only the picture', async ({ page }) => {
  await page.goto('/studio#model/bench');
  const studio = page.getByTestId('studio');
  await expect(studio).toHaveAttribute('data-asset', 'model/bench');
  await page.getByLabel('Find an asset').fill('no such thing');
  await expect(studio).toContainText('Nothing matches.');
  await page.getByLabel('Find an asset').fill('tree');
  await studio.getByRole('navigation').getByRole('button').first().click();
  await expect(studio).toHaveAttribute('data-asset', /tree/);
  expect(decodeURIComponent(new URL(page.url()).hash)).toMatch(/tree/);
  await page.getByRole('button', { name: /Only the picture/ }).click();
  await expect(studio.getByRole('navigation')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(studio.getByRole('navigation')).toBeVisible();
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('the sheet follows a finger, stops at three heights, and has a button for the same', async ({ page }) => {
    await open(page, '/app#district-1/question-2');
    const sheet = page.getByTestId('sheet');
    await expect(sheet).toHaveAttribute('data-stop', '1');
    const grab = sheet.locator('.fc-grab');
    const drag = async (by: number) => {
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
    expect(menu.x + menu.width).toBeLessThanOrEqual(390);
    await page.getByTestId('settings-open').click();
    await expect(page.getByTestId('settings')).toBeVisible();
    expect(await wide()).toBeLessThanOrEqual(0);
  });
});
