import { open, skipWithoutWebGL } from './helpers';
import { expect, test, type Page } from '@playwright/test';

/** Hover over a grid of points until the tooltip shows: that point is on a tower. */
async function findTower(page: Page): Promise<{ x: number; y: number }> {
  const tip = page.getByTestId('tooltip');
  for (let y = 120; y < 700; y += 24) {
    for (let x = 200; x < 1100; x += 24) {
      await page.mouse.move(x, y);
      if (await tip.isVisible()) return { x, y };
    }
  }
  throw new Error('No tower found under the pointer');
}

test('explorer: hover, click to enter, Esc to go up, URL hash, arrow keys', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await open(page, '/app');
  await expect(page.locator('canvas')).toBeVisible();
  const crumbs = page.getByTestId('breadcrumbs').locator('li');
  await expect(crumbs).toHaveCount(1);
  await expect(page.getByTestId('sheet')).toHaveCount(0); // nothing is open, so nothing covers the city

  // Hover shows exact numbers.
  const at = await findTower(page);
  await expect(page.getByTestId('tooltip')).toContainText(/\d+ \(\d+(\.\d)?%\)/);

  // Click enters the building.
  await page.mouse.click(at.x, at.y);
  await expect(crumbs).toHaveCount(3);
  await expect(page).toHaveURL(/#district-\d+\/question-\d+$/);
  const options = page.getByTestId('options').locator('li');
  expect(await options.count()).toBeGreaterThan(1);
  const title = await page.getByTestId('sheet').locator('h2').innerText();

  // Arrow keys move to the next building.
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('sheet').locator('h2')).not.toHaveText(title);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('sheet').locator('h2')).toHaveText(title);

  // Let the camera finish its flight, then look at it.
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/building.png' });

  // Esc goes up one level at a time.
  await page.keyboard.press('Escape');
  await expect(crumbs).toHaveCount(2);
  await expect(page).toHaveURL(/#district-\d+$/);
  await page.keyboard.press('Escape');
  await expect(crumbs).toHaveCount(1);
  await expect.poll(() => new URL(page.url()).hash).toBe(''); // the address follows after 120 ms

  expect(errors).toEqual([]);
});

test('a link to one building opens it', async ({ page }) => {
  await open(page, '/app#district-2/question-5');
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(3);
  await expect(page.getByTestId('sheet').locator('h2')).not.toHaveText('Cafe survey');
});

test('a breadcrumb goes back to its level', async ({ page }) => {
  await open(page, '/app#district-1/question-2');
  await page.getByTestId('breadcrumbs').getByRole('button').first().click();
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(1);
});
