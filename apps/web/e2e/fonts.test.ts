import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

test.use({ colorScheme: 'light', reducedMotion: 'reduce' });

const family = (page: Page, sel = 'body') => page.evaluate((s) => getComputedStyle(document.querySelector(s)!).fontFamily, sel);
const panel = (page: Page) => page.getByTestId('font-lab-panel');

test('no page downloads a font file until a font is picked', async ({ page }) => {
  const fonts: string[] = [];
  const hosts = new Set<string>();
  page.on('request', (r) => {
    hosts.add(new URL(r.url()).host);
    if (r.resourceType() === 'font' || /\.woff2?(\?|$)/.test(r.url())) fonts.push(r.url());
  });
  for (const path of ['/', '/app', '/changelog']) await open(page, path);
  await page.waitForLoadState('networkidle');
  expect(fonts).toEqual([]);
  expect([...hosts]).toEqual(['localhost:4173']); // nothing from a CDN or from Google
});

for (const path of ['/', '/app']) {
  test(`font lab on ${path}: pick, live change, persist, reset`, async ({ page }) => {
    await open(page, path);
    const before = await family(page);
    const toggle = page.getByTestId('font-lab-toggle');
    const box = await toggle.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    await toggle.click();
    await expect(panel(page)).toBeVisible();
    await expect(page.getByTestId('font-ui')).toBeFocused();
    await expect(page.getByTestId('font-choice')).toHaveText('UI: System (current), Heading: System (current)');

    const requested: string[] = [];
    page.on('request', (r) => r.resourceType() === 'font' && requested.push(r.url()));
    await page.getByTestId('font-ui').selectOption('inter');
    await page.getByTestId('font-heading').selectOption('newsreader');
    await expect.poll(() => family(page)).toContain('Inter Variable');
    expect(await family(page)).not.toBe(before);
    await expect(page.getByTestId('font-choice')).toHaveText('UI: Inter, Heading: Newsreader');
    // The heading font reaches the sample heading, and the font files are real, local, and loaded.
    await expect.poll(() => family(page, '[data-testid="font-sample"] .sample-h')).toContain('Newsreader Variable');
    await expect.poll(() => page.evaluate(async () => (await document.fonts.load("16px 'Inter Variable'")).length)).toBeGreaterThan(0);
    expect(requested.length).toBeGreaterThan(0);
    expect(requested.every((u) => u.startsWith('http://localhost:4173/'))).toBe(true);

    await page.reload();
    await expect(page.locator('main[data-hydrated="true"]')).toBeAttached();
    await expect.poll(() => family(page)).toContain('Inter Variable');
    if (path === '/') await expect.poll(() => family(page, 'h1')).toContain('Newsreader Variable');

    await page.getByTestId('font-lab-toggle').click();
    await expect(page.getByTestId('font-ui')).toHaveValue('inter');
    await page.getByTestId('font-reset').click();
    await expect.poll(() => family(page)).toBe(before);
    await expect(page.getByTestId('font-choice')).toHaveText('UI: System (current), Heading: System (current)');
    await page.reload();
    await expect(page.locator('main[data-hydrated="true"]')).toBeAttached();
    expect(await family(page)).toBe(before);
  });
}

test('font lab: Escape closes the panel and focus returns to the button', async ({ page }) => {
  await open(page, '/');
  await page.getByTestId('font-lab-toggle').click();
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(page.getByTestId('font-lab-toggle')).toBeFocused();
  await expect(page.getByTestId('font-lab-toggle')).toHaveAttribute('aria-expanded', 'false');
});

test('font lab: the copy button gives the choice as text', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '/');
  await page.getByTestId('font-lab-toggle').click();
  await page.getByTestId('font-ui').selectOption('inter');
  await page.getByTestId('font-heading').selectOption('newsreader');
  await page.getByTestId('font-copy').click();
  // Only Chromium lets a headless test read the clipboard. Other engines show the line to select instead.
  if (browserName === 'chromium') {
    await expect(panel(page).getByRole('status')).toHaveText('Copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('UI: Inter, Heading: Newsreader');
  } else {
    await expect(panel(page).getByRole('status')).not.toHaveText('');
  }
  await expect(page.getByTestId('font-choice')).toHaveText('UI: Inter, Heading: Newsreader');
});

test('font lab: a stored value that is not a font is ignored', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('formcity.fonts', '{"ui":"<img src=x>","heading":"nope"}'));
  await open(page, '/');
  const style = await page.evaluate(() => document.documentElement.getAttribute('style') ?? '');
  expect(style).not.toContain('--fc-font');
});

test('a11y: the font lab open on the home page and on the app has no serious or critical axe violations', async ({ page }) => {
  for (const path of ['/', '/app']) {
    await open(page, path);
    await page.getByTestId('font-lab-toggle').click();
    await page.getByTestId('font-ui').selectOption('inter');
    await expect(panel(page)).toBeVisible();
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
    const { violations } = await new AxeBuilder({ page }).include('[data-testid="font-lab-panel"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id), path).toEqual([]);
    await page.evaluate(() => localStorage.clear());
  }
});
