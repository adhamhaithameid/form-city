import { expect, test, type Page } from '@playwright/test';
import { fromMenu, open, openReplay, skipWithoutWebGL } from './helpers';

/** The test id of the element with the focus, or its tag. */
const focus = (page: Page) => page.evaluate(() => { const e = document.activeElement as HTMLElement | null; return e?.dataset.testid ?? e?.tagName.toLowerCase(); });

test.use({ reducedMotion: 'reduce' });
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  await open(page, '/app#district-1/question-2');
});

test('each panel takes the focus, and gives it back to the button that opened it', async ({ page }) => {
  await page.getByTestId('table-toggle').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => focus(page)).toBe('table-view');
  await page.keyboard.press('Tab');
  // Nothing behind it. (Safari on a Mac skips buttons with Tab, so there the focus can be on the page.)
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="toolbar"], [data-testid="breadcrumbs"], [data-testid="sheet"]'))).toBe(false);
  await page.keyboard.press('Escape');
  await expect.poll(() => focus(page)).toBe('table-toggle');

  for (const [item, panel] of [['report-open', 'report'], ['photo-open', 'photo']] as const) {
    await page.getByTestId('menu-button').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => focus(page)).toBe('import'); // the open menu goes to its first item
    await page.getByTestId(item).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(panel)).toBeVisible();
    await expect.poll(() => page.evaluate((id) => !!document.activeElement?.closest(`[data-testid="${id}"]`), panel)).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => focus(page), panel).toBe('menu-button');
  }
});

test('walking by keyboard: the arrows turn, a reader hears the place, and the way back is where you left', async ({ page }) => {
  await page.getByTestId('mode-walk').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => focus(page)).toBe('explore');
  await expect(page.getByTestId('beside')).toHaveText('You are beside: Which drinks do you order? (select all)');
  const arrow = () => page.getByTestId('minimap').locator('path').getAttribute('transform');
  await expect.poll(arrow).not.toBeNull();
  const turned = async () => Number(/rotate\((.*)\)/.exec((await arrow())!)![1]);
  const before = await turned();
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => Math.abs((await turned()) - before), { timeout: 20_000 }).toBeGreaterThan(10);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Enter'); // into the building in front of you
  await expect(page.getByTestId('beside')).toContainText('Inside:');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('main')).toHaveAttribute('data-camera', 'orbit');
  await expect.poll(() => focus(page)).toBe('mode-walk');
});

test('the keys: a question mark shows them, and the panel of a question closes into the page', async ({ page }) => {
  await page.keyboard.press('?');
  await expect(page.getByTestId('keys')).toContainText('Next or previous question');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('keys')).toHaveCount(0);
  await page.getByTestId('sheet-close').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('sheet')).toHaveCount(0);
  await expect.poll(() => focus(page)).toBe('main');
  await page.keyboard.press('ArrowRight'); // the keys go on from here
  await expect(page.getByTestId('sheet')).toBeVisible();
});

test('the replay takes the focus and gives it back', async ({ page }) => {
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await openReplay(page);
  await expect.poll(() => focus(page)).toBe('timeline');
  await page.getByTestId('timeline-close').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => focus(page)).toBe('replay-open');
});

test('high contrast: a switch and a chosen button still show their state', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can imitate this mode.');
  await page.emulateMedia({ forcedColors: 'active' });
  await fromMenu(page, 'settings-open');
  const paint = (id: string) => page.getByTestId(id).evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.getByTestId('set-alive').uncheck();
  const off = await paint('set-alive');
  await page.getByTestId('set-alive').check();
  await expect.poll(() => paint('set-alive')).not.toBe(off);
});
