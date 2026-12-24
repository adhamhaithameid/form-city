import { expect, test } from '@playwright/test';
import { open, skipWithoutGraphicsCard, skipWithoutWebGL } from './helpers';

test('the home page has one h1 and one hidden demo link', async ({ page }) => {
  // The day button comes 8 seconds after the 3D city. This test is about the page before that, so the city never loads here.
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await open(page, '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  // Two links: the GitHub mark at the end of the headline, and one for the keyboard (the plane in the sky is the link for a pointer).
  await expect(page.getByRole('link')).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Try the demo' })).toHaveAttribute('href', '/app');
  await expect(page.getByRole('link', { name: 'Form City on GitHub' })).toHaveAttribute('href', 'https://github.com/adhamhaithameid/form-city');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Something big is being built.');
  // The tower and the GitHub mark are drawn in place of "i" and ".", and are hidden from readers.
  await expect(page.locator('h1 svg')).toHaveCount(2);
  expect(await page.locator('h1 svg').evaluateAll((a) => a.every((x) => x.getAttribute('aria-hidden') === 'true'))).toBe(true);
  await expect(page.getByRole('button')).toHaveCount(0); // no buttons while the page loads
  // The headline is the only thing in the page text. "Opening soon" lives on the plane's banner.
  const order = await page.locator('main').evaluate((m) => [...m.children].map((e) => e.tagName));
  expect(order).toEqual(['H1']);
  await expect(page.getByTestId('build-log')).toHaveCount(0);
});

test('a click on the GitHub mark opens the repository in a new tab', async ({ page, context }) => {
  await context.route('https://github.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'repo' })); // no network in tests
  await open(page, '/');
  const link = page.getByRole('link', { name: 'Form City on GitHub' });
  const box = (await link.boundingBox())!;
  const [tab] = await Promise.all([context.waitForEvent('page'), page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)]);
  await expect(tab).toHaveURL('https://github.com/adhamhaithameid/form-city');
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

// With no graphics card one frame takes about a second, so the page must show a still picture and stop drawing.
test('a browser that draws with the processor gets a still city', async ({ page }) => {
  await page.addInitScript(() => {
    // Say what the CI runners say, whatever this machine has.
    const get = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (this: WebGL2RenderingContext, name: number) {
      return name === 0x9246 ? 'Google SwiftShader' : get.call(this, name); // UNMASKED_RENDERER_WEBGL
    };
  });
  await page.goto('/');
  await skipWithoutWebGL(page);
  await open(page, '/');
  const scene = page.getByTestId('scene');
  await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
  await expect(scene).toHaveAttribute('data-still', 'software');
  await expect(scene).toHaveAttribute('data-intro', 'done');
  await page.waitForTimeout(1500);
  const frames = await scene.getAttribute('data-frames');
  await page.waitForTimeout(1000);
  expect(await scene.getAttribute('data-frames')).toBe(frames);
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
    await expect(page.getByTestId('scene')).not.toHaveAttribute('data-ready', 'true');
    expect(await page.getByTestId('scene').evaluate((e) => getComputedStyle(e).opacity)).toBe('0');
  });

  test('the app still shows the toolbar and the table view', async ({ page }) => {
    await open(page, '/app');
    await expect(page.getByTestId('no-3d')).toBeVisible();
    await expect(page.getByTestId('menu-button')).toBeVisible();
    await expect(page.getByTestId('dock')).toHaveCount(0); // no camera, no camera bar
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
    await skipWithoutGraphicsCard(page);
    await open(page, '/');
    const scene = page.getByTestId('scene');
    await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
    await expect(scene).toHaveAttribute('data-intro', 'done', { timeout: 30000 }); // the fly-in is over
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

test.describe('the end of the fly-in', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  // A real jump fails every time (it failed 5 of 5 against the old code). A load hitch in the capture passes on a retry.
  test.describe.configure({ retries: 2 });

  // Compare frames with a second page, so the page under test does no extra work.
  test('the city does not jump when the fly-in ends', async ({ browser, page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Frame capture timing is only steady enough in Chromium.');
    await page.goto('/');
    await skipWithoutWebGL(page);
    await skipWithoutGraphicsCard(page);
    await open(page, '/');
    const scene = page.getByTestId('scene');
    await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
    // Take small pictures of the city as fast as the browser allows. Stop soon after the end, before the banner plane comes into the picture.
    const frames: { t: number; done: boolean; img: string }[] = [];
    const start = Date.now();
    while (Date.now() - start < 25000) {
      const done = (await scene.getAttribute('data-intro')) === 'done';
      const buf = await page.screenshot({ type: 'jpeg', quality: 60, clip: { x: 0, y: 250, width: 1280, height: 470 } });
      frames.push({ t: Date.now() - start, done, img: buf.toString('base64') });
      const first = frames.find((f) => f.done);
      const settled = frames.filter((f) => f.done).length;
      // Enough pictures after the end, even on a loaded machine. The plane is armed 1.5 s after the end and starts off screen.
      if (first && ((Date.now() - start - first.t > 1200 && settled >= 8) || Date.now() - start - first.t > 3500)) break;
    }
    const doneAt = frames.findIndex((f) => f.done);
    expect(doneAt, 'the fly-in should end').toBeGreaterThan(0);
    const decoder = await (await browser.newContext()).newPage();
    const steps = await decoder.evaluate(async (list) => {
      const load = async (b64: string) => {
        const img = new Image();
        img.src = 'data:image/jpeg;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 240;
        c.height = Math.round((240 * img.height) / img.width);
        const x = c.getContext('2d')!;
        x.drawImage(img, 0, 0, c.width, c.height);
        return x.getImageData(0, 0, c.width, c.height).data;
      };
      const out: number[] = [];
      let prev: Uint8ClampedArray | null = null;
      for (const f of list) {
        const d = await load(f.img);
        if (prev) {
          let sum = 0;
          for (let i = 0; i < d.length; i += 4) sum += Math.abs(d[i] - prev[i]) + Math.abs(d[i + 1] - prev[i + 1]) + Math.abs(d[i + 2] - prev[i + 2]);
          out.push(sum / (d.length / 4) / 3);
        }
        prev = d;
      }
      return out;
    }, frames);
    // steps[i] is the change from frame i to frame i + 1. Look from the last frame before the end, to the end of the run.
    const after = steps.slice(Math.max(0, doneAt - 2)); // a picture can lag the flag by a few frames
    const calm = steps.slice(doneAt + 1).sort((a, b) => a - b);
    expect(calm.length).toBeGreaterThan(4);
    const median = calm[Math.floor(calm.length / 2)];
    // The camera is almost still as the fly-in ends. A jump in the buildings shows as one step far above the rest.
    expect(Math.max(...after)).toBeLessThan(Math.max(1.8, median * 2));
  });
});

test.describe('the banner plane', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test.describe('still picture (reduced motion)', () => {
    test.use({ reducedMotion: 'reduce' });

    test('clicking the banner opens the demo', async ({ page }) => {
      await page.goto('/');
      await skipWithoutWebGL(page);
      await open(page, '/');
      const scene = page.getByTestId('scene');
      await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
      await expect.poll(() => scene.getAttribute('data-plane'), { timeout: 15000 }).toMatch(/^\d+,\d+$/);
      const [x, y] = (await scene.getAttribute('data-plane'))!.split(',').map(Number);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(1280);
      // Empty sky does not open anything.
      await page.mouse.click(x, 40);
      await page.waitForTimeout(400);
      expect(new URL(page.url()).pathname).toBe('/');
      await page.mouse.move(x, y);
      await expect.poll(() => page.locator('canvas').evaluate((c) => c.style.cursor)).toBe('pointer');
      await page.mouse.click(x, y);
      await expect(page).toHaveURL(/\/app$/);
    });
  });

  test('the plane flies across the sky from left to right, then the banner clears the screen', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Timing of a 26 s flight is only steady enough in Chromium.');
    await page.goto('/');
    await skipWithoutWebGL(page);
    await skipWithoutGraphicsCard(page);
    await open(page, '/');
    const scene = page.getByTestId('scene');
    await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
    await expect(scene).toHaveAttribute('data-intro', 'done', { timeout: 30000 });
    const at = async () => {
      const v = await scene.getAttribute('data-plane');
      return v ? Number(v.split(',')[0]) : null;
    };
    // The banner centre first shows at the left edge, then moves right.
    await expect.poll(at, { timeout: 20000 }).not.toBeNull();
    const first = (await at())!;
    await page.waitForTimeout(2500);
    const later = await at();
    expect(later).not.toBeNull();
    expect(later!).toBeGreaterThan(first + 40);
    // And it is gone at the end of the pass.
    await expect.poll(at, { timeout: 40000 }).toBeNull();
  });
});
