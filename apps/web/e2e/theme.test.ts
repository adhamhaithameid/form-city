import { expect, test, type Page } from '@playwright/test';
import { REACT_BUDGET_MS, open } from './helpers';

const html = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const toggle = (page: Page) => page.getByTestId('theme-toggle');

/** Brightness of the sky gradient's first color, 0 to 255. */
const skyBrightness = (page: Page) =>
  page.getByTestId('sky').evaluate((el) => {
    const c = document.createElement('canvas').getContext('2d')!;
    const first = getComputedStyle(el).backgroundImage.match(/(rgb[a]?\([^)]*\)|color\([^)]*\)|oklch\([^)]*\)|#[0-9a-f]{6})/i)?.[0] ?? '#000';
    c.fillStyle = first;
    c.fillRect(0, 0, 1, 1);
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
    return (r! + g! + b!) / 3;
  });

/** WCAG contrast ratio of an element's text against the first ancestor with a visible background, composited over a backdrop. */
async function contrast(page: Page, testid: string, selector: string, backdrop: string) {
  return page.getByTestId(testid).locator(selector).first().evaluate((el, back) => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    // Any CSS color (rgb, oklch, ...) to sRGB, drawn over `under`.
    const px = (css: string, under: string) => {
      ctx.fillStyle = under;
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const alphaOf = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return ctx.getImageData(0, 0, 1, 1).data[3]!;
    };
    let bg = back as string;
    for (let n: Element | null = el; n; n = n.parentElement) {
      const v = getComputedStyle(n).backgroundColor;
      if (alphaOf(v) > 0) {
        bg = v;
        break;
      }
    }
    const lum = (c: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
    };
    const bgPx = px(bg, back as string);
    const fg = px(getComputedStyle(el).color, `rgb(${bgPx.join(',')})`);
    const [hi, lo] = [lum(fg), lum(bgPx)].sort((a, b) => b - a);
    return (hi! + 0.05) / (lo! + 0.05);
  }, backdrop);
}

test('the button cycles system, day, night and changes the page and the sky', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page);
  await expect(toggle(page)).toHaveAttribute('data-mode', 'system');
  await expect(toggle(page)).toHaveAttribute('data-resolved', 'day');
  expect(await html(page)).toBe('day');
  const daySky = await skyBrightness(page);

  await toggle(page).click(); // day
  await expect(toggle(page)).toHaveAttribute('data-mode', 'day');
  await toggle(page).click(); // night
  await expect(toggle(page)).toHaveAttribute('data-resolved', 'night');
  expect(await html(page)).toBe('night');
  await expect.poll(() => skyBrightness(page), { timeout: REACT_BUDGET_MS }).toBeLessThan(daySky - 100); // dusk ends in the dark

  await toggle(page).click(); // back to system
  await expect(toggle(page)).toHaveAttribute('data-mode', 'system');
  await expect(toggle(page)).toHaveAttribute('data-resolved', 'day');
  await expect.poll(() => skyBrightness(page), { timeout: REACT_BUDGET_MS }).toBeGreaterThan(daySky - 5);
});

test('system follows the operating system, also while the page is open', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page);
  await expect(toggle(page)).toHaveAttribute('data-resolved', 'night');
  expect(await html(page)).toBe('night');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(toggle(page)).toHaveAttribute('data-resolved', 'day');
});

test('the choice survives a reload, and the page has the right theme before the app starts', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page);
  await toggle(page).click();
  await toggle(page).click(); // night
  await page.reload({ waitUntil: 'domcontentloaded' });
  expect(await html(page)).toBe('night'); // set by the inline script, no flash of day
  await expect(toggle(page)).toHaveAttribute('data-mode', 'night');
});

test('a bad stored value is ignored', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('formcity.theme', '<script>alert(1)</script>'));
  await open(page);
  await expect(toggle(page)).toHaveAttribute('data-mode', 'system');
});

test('with reduced motion, dusk is a jump, not an animation', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await open(page);
  const day = await skyBrightness(page);
  await toggle(page).click();
  await toggle(page).click(); // night
  // Every picture on the way is day or night, and never dusk. A time limit would fail on a slow computer only.
  const seen: number[] = [];
  await expect.poll(async () => { seen.push(await skyBrightness(page)); return seen.at(-1); }, { timeout: REACT_BUDGET_MS, intervals: [0] }).toBeLessThan(day - 100);
  await page.waitForTimeout(500);
  const night = await skyBrightness(page);
  expect(seen.filter((v) => Math.abs(v - day) > 12 && Math.abs(v - night) > 12)).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`text meets WCAG AA contrast in ${scheme === 'light' ? 'day' : 'night'}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, '/#district-1/question-2'); // the sheet opens for a question only
    const backdrop = scheme === 'light' ? 'rgb(246,249,252)' : 'rgb(27,39,69)';
    for (const [id, sel] of [['sheet', 'h2'], ['sheet', 'p'], ['legend', 'self'], ['breadcrumbs', '[aria-current]']] as const) {
      const target = sel === 'self' ? page.getByTestId(id) : page.getByTestId(id).locator(sel).first();
      await expect(target).toBeVisible();
      const ratio = sel === 'self' ? await contrast(page, 'legend', ':scope', backdrop) : await contrast(page, id, sel, backdrop);
      expect(ratio, `${id} ${sel} in ${scheme}`).toBeGreaterThanOrEqual(4.5);
    }
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/${scheme === 'light' ? 'day' : 'night'}.png` });
  });
}
