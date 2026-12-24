import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Waiting budget for app reactions under load: opens and closes that run on a
 * main thread which may still be busy with first-render work (fc-k52, fc-tbe).
 */
export const REACT_BUDGET_MS = 15000;

/** Open a page and wait until it has hydrated, so the first click has a handler. */
export async function open(page: Page, path = '/app') {
  // The card of the first visit has its own test (welcome.test.ts).
  await page.addInitScript(() => localStorage.setItem('formcity.welcome', '1'));
  // The city moves all the time by default. A still city makes each picture and each frame count the same.
  await page.addInitScript(() => { if (!localStorage.getItem('formcity.prefs')) localStorage.setItem('formcity.prefs', '{"alive":false}'); });
  await page.goto(path);
  await hydrated(page);
}

/** Load the page again, and wait until it works. */
export async function reload(page: Page) {
  await page.reload();
  await hydrated(page);
}

async function hydrated(page: Page) {
  // Hydration is a one-time cold start: the browser fetches and parses the whole
  // bundle (Three.js included) while the first batch of workers fights for CPU on
  // a small runner, so it can pass 5 s under full-suite load (fc-tbe). The
  // preview server serves static files, so no dev-server warm-up applies.
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached({ timeout: 30000 });
}

/** Wait until the city has stopped drawing frames: the opening and any camera flight are over. */
export async function waitForIdleCity(page: Page) {
  const frames = async () => Number(await page.getByTestId('city-summary').getAttribute('data-frames'));
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await frames();
        const still = now > 0 && now === last;
        last = now;
        await page.waitForTimeout(500);
        return still;
      },
      { timeout: 30000 }
    )
    .toBe(true);
}

/**
 * Skip a test that needs a 3D canvas when this browser has no WebGL.
 * Headless Firefox on the Linux CI runner has no WebGL, so the app shows its text fallback there.
 * The fallback has its own test in landing.test.ts. Every other run still draws the city.
 */
export async function skipWithoutWebGL(page: Page) {
  const ok = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  });
  test.skip(!ok, 'This browser has no WebGL here (headless Firefox on Linux CI). The text fallback is tested in landing.test.ts.');
}

/** Run an entry of the menu at the top right. */
export async function fromMenu(page: Page, id: string) {
  await page.getByTestId('menu-button').click();
  await page.getByTestId(id).click();
}

/** Open the replay bar, if it is not open. */
export async function openReplay(page: Page) {
  await page.getByTestId('replay-open').click();
  await expect(page.getByTestId('timeline')).toBeVisible();
}

/**
 * Focus an optional trigger, press Ctrl+K / Cmd+K, and wait for the combobox.
 * The open runs on a main thread that can still be busy with first-render work
 * after the hydration flag lands, so the implicit 5 s wait of fill() flaked
 * once under full-suite load (fc-k52). Twelve cycles at 10x CPU throttle
 * showed no lost keydown and no close-event race, so the wait budget is the
 * whole fix.
 */
export async function openPalette(page: Page, trigger?: Locator) {
  if (trigger) await trigger.focus();
  await page.keyboard.press('ControlOrMeta+k');
  const input = page.getByRole('combobox');
  await expect(input).toBeVisible({ timeout: REACT_BUDGET_MS });
  return input;
}

/**
 * Skip a test that needs a moving city when the browser draws WebGL with the processor, as on the CI runners, which have
 * no graphics card. The app shows a still picture there (see `isSoftwareRenderer`), and landing.test.ts tests that.
 */
export async function skipWithoutGraphicsCard(page: Page) {
  const name = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  });
  test.skip(/swiftshader|basic render driver/i.test(name), 'No graphics card here: the app shows a still picture. These run on a machine that has one.');
}
