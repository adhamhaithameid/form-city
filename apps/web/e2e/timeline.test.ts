import { expect, test, type Page } from '@playwright/test';
import { fromMenu, openReplay, open, skipWithoutWebGL } from './helpers';

const frames = async (page: Page) => Number(await page.getByTestId('city-summary').getAttribute('data-frames'));
const slider = (page: Page) => page.getByTestId('timeline-slider');
const label = (page: Page) => page.getByTestId('timeline-label');

const floors = async (page: Page) => Number(await page.getByTestId('city-summary').getAttribute('data-floors'));

async function settle(page: Page) {
  let last = -1;
  await expect
    .poll(async () => {
      const now = await frames(page);
      const still = now === last;
      last = now;
      await page.waitForTimeout(500);
      return still;
    }, { timeout: 30000 })
    .toBe(true);
}

test('the sample has a replay that starts at the full city, and closing it shows every response again', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('timeline')).toHaveCount(0); // it waits behind its button
  await openReplay(page);
  await expect(label(page)).toContainText('120 of 120 responses');
  await expect(label(page)).toContainText('2026-11-02');
  const total = await floors(page);
  await slider(page).fill('10');
  await expect.poll(() => floors(page)).toBeLessThan(total);
  await page.getByTestId('timeline-close').click();
  await expect.poll(() => floors(page)).toBe(total);
});

test('the slider grows the city by response, and the legend stays', async ({ page }) => {
  await open(page);
  await openReplay(page);
  await settle(page);
  const legend = await page.getByTestId('legend').textContent();
  const total = await floors(page);
  expect(total).toBeGreaterThan(0);

  await slider(page).fill('0');
  await expect(label(page)).toContainText('0 of 120 responses');
  await expect(label(page)).toContainText('Before the first response');
  await expect.poll(() => floors(page)).toBe(0);
  await settle(page);

  let last = 0;
  for (const step of ['20', '60', '100']) {
    await slider(page).fill(step);
    await expect(label(page)).toContainText(`${step} of 120 responses`);
    await expect.poll(() => floors(page)).toBeGreaterThan(last); // a city only grows
    last = await floors(page);
    expect(last).toBeLessThanOrEqual(total);
  }
  expect(await page.getByTestId('legend').textContent()).toBe(legend);

  await slider(page).fill('120');
  await expect.poll(() => floors(page)).toBe(total);
  await settle(page);
});

test('play draws frames, pause goes idle again', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  await open(page);
  await openReplay(page);
  await settle(page);
  await slider(page).fill('0');
  await settle(page);

  const play = page.getByTestId('timeline-play');
  await play.click();
  await expect(play).toHaveAccessibleName('Pause');
  await expect(label(page)).not.toContainText('0 of 120 responses');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);

  await play.click();
  await expect(play).toHaveAccessibleName('Play');
  await settle(page);
  const a = await frames(page);
  const shown = await label(page).textContent();
  await page.waitForTimeout(2000);
  expect((await frames(page)) - a).toBeLessThanOrEqual(1);
  expect(await label(page).textContent()).toBe(shown);
});

test('with reduced motion there is no autoplay, and the slider still jumps', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await open(page);
  await openReplay(page);
  await expect(page.getByTestId('timeline-play')).toHaveCount(0);
  await slider(page).fill('30');
  await expect(label(page)).toContainText('30 of 120 responses');
});

test('arrow keys on the slider move one response, not the camera selection', async ({ page }) => {
  await open(page);
  await openReplay(page);
  await slider(page).fill('50');
  await slider(page).press('ArrowRight');
  await expect(label(page)).toContainText('51 of 120 responses');
  await page.waitForTimeout(400); // the address follows a selection after 120 ms
  expect(new URL(page.url()).hash).toBe('');
});

test('Escape on the slider still climbs out of a building', async ({ page }) => {
  await open(page, '/#district-1/question-1');
  await openReplay(page);
  await slider(page).focus();
  await page.keyboard.press('Escape');
  await expect.poll(() => new URL(page.url()).hash).toBe('#district-1');
});

test('a table with no timestamp column has no timeline', async ({ page }) => {
  await open(page);
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Name,Drink\nAda,tea\nBo,tea\nCy,latte');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await expect(page.getByTestId('replay-open')).toHaveCount(0);
});

test('a pasted table with timestamps reports rows it cannot read', async ({ page }) => {
  await open(page);
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Timestamp,Drink\n2026-03-01 10:00,tea\n2026-03-02 10:00,tea\nsoon,latte\n2026-03-03 10:00,latte');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await openReplay(page);
  await expect(label(page)).toContainText('3 of 3 responses');
  await expect(page.getByTestId('timeline-unparsed')).toContainText('1 response has no readable time');
});

test('a timestamp column with no readable time shows the notice and no slider', async ({ page }) => {
  await open(page);
  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Timestamp,Drink\nsoon,tea\nlater,tea\nnever,latte');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await openReplay(page);
  await expect(page.getByTestId('timeline-unparsed')).toContainText('3 responses have no readable time');
  await expect(page.getByTestId('timeline-unparsed')).toContainText('28.02.2026 10:00');
  await expect(slider(page)).toHaveCount(0);
});
