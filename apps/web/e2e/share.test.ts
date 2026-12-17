import { aggregate, buildDataset, buildSnapshot, parseTable } from '@form-city/core';
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import { open } from './helpers';

const CSV = 'Name,Drink,Rating\nAda,tea,5\nBo,tea,4\nCy,latte,4\nDi,tea,3\nEd,latte,5';
const ID = 'AbCdEfGhIjKlMnOpQrStUv';
const TOKEN = 'k'.repeat(43);

/** A small stand-in for the share Worker. It keeps one city. */
function mockApi(context: BrowserContext | Page) {
  const state = { body: null as unknown, removed: false, calls: [] as string[], auth: '' as string, ifMatch: '' as string };
  const json = (route: Route, status: number, body?: unknown) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? undefined : JSON.stringify(body) });
  const ready = context.route('**/api/cities**', async (route) => {
    const req = route.request();
    state.calls.push(`${req.method()} ${new URL(req.url()).pathname}`);
    state.auth = req.headers().authorization ?? '';
    state.ifMatch = req.headers()['if-match'] ?? '';
    if (req.method() === 'POST') {
      state.body = req.postDataJSON();
      return json(route, 201, { shareId: ID, editToken: TOKEN, version: 1 });
    }
    if (req.method() === 'PUT') {
      state.body = req.postDataJSON();
      return json(route, 200, { version: 2 });
    }
    if (req.method() === 'DELETE') {
      state.removed = true;
      return route.fulfill({ status: 204 });
    }
    return state.body && !state.removed ? json(route, 200, state.body) : json(route, 404, { error: { code: 'not_found', message: 'nope' } });
  });
  return { state, ready };
}

async function buildFromPaste(page: Page) {
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill(CSV);
  await wizard.getByTestId('next').click();
  await wizard.getByLabel('Type of Rating').selectOption('single');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(page.getByTestId('breadcrumbs')).toContainText('Pasted data');
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved');
}

const storedKey = (page: Page, key: string) =>
  page.evaluate(
    (k) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('form-city', 2);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('shares').objectStore('shares').get(k);
          get.onsuccess = () => resolve(get.result ?? null);
        };
      }),
    key
  );

test('publish shows the link, saves the key, then updates and takes down', async ({ page, browser }) => {
  const { state, ready } = mockApi(page);
  await ready;
  await open(page);
  await buildFromPaste(page);
  await page.getByTestId('publish').click();
  const dialog = page.getByTestId('publish-dialog');
  await expect(dialog.getByTestId('unlisted-note')).toHaveText('Unlisted is not private: anyone with the link can see it.');
  await expect(dialog.getByTestId('privacy-report')).toContainText('Name');
  await expect(dialog.getByTestId('report-left-out')).toContainText('1 question is left out: Name');
  await expect(dialog.getByTestId('report-hidden')).toContainText('fewer than 3');
  await expect(dialog.getByTestId('report-hidden')).toContainText('Drink'); // names the question that has hidden options

  await dialog.getByTestId('publish-go').click();
  await expect(dialog.getByTestId('share-link')).toHaveValue(`http://localhost:4173/c/${ID}`);
  await expect(dialog.getByTestId('recovery-link')).toHaveValue(`http://localhost:4173/c/${ID}#key=${TOKEN}`);
  expect(JSON.stringify(state.body)).not.toContain('Ada'); // names stay on this device
  await expect(dialog.getByTestId('open-shared')).toHaveAttribute('href', `http://localhost:4173/c/${ID}`);
  await expect.poll(() => storedKey(page, 'current')).toEqual({ shareId: ID, editToken: TOKEN, version: 1, responseCount: 5 });
  await expect.poll(() => storedKey(page, ID)).toEqual({ shareId: ID, editToken: TOKEN, version: 1, responseCount: 5 });

  // Another person opens the link and sees the same city and the same numbers.
  const viewer = await (await browser.newContext()).newPage();
  await mockApiFor(viewer, state);
  await open(viewer, `/c/${ID}`);
  await expect(viewer.getByTestId('city-summary')).toContainText('2 buildings');
  await expect(viewer.getByTestId('import')).toHaveCount(0);
  await expect(viewer.getByTestId('publish')).toHaveCount(0);
  await viewer.getByTestId('table-toggle').click();
  await expect(viewer.getByTestId('table-view')).toContainText('5 responses');
  await viewer.close();

  // Update, then take down.
  await dialog.getByTestId('update').click();
  await expect(dialog.getByTestId('publish-notice')).toContainText('version 2');
  expect(state.auth).toBe(`Bearer ${TOKEN}`);
  expect(state.ifMatch).toBe('1'); // the update names the version this device published
  await expect.poll(() => storedKey(page, 'current')).toMatchObject({ version: 2 });
  await dialog.getByTestId('takedown').click();
  await dialog.getByTestId('confirm-takedown').click();
  await expect(dialog.getByTestId('publish-go')).toBeVisible();
  expect(state.removed).toBe(true);
  await expect.poll(() => storedKey(page, 'current')).toBeNull();
});

/** Reuse the first mock's city in another browser context. */
async function mockApiFor(page: Page, from: { body: unknown; removed: boolean }) {
  await page.route('**/api/cities/**', (route) => (from.body && !from.removed ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(from.body) }) : route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":{"code":"not_found","message":"x"}}' })));
}

test('the copy buttons put the link and the recovery link on the clipboard (story 8)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { ready } = mockApi(page);
  await ready;
  await open(page);
  await buildFromPaste(page);
  await page.getByTestId('publish').click();
  const dialog = page.getByTestId('publish-dialog');
  await dialog.getByTestId('publish-go').click();
  await expect(dialog.getByTestId('copy-link')).toHaveText('Copy');
  await dialog.getByTestId('copy-link').click();
  await expect(dialog.getByTestId('copy-link')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`http://localhost:4173/c/${ID}`);
  await dialog.getByTestId('copy-recovery').click();
  await expect(dialog.getByTestId('copy-recovery')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`http://localhost:4173/c/${ID}#key=${TOKEN}`);
});

test('a stale update shows the conflict message', async ({ page }) => {
  const { ready } = mockApi(page);
  await ready;
  await open(page);
  await buildFromPaste(page);
  await page.getByTestId('publish').click();
  const dialog = page.getByTestId('publish-dialog');
  await dialog.getByTestId('publish-go').click();
  await expect(dialog.getByTestId('share-link')).toBeVisible();
  await page.route('**/api/cities/**', (route) => (route.request().method() === 'PUT' ? route.fulfill({ status: 409, contentType: 'application/json', body: '{"error":{"code":"conflict","message":"x"}}' }) : route.fallback()));
  await dialog.getByTestId('update').click();
  await expect(dialog.getByTestId('publish-error')).toContainText('changed somewhere else');
});

test('a publish error is shown as text', async ({ page }) => {
  await page.route('**/api/cities', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: '{"error":{"code":"rate_limited","message":"x"}}' }));
  await open(page);
  await page.getByTestId('publish').click();
  await page.getByTestId('publish-go').click();
  await expect(page.getByTestId('publish-error')).toContainText('Too many requests');
  await expect(page.getByTestId('publish-go')).toBeEnabled();
});

/** A valid published city made from the first `rows` responses. */
function snapshotOf(rows: number) {
  const table = parseTable(CSV.split('\n').slice(0, rows + 1).join('\n'));
  const dataset = buildDataset(table, { name: 'Club', kind: 'csv', overrides: { 2: 'single' }, sectionSize: 4 });
  return buildSnapshot({ dataset, aggregates: aggregate(dataset, table), city: { seed: 3 }, theme: 'day' }).snapshot;
}
const snapshot = snapshotOf(5);

test('the shared view renders the city read only, with the table view', async ({ page }) => {
  await page.route('**/api/cities/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) }));
  await open(page, `/c/${ID}`);
  await expect(page.getByTestId('city-summary')).toContainText('Club: 1 districts, 3 buildings');
  await expect(page.getByTestId('made-with')).toHaveAttribute('href', '/');
  await page.getByTestId('table-toggle').click();
  await expect(page.getByTestId('table-view')).toContainText('5 responses');
  await expect(page.getByTestId('table-view')).toContainText('Fewer than 3'); // the small-group rule applies to the viewer too
});

test('the shared view shows no top words for a text question', async ({ page }) => {
  const text = 'Id,Note\n' + Array.from({ length: 6 }, (_, i) => `${i},slow coffee please`).join('\n');
  const table = parseTable(text);
  const dataset = buildDataset(table, { name: 'Club', kind: 'csv', overrides: { 1: 'text' } });
  const aggregates = aggregate(dataset, table);
  expect(aggregates.questions.some((q) => q.themes?.some((t) => t.label === 'coffee'))).toBe(true);
  const published = buildSnapshot({ dataset, aggregates, city: { seed: 3 }, theme: 'day' }).snapshot;
  expect(JSON.stringify(published)).not.toContain('coffee');
  await page.route('**/api/cities/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(published) }));
  await open(page, `/c/${ID}#district-1/question-1`);
  const sheet = page.getByTestId('sheet');
  await expect(sheet.getByTestId('themes-empty')).toContainText('not shared');
  await expect(sheet.getByTestId('themes')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('coffee');
  await page.getByTestId('table-toggle').click();
  await expect(page.getByTestId('table-view').getByTestId('themes-table')).toContainText('not shared');
  await expect(page.getByTestId('table-view')).not.toContainText('coffee');
});

test('an unknown link shows the not-found page', async ({ page }) => {
  await page.route('**/api/cities/**', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":{"code":"not_found","message":"x"}}' }));
  await open(page, `/c/${ID}`);
  await expect(page.getByTestId('not-found')).toContainText('City not found');
  await expect(page.getByRole('link', { name: /Form City/ })).toHaveAttribute('href', '/');
});

test('another failure shows an error page with a retry', async ({ page }) => {
  let n = 0;
  await page.route('**/api/cities/**', (route) => (n++ === 0 ? route.fulfill({ status: 500, body: 'boom' }) : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) })));
  await open(page, `/c/${ID}`);
  await expect(page.getByTestId('load-error-message')).toContainText('Something went wrong');
  await page.getByTestId('retry').click();
  await expect(page.getByTestId('city-summary')).toContainText('3 buildings');
});

test('a recovery link saves the key and removes it from the URL', async ({ page }) => {
  await page.route('**/api/cities/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) }));
  await open(page, `/c/${ID}#key=${TOKEN}`);
  await expect(page.getByTestId('key-saved')).toBeVisible();
  expect(page.url()).toBe(`http://localhost:4173/c/${ID}`);
  expect(await storedKey(page, ID)).toEqual({ shareId: ID, editToken: TOKEN, version: 0 });
  expect(await storedKey(page, 'current')).toBeNull(); // this device's own project is not this city
});

const putKey = (page: Page, name: string, value: unknown) =>
  page.evaluate(
    ([k, v]) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('form-city', 2);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction('shares', 'readwrite');
          if (v === null) tx.objectStore('shares').delete(k as string);
          else tx.objectStore('shares').put(v, k as string);
          tx.oncomplete = () => resolve();
        };
      }),
    [name, value] as const
  );

test('an update that changes the response count by 1 or 2 is blocked (TM-003)', async ({ page }) => {
  const { state, ready } = mockApi(page);
  await ready;
  await open(page);
  await buildFromPaste(page);
  await page.getByTestId('publish').click();
  await page.getByTestId('publish-go').click();
  await expect(page.getByTestId('share-link')).toBeVisible();
  // A key from a recovery link has no count: the dialog reads it from the published city.
  await putKey(page, 'current', { shareId: ID, editToken: TOKEN, version: 1 });
  await page.reload();
  await expect(page.locator('main[data-hydrated="true"]')).toBeAttached(); // a click before hydration opens nothing
  await page.getByTestId('publish').click();
  const dialog = page.getByTestId('publish-dialog');

  let published = snapshotOf(4); // published 4, now 5: one new response
  await page.route('**/api/cities/*', (route) => (route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(published) }) : route.fallback()));
  state.calls.length = 0;
  await dialog.getByTestId('update').click();
  await expect(dialog.getByTestId('publish-error')).toContainText('at least 3 new responses');
  expect(state.calls.some((c) => c.startsWith('PUT'))).toBe(false);

  published = snapshotOf(2); // published 2, now 5: three new responses
  await dialog.getByTestId('update').click();
  await expect(dialog.getByTestId('publish-notice')).toContainText('version 2');
  expect(state.calls.some((c) => c.startsWith('PUT'))).toBe(true);
});

test('the key warning stays on screen, and a failed save never shows a new version', async ({ page }) => {
  const { ready } = mockApi(page);
  await ready;
  await open(page);
  await buildFromPaste(page);
  await page.getByTestId('publish').click();
  const dialog = page.getByTestId('publish-dialog');
  await page.evaluate(() => {
    indexedDB.open = () => {
      throw new Error('storage is broken');
    };
  });
  await dialog.getByTestId('publish-go').click();
  await expect(dialog.getByTestId('recovery-link')).toHaveValue(`http://localhost:4173/c/${ID}#key=${TOKEN}`);
  await expect(dialog.getByTestId('key-warning')).toContainText('could not keep the edit key');
  await dialog.getByTestId('copy-recovery').click();
  await dialog.getByTestId('update').click(); // the next action must not clear the warning
  await expect(dialog.getByTestId('key-warning')).toBeVisible();
  await expect(dialog.getByTestId('publish-notice')).toHaveCount(0); // nothing says "updated" when it was not saved
});

test('a recovery link is stripped from the URL before the city loads', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/api/cities/**', async (route) => {
    await gate; // the city is still loading while the URL is checked
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) });
  });
  await open(page, `/c/${ID}#key=${TOKEN}`);
  expect(page.url()).toBe(`http://localhost:4173/c/${ID}`);
  release();
  await expect(page.getByTestId('city-summary')).toBeVisible();
  await expect(page.getByTestId('key-saved')).toBeVisible();
  expect(await storedKey(page, ID)).toEqual({ shareId: ID, editToken: TOKEN, version: 0 });
});

test('opening a recovery link again keeps the version and count this device knows', async ({ page }) => {
  await page.route('**/api/cities/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) }));
  await open(page);
  await putKey(page, ID, { shareId: ID, editToken: TOKEN, version: 3, responseCount: 5 });
  await page.goto(`/c/${ID}#key=${TOKEN}`);
  await expect(page.getByTestId('city-summary')).toBeVisible();
  await expect.poll(() => storedKey(page, ID)).toEqual({ shareId: ID, editToken: TOKEN, version: 3, responseCount: 5 });
});

test('the owner sees controls on the shared page and can take the city down', async ({ page }) => {
  let removed = '';
  await page.route('**/api/cities/**', (route) => {
    const req = route.request();
    if (req.method() === 'DELETE') {
      removed = req.headers().authorization ?? '';
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) });
  });
  await open(page);
  await putKey(page, ID, { shareId: ID, editToken: TOKEN, version: 1, responseCount: 5 });
  await page.goto(`/c/${ID}`);
  const controls = page.getByTestId('owner-controls');
  await expect(controls).toBeVisible();
  // No local project for this city: explain, do not offer a button that cannot work.
  await expect(controls.getByTestId('owner-update')).toContainText('open the project you made this city from');
  await expect(controls.getByRole('link')).toHaveCount(0);
  await controls.getByTestId('owner-takedown').click();
  await controls.getByTestId('owner-confirm-takedown').click();
  await expect(page.getByTestId('not-found')).toBeVisible();
  expect(removed).toBe(`Bearer ${TOKEN}`);
  expect(await storedKey(page, ID)).toBeNull();
});

test('the owner is told how to update when the local project is this city', async ({ page }) => {
  await page.route('**/api/cities/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) }));
  await open(page);
  const key = { shareId: ID, editToken: TOKEN, version: 1, responseCount: 5 };
  await putKey(page, ID, key);
  await putKey(page, 'current', key);
  await page.goto(`/c/${ID}`);
  await expect(page.getByTestId('owner-update').getByRole('link', { name: 'Open this city in Form City to publish an update' })).toHaveAttribute('href', '/app');
});

test('a viewer without a key sees no owner controls', async ({ page }) => {
  await page.route('**/api/cities/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) }));
  await open(page, `/c/${ID}`);
  await expect(page.getByTestId('city-summary')).toBeVisible();
  await expect(page.getByTestId('owner-controls')).toHaveCount(0);
});
