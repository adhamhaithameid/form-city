import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fromMenu, open, waitForIdleCity, skipWithoutWebGL } from './helpers';

/** Run axe with the WCAG 2.x A and AA rules. Only serious and critical findings fail the test. */
async function seriousViolations(page: Page) {
  // Axe reads colours as they are now. During a dialog fade-in the text is part transparent, so contrast reads low.
  // Wait for CSS animations and transitions to end. Infinite animations (spinners) do not block.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

test.use({ colorScheme: 'light', reducedMotion: 'reduce' });

test('a11y: the landing page has no serious or critical axe violations', async ({ page }) => {
  await open(page, '/');
  expect(await seriousViolations(page)).toEqual([]);
});

test('a11y: the explorer, its table view and the import wizard have no serious or critical axe violations', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  await open(page, '/app');
  await waitForIdleCity(page);
  expect(await seriousViolations(page), 'explorer').toEqual([]);

  await page.getByTestId('table-toggle').click();
  await expect(page.getByTestId('table-view')).toBeVisible();
  expect(await seriousViolations(page), 'table view').toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('table-view')).toBeHidden();

  await fromMenu(page, 'import');
  const wizard = page.getByTestId('wizard');
  await expect(wizard).toBeVisible();
  expect(await seriousViolations(page), 'wizard step 1').toEqual([]);
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Name,Drink,Rating\nAda,tea,5\nBo,tea,4\nCy,latte,4');
  await wizard.getByTestId('next').click();
  await expect(wizard.getByTestId('columns')).toBeVisible();
  expect(await seriousViolations(page), 'wizard step 2').toEqual([]);
});

test('a11y: an open building, the menu, settings, my cities, and walking have no serious or critical axe violations', async ({ page }) => {
  await page.goto('/');
  await skipWithoutWebGL(page);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await open(page, '/app#district-1/question-2');
    expect(await seriousViolations(page), `building, ${scheme}`).toEqual([]);
    await page.getByTestId('menu-button').click();
    expect(await seriousViolations(page), `menu, ${scheme}`).toEqual([]);
    await page.getByTestId('settings-open').click();
    expect(await seriousViolations(page), `settings, ${scheme}`).toEqual([]);
    await page.keyboard.press('Escape');
    await fromMenu(page, 'library-open');
    expect(await seriousViolations(page), `my cities, ${scheme}`).toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByTestId('mode-walk').click();
    expect(await seriousViolations(page), `walk, ${scheme}`).toEqual([]);
    await page.goto('about:blank');
  }
});

test('a11y: every other screen has no serious or critical axe violations, and the page has a title for a reader', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  await skipWithoutWebGL(page);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await open(page, '/app');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cafe survey');
    for (const [item, panel] of [['share-button', 'share-all'], ['compare-open', 'compare-surveys'], ['keys-open', 'keys'], ['present-open', 'present'], ['photo-open', 'photo'], ['report-open', 'report']] as const) {
      await fromMenu(page, item);
      await expect(page.getByTestId(panel)).toBeVisible();
      expect(await seriousViolations(page), `${item}, ${scheme}`).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(panel)).toBeHidden();
    }
    for (const path of ['/privacy', '/terms', '/changelog', '/studio']) {
      await page.goto(path);
      await expect(page.locator('[data-hydrated="true"]')).toBeAttached({ timeout: 30_000 });
      expect(await seriousViolations(page), `${path}, ${scheme}`).toEqual([]);
    }
  }
});
