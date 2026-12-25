import { expect, test, type Page } from '@playwright/test';
import { fromMenu, open, reload, skipWithoutGraphicsCard, skipWithoutWebGL, waitForIdleCity } from './helpers';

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
  await expect(page.getByTestId('mode-walk')).toHaveAttribute('aria-pressed', 'true'); // the four ways stay on the screen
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

for (const mode of ['bird', 'car'] as const)
  test(`${mode}: it starts, moves, and leaves with no errors`, async ({ page }) => {
    const errors = await ready(page);
    await page.getByTestId(`mode-${mode}`).click();
    await expect(page.getByTestId('explore')).toHaveAttribute('data-mode', mode);
    await expect(page.getByTestId('minimap').locator('path')).toBeVisible({ timeout: 20000 });
    const from = await place(page);
    await page.keyboard.down('w');
    await expect.poll(async () => { const p = await place(page); return Math.hypot(p.x - from.x, p.z - from.z); }, { timeout: 20000 }).toBeGreaterThan(1);
    await page.keyboard.up('w');
    await page.keyboard.press('v');
    await page.getByTestId('view-city').click();
    await expect(page.locator('main')).toHaveAttribute('data-camera', 'orbit');
    expect(errors).toEqual([]);
  });

test('over the city: W travels, Space goes up, and the arrows still go to the questions', async ({ page }) => {
  await ready(page);
  await waitForIdleCity(page);
  const picture = () => page.locator('canvas').first().screenshot();
  for (const key of ['w', ' ']) {
    const before = await picture();
    await page.keyboard.down(key);
    await page.waitForTimeout(600);
    await page.keyboard.up(key);
    await waitForIdleCity(page);
    expect((await picture()).equals(before)).toBe(false);
  }
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('sheet')).toBeVisible();
});

test('inside: you enter from the sheet, and Escape goes out one step at a time', async ({ page }) => {
  const errors = await ready(page, '/app#district-1/question-2');
  await page.getByTestId('enter-building').click();
  await expect(page.getByTestId('explore')).not.toHaveAttribute('data-inside', '');
  await expect(page.getByTestId('go-outside')).toHaveText('Go outside');
  // The lift: the lobby, and then one floor for each answer.
  const lift = page.getByTestId('lift');
  await expect(lift).toHaveAttribute('data-level', '0');
  await page.keyboard.press('PageUp');
  await expect(lift).toHaveAttribute('data-level', '1');
  await expect(lift.locator('[aria-current]')).toContainText('Hot chocolate');
  await expect(page.getByTestId('beside')).toContainText('43.3%');
  await lift.getByRole('button', { name: /Lobby/ }).click();
  await expect(lift).toHaveAttribute('data-level', '0');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('explore')).toHaveAttribute('data-inside', '');
  await expect(page.getByTestId('go-inside')).toBeVisible({ timeout: 20000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('main')).toHaveAttribute('data-camera', 'orbit');
  expect(errors).toEqual([]);
});

test('your car: it comes when you call it, you get in and out, and the building beside you has a door', async ({ page }) => {
  const errors = await ready(page, '/app#district-1/question-2');
  await page.emulateMedia({ reducedMotion: 'reduce' }); // it is there at once
  await page.getByTestId('mode-car').click();
  const main = page.locator('main');
  const ride = page.getByTestId('ride');
  await expect(page.getByTestId('ride-status')).toContainText('Your car is', { timeout: 20000 });
  // You begin on the square and look at the street, so the car is straight ahead.
  await page.keyboard.down('KeyW');
  await expect(ride).toHaveText(/Get in/, { timeout: 30000 });
  await page.keyboard.up('KeyW');
  await page.keyboard.press('g');
  await expect(ride).toHaveText(/Get out/, { timeout: 20000 });
  await expect(page.getByTestId('speak')).toBeVisible();
  await expect(main).toHaveAttribute('data-camera', 'car');
  await page.keyboard.press('g');
  await expect(main).toHaveAttribute('data-camera', 'walk', { timeout: 20000 });
  await expect(page.getByTestId('go-inside')).toBeVisible({ timeout: 20000 });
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

test('compare has one table with the numbers of both questions', async ({ page }) => {
  await open(page, '/app#district-1/question-2');
  await page.getByTestId('compare').selectOption({ label: 'How often do you visit the cafe?' });
  const both = page.getByTestId('compare-table');
  await both.locator('summary').click();
  await expect(both.getByRole('rowheader', { name: 'Hot chocolate' })).toBeVisible();
  await expect(both.getByRole('rowheader', { name: 'Weekly' })).toBeVisible();
  await expect(both.getByRole('row', { name: /Hot chocolate/ })).toContainText('43.3%');
});

test('weather and looks change the picture, and never a number', async ({ page }) => {
  const errors = await ready(page);
  await waitForIdleCity(page);
  const floors = () => page.getByTestId('city-summary').getAttribute('data-floors');
  const before = await floors();
  const seen = [await page.locator('canvas').screenshot()];
  await fromMenu(page, 'settings-open');
  const dialog = page.getByTestId('settings');
  for (const pick of [() => dialog.getByRole('radio', { name: 'Snow' }).check(), () => dialog.getByRole('radio', { name: 'Rain' }).check(), () => dialog.getByTestId('look-print').click()]) {
    await pick();
    await waitForIdleCity(page);
    seen.push(await page.locator('canvas').screenshot());
    expect(await floors()).toBe(before);
  }
  expect(new Set(seen.map((s) => s.toString('base64'))).size).toBe(seen.length);
  expect(errors).toEqual([]);
});

test('the flat map shows the same questions, opens one, and goes back to 3D', async ({ page }) => {
  await ready(page);
  await fromMenu(page, 'settings-open');
  await page.getByTestId('set-flat').check();
  await page.keyboard.press('Escape');
  const map = page.getByTestId('flat-map');
  await expect(map.getByRole('button')).toHaveCount(7);
  await expect(page.locator('canvas')).toHaveCount(0);
  await map.getByRole('button', { name: /Which drinks/ }).click();
  await expect(page.getByTestId('lead')).toContainText('Hot chocolate leads');
  await page.keyboard.press('Escape');
  await fromMenu(page, 'settings-open');
  await page.getByTestId('set-flat').uncheck();
  await expect(page.locator('canvas')).toBeVisible();
});

test('save video: a film of the city goes into a file', async ({ page }) => {
  await ready(page);
  await fromMenu(page, 'photo-open');
  const button = page.getByTestId('film-save');
  test.skip((await button.count()) === 0, 'This browser cannot record a canvas.');
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), button.click()]);
  expect(file.suggestedFilename()).toMatch(/^Cafe-survey\.(mp4|webm)$/);
  const size = await file.createReadStream().then(async (s) => { let n = 0; for await (const c of s) n += (c as Buffer).length; return n; });
  expect(size).toBeGreaterThan(50_000);
  await expect(page.getByTestId('photo-save')).toBeVisible();
});

test('a picture of one question: 1080 by 1350, and the view of the person stays', async ({ page }) => {
  await open(page, '/app#district-1/question-2');
  await skipWithoutWebGL(page);
  await waitForIdleCity(page);
  const size = () => page.locator('canvas').first().evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  const before = await size();
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByTestId('question-picture').click()]);
  expect(file.suggestedFilename()).toBe('Which-drinks-do-you-order-select-all.png');
  const png = await file.createReadStream().then(async (s) => { const parts: Buffer[] = []; for await (const c of s) parts.push(c as Buffer); return Buffer.concat(parts); });
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
  expect(png.length).toBeGreaterThan(200_000); // a city, and not one colour
  await waitForIdleCity(page);
  expect(await size()).toEqual(before);
});

test('the app knows whether the computer has a graphics card, in each browser', async ({ page }) => {
  await open(page);
  await skipWithoutWebGL(page);
  // CI computers have none. Your own computer has one, and E2E_SOFTWARE turns it off for Chromium.
  const none = !!process.env.CI || (!!process.env.E2E_SOFTWARE && test.info().project.name === 'chromium');
  await expect(page.locator('main')).toHaveAttribute('data-weak', String(none));
});

test('the city moves by default, and the switch stops it', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  await skipWithoutGraphicsCard(page);
  await page.goto('/app');
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached({ timeout: 30000 });
  // The page gives its frames and its own clock together: on a busy computer a wait of 3 seconds takes longer.
  const frames = () => page.getByTestId('city-summary').evaluate((el) => ({ n: Number(el.dataset.frames), at: performance.now() / 1000 }));
  await expect(page.getByTestId('loader')).toHaveAttribute('data-done', 'true', { timeout: 30000 });
  await page.waitForTimeout(6500); // after 5 seconds with no touch, the city moves calmly (ADR-0021)
  const a = await frames();
  await page.waitForTimeout(3000);
  const b = await frames();
  const drawn = b.n - a.n;
  // WebKit hides the name of the renderer, so the check above cannot see that a CI computer has no graphics card. The app
  // measures it. The city stands still there (ADR-0010).
  if ((await page.locator('main').getAttribute('data-weak')) === 'false') expect(drawn).toBeGreaterThan(10);
  expect(drawn / (b.at - a.at)).toBeLessThan(36); // about 30 each second
  await fromMenu(page, 'settings-open');
  await page.getByTestId('set-alive').uncheck();
  await page.keyboard.press('Escape');
  await waitForIdleCity(page);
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
  await expect(page.locator('main')).toHaveAttribute('data-kept', 'true');
  await reload(page);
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
    await expect(page.locator('main')).toHaveAttribute('data-kept', 'true');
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
  await page.keyboard.press('m');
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
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 560, height: 320 }); // it looks for errors, not for beauty: a small picture is enough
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
  await expect(page).toHaveURL(/#.*tree/); // the address follows a moment later
  await page.getByRole('button', { name: /Only the picture/ }).click();
  await expect(studio.getByRole('navigation')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(studio.getByRole('navigation')).toBeVisible();
});

test('graphics: the best picture has shade in the corners, and the simple one does not', async ({ page }) => {
  const errors = await ready(page);
  await skipWithoutGraphicsCard(page);
  await waitForIdleCity(page);
  const wrong: string[] = [];
  page.on('console', (m) => /GL_INVALID|THREE\.|shader/i.test(m.text()) && wrong.push(m.text()));
  /** The mean brightness of the middle of the city. */
  const light = () =>
    page.locator('canvas').first().screenshot().then((png) =>
      page.evaluate(async (src) => {
        const img = await createImageBitmap(await (await fetch(src)).blob());
        const c = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
        c.drawImage(img, 0, 0);
        const { data } = c.getImageData(img.width * 0.3, img.height * 0.3, img.width * 0.4, img.height * 0.35);
        return data.reduce((n, v, i) => (i % 4 === 3 ? n : n + v), 0) / (data.length * 0.75);
      }, `data:image/png;base64,${png.toString('base64')}`)
    );
  const set = async (value: string) => {
    await fromMenu(page, 'settings-open');
    await page.locator(`input[name=graphics][value=${value}]`).check({ force: true });
    await page.keyboard.press('Escape');
    await waitForIdleCity(page);
  };
  await set('simple');
  const plain = await light();
  await set('full');
  const rich = await light();
  expect(plain).toBeGreaterThan(20); // both draw a city, and not a black picture
  expect(rich).toBeGreaterThan(20);
  // With no graphics card the app never uses the passes (ADR-0014), so both pictures must be the same. CI tests this in WebKit.
  if ((await page.locator('main').getAttribute('data-weak')) === 'true') expect(Math.abs(rich - plain)).toBeLessThan(0.1);
  else expect(Math.abs(rich - plain)).toBeGreaterThan(0.5);
  expect([...errors, ...wrong]).toEqual([]);
});

test('sound: it starts with one click, the voices follow the place, and it stops', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __sound: { open: number; voices: number; state: () => string } };
    const all: AudioContext[] = [];
    w.__sound = { open: 0, voices: 0, state: () => all[0]?.state ?? 'none' };
    const Real = window.AudioContext;
    window.AudioContext = class extends Real { constructor() { super(); all.push(this); w.__sound.open++; } };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a: [number?, number?, number?]) { w.__sound.voices++; return start.apply(this, a); };
  });
  const errors = await ready(page);
  const sound = () => page.evaluate(() => { const s = (window as unknown as { __sound: { open: number; voices: number; state: () => string } }).__sound; return { open: s.open, voices: s.voices, state: s.state() }; });
  expect(await sound()).toEqual({ open: 0, voices: 0, state: 'none' }); // silent until the reader asks for it
  await page.getByTestId('sound-toggle').click();
  await expect(page.getByTestId('sound-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await sound()).voices, { timeout: 20000 }).toBeGreaterThan(1);
  const above = (await sound()).voices;
  await page.getByTestId('mode-walk').click();
  await expect.poll(async () => (await sound()).voices, { timeout: 20000 }).toBeGreaterThan(above + 2); // the street has voices of its own
  await page.getByTestId('explore-sound').click();
  await expect.poll(async () => (await sound()).state, { timeout: 10000 }).toBe('suspended');
  expect(errors).toEqual([]);
});
