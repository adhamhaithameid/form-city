import { expect, test, type Page } from '@playwright/test';
import { fromMenu, open, skipWithoutWebGL } from './helpers';

const LONG = 'Which of these drinks do you order most often when you visit the cafe with friends on a weekday evening after your last lecture, and which one would you recommend to a new student who visits for the first time?';

/** Share of the screen where the city shows and takes the pointer, from a 10 px grid. */
const cityShare = (page: Page) =>
  page.evaluate(() => {
    let free = 0;
    let all = 0;
    for (let y = 5; y < innerHeight; y += 10)
      for (let x = 5; x < innerWidth; x += 10) {
        all++;
        if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') free++;
      }
    return free / all;
  });

test('phone: an open building leaves at least 40 percent of the screen to the city', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/app#district-1/question-2');
  await skipWithoutWebGL(page);
  await expect(page.getByTestId('options')).toBeVisible();
  expect(await cityShare(page)).toBeGreaterThanOrEqual(0.4);

  // The results stay reachable, and the full controls come back one level up.
  await expect(page.getByTestId('table-toggle')).toBeVisible();
  await expect(page.getByTestId('dock')).toBeHidden();
  await page.getByTestId('sheet-close').click();
  await expect(page.getByTestId('dock')).toBeVisible();
  expect(await cityShare(page)).toBeGreaterThanOrEqual(0.7);
});

test('phone: a replay in progress keeps its slider when a building opens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/app');
  await page.getByTestId('replay-open').click();
  await page.getByTestId('timeline-slider').fill('40');
  await page.evaluate(() => (location.hash = '#district-1/question-2'));
  await expect(page.getByTestId('options')).toBeVisible();
  // The numbers are partial, so the control that explains them must stay.
  await expect(page.getByTestId('timeline-label')).toContainText('40 of 120');
  await expect(page.getByTestId('timeline-slider')).toBeVisible();
});

for (const width of [768, 1024, 1280, 1440, 1920]) {
  test(`toolbar and detail sheet do not overlap at ${width} px with a long question`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/app');
    await fromMenu(page, 'import');
    const wizard = page.getByTestId('wizard');
    await wizard.getByLabel('Paste cells').check();
    await wizard.getByTestId('paste').fill(`"${LONG}",City\nTea,Cairo\nLatte,Giza\nTea,Cairo\nLatte,Cairo`);
    await wizard.getByTestId('next').click();
    await wizard.getByTestId('next').click();
    await wizard.getByTestId('build').click();
    await expect(wizard).toBeHidden();
    await page.evaluate(() => (location.hash = '#district-1/question-1'));
    await expect(page.getByTestId('sheet').locator('h2')).toHaveText(LONG);

    const sheet = (await page.getByTestId('sheet').boundingBox())!;
    // Without WebGL there is no camera, so there is no camera bar (headless Firefox on Linux CI).
    const dock = (await page.getByTestId('no-3d').count()) ? [] : ['dock'];
    for (const id of ['breadcrumbs', 'search', 'table-toggle', 'theme-toggle', 'menu-button', ...dock]) {
      const b = (await page.getByTestId(id).boundingBox())!;
      const apart = b.x + b.width <= sheet.x || b.y + b.height <= sheet.y || b.y >= sheet.y + sheet.height;
      expect(apart, `${id} is clear of the sheet`).toBe(true);
    }
  });
}

test('an arrow key selects the first building from the city', async ({ page }) => {
  await open(page, '/app');
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#district-1\/question-1$/);
});
