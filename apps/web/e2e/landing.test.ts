import { expect, test } from '@playwright/test';
import { open, skipWithoutWebGL } from './helpers';

test('the home page says it is opening soon, with one h1 and three site links', async ({ page }) => {
  await open(page, '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByTestId('status')).toContainText(/opening soon/i);
  const links = page.getByRole('navigation', { name: 'Site' }).getByRole('link');
  await expect(links).toHaveText(['Open the app', "What's new", 'GitHub']);
  expect(await links.evaluateAll((a) => a.map((x) => x.getAttribute('href')))).toEqual(['/app', '/changelog', 'https://github.com/adhamhaithameid/form-city']);
  await expect(page.getByRole('button')).toHaveCount(0); // no buttons while the page loads
  // The line above the headline comes first.
  const order = await page.locator('main').evaluate((m) => [...m.children].map((e) => e.tagName));
  expect(order).toEqual(['P', 'H1']);
  await expect(page.getByTestId('build-log')).toHaveCount(0);
});

test('the home page has SEO tags', async ({ page }) => {
  await open(page, '/');
  const meta = (sel: string, attr = 'content') => page.locator(sel).getAttribute(attr);
  await expect(page).toHaveTitle(/Form City/);
  expect(await meta('meta[name="description"]')).toMatch(/Google Forms/);
  expect(await meta('meta[property="og:title"]')).toMatch(/Form City/);
  expect(await meta('meta[property="og:description"]')).toBeTruthy();
  expect(await meta('link[rel="canonical"]', 'href')).toBe('https://form-city.adhamhaithameid.is-a.dev/');
});

test.describe('the night city', () => {
  test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 720 } });

  test('the window under the pointer lights up, and the moon turns the city to day', async ({ page }) => {
    await page.goto('/');
    await skipWithoutWebGL(page);
    await open(page, '/');
    const scene = page.getByTestId('scene');
    await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
    // Sweep the pointer across the city until it rests on a wall.
    await expect
      .poll(async () => {
        for (const [x, y] of [[700, 450], [900, 420], [500, 480], [800, 520], [1000, 380], [600, 400]]) {
          await page.mouse.move(x, y, { steps: 2 });
          await page.waitForTimeout(150);
          if ((await scene.getAttribute('data-hover')) === 'true') return true;
        }
        return false;
      }, { timeout: 20000 })
      .toBe(true);

    await expect(scene).toHaveAttribute('data-mode', 'night');
    const moon = (await scene.getAttribute('data-moon'))!.split(',').map(Number);
    await page.mouse.click(moon[0], moon[1]);
    await expect(scene).toHaveAttribute('data-mode', 'day');
    await page.keyboard.press('m');
    await expect(scene).toHaveAttribute('data-mode', 'night');
  });

  test('one button, "Move around", appears eight seconds after the city has loaded', async ({ page }) => {
    // A slow runner can stall the page for seconds, so wall-clock waits in the test drift.
    // The page itself records when the city is ready and when the first button appears.
    await page.addInitScript(() => {
      const stamps: { ready?: number; button?: number } = {};
      (window as unknown as { __stamps: typeof stamps }).__stamps = stamps;
      new MutationObserver(() => {
        if (stamps.ready === undefined && document.querySelector('[data-testid="scene"][data-ready="true"]')) {
          stamps.ready = performance.now();
        }
        if (stamps.button === undefined && document.querySelector('button')) {
          stamps.button = performance.now();
        }
      }).observe(document, { subtree: true, childList: true, attributes: true });
    });
    await page.goto('/');
    await skipWithoutWebGL(page);
    await open(page, '/');
    const scene = page.getByTestId('scene');
    await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
    const button = page.getByRole('button', { name: 'Move around' });
    await expect(button).toBeVisible({ timeout: 20000 });
    const stamps = await page.evaluate(
      () => (window as unknown as { __stamps: { ready?: number; button?: number } }).__stamps
    );
    // No button shows at load. The first one comes about eight seconds after the city is ready.
    expect(stamps.ready).toBeDefined();
    expect(stamps.button).toBeDefined();
    expect(stamps.button! - stamps.ready!).toBeGreaterThanOrEqual(7500);
    await expect(page.getByRole('button')).toHaveCount(1);
    await button.click();
    // The visitor walks the street now, and the one button turns into the way back up.
    await expect(page.getByRole('button', { name: 'Fly up' })).toBeVisible();
    await expect(page.getByRole('button')).toHaveCount(1);
  });

  test('Space on the focused "Move around" button presses it, and a cancelled touch frees the pointer', async ({ page }) => {
    await page.goto('/');
    await skipWithoutWebGL(page);
    await open(page, '/');
    await expect(page.getByTestId('scene')).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
    const button = page.getByRole('button', { name: 'Move around' });
    await expect(button).toBeVisible({ timeout: 20000 });
    // A cancelled touch (a call, a system gesture) must not leave the page in drag mode.
    await page.evaluate(() => {
      const c = document.querySelector('canvas')!;
      c.dispatchEvent(new PointerEvent('pointerdown', { clientX: 300, clientY: 300, pointerId: 7, bubbles: true }));
      window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7, bubbles: true }));
    });
    expect(await page.locator('canvas').evaluate((c) => c.style.cursor)).toBe('');
    await button.focus();
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Fly up' })).toBeVisible();
  });

  test('with reduced motion the headline is still and the scene draws no further frames', async ({ page }) => {
    await page.goto('/');
    await skipWithoutWebGL(page);
    await open(page, '/');
    await expect(page.getByTestId('scene')).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
    const frames = () => page.getByTestId('scene').getAttribute('data-frames');
    await page.waitForTimeout(1200);
    const a = await frames();
    await page.waitForTimeout(800);
    expect(await frames()).toBe(a);
    const moving = await page.locator('h1, .sub').evaluateAll((els) => els.filter((e) => getComputedStyle(e).animationName !== 'none').length);
    expect(moving).toBe(0);
  });
});

test('an old app link with a fragment moves to /app', async ({ page }) => {
  await page.goto('/#district-1/question-2');
  await expect(page).toHaveURL(/\/app#district-1\/question-2$/);
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached();
});

// A device without WebGL must get a readable page, not a 500 error page.
test.describe('without WebGL', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (/webgl/.test(type)) return null;
        return (get as (...a: unknown[]) => unknown).call(this, type, ...rest) as never;
      } as typeof get;
    });
  });

  test('the home page still shows its headline, and the sky stays', async ({ page }) => {
    await open(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId('status')).toBeVisible();
    await expect(page.getByTestId('scene')).not.toHaveAttribute('data-ready', 'true');
    expect(await page.getByTestId('scene').evaluate((e) => getComputedStyle(e).opacity)).toBe('0');
  });

  test('the app still shows the toolbar and the table view', async ({ page }) => {
    await open(page, '/app');
    await expect(page.getByTestId('no-3d')).toBeVisible();
    await expect(page.getByTestId('import')).toBeVisible();
    await page.getByTestId('table-toggle').click();
    await expect(page.getByRole('table').first()).toBeVisible();
  });
});

test('the app page is not indexed', async ({ page }) => {
  await open(page, '/app');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('Inter is the one font, and there is no font picker', async ({ page }) => {
  for (const path of ['/', '/app', '/changelog']) {
    await open(page, path);
    await expect(page.getByTestId('font-lab-toggle')).toHaveCount(0);
    const family = await page.locator('body').evaluate((e) => getComputedStyle(e).fontFamily);
    expect(family).toMatch(/^"?Inter Variable"?,/);
  }
  await open(page, '/changelog');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Inter Variable"', 'Form City'))).toBe(true);
});

test.describe('pinch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('two fingers moving apart zoom the city on a phone', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Real multi-touch needs the DevTools protocol, which only Chromium has.');
    await page.goto('/');
    await skipWithoutWebGL(page);
    await open(page, '/');
    const scene = page.getByTestId('scene');
    await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
    await page.waitForTimeout(7500); // the fly-in ends
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, pts: { x: number; y: number; id: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: p.id })) });
    const before = await page.screenshot();
    await touch('touchStart', [{ x: 160, y: 500, id: 1 }, { x: 230, y: 500, id: 2 }]);
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', [{ x: 160 - i * 8, y: 500, id: 1 }, { x: 230 + i * 8, y: 500, id: 2 }]);
      await page.waitForTimeout(30);
    }
    await touch('touchEnd', []);
    await page.waitForTimeout(600);
    await expect(page.locator('.site')).toHaveClass(/travelled/);
    expect(Buffer.compare(before, await page.screenshot())).not.toBe(0);
    // The page itself did not zoom or scroll: the canvas takes the gesture.
    expect(await page.evaluate(() => [visualViewport!.scale, scrollX, scrollY])).toEqual([1, 0, 0]);
  });
});
