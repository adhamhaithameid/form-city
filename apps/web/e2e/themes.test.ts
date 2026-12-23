import { expect, test, type Page } from '@playwright/test';
import { open, reload } from './helpers';

const KEY = 'sk-ant-test-0123456789abcdefghijkl';
const COMMENT = '#district-1/question-2';

/** A service that groups the answers by their first word, and remembers what it got. */
async function fakeService(page: Page, status = 200) {
  const got: { body: string; auth: string | undefined }[] = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const body = request.postData() ?? '';
    got.push({ body, auth: request.headers().authorization });
    const text = (JSON.parse(body) as { messages: { content: string }[] }).messages[0]!.content;
    const lines = [...text.matchAll(/^(\d+)\. (\S+)/gm)].map((m) => ({ n: Number(m[1]), word: m[2]! }));
    const words = [...new Set(lines.map((l) => l.word))];
    const reply = { themes: words.map((w, i) => ({ id: `x${i}`, label: `About ${w}`, description: '' })), assignments: lines.map((l) => ({ answer: l.n, themes: [`x${words.indexOf(l.word)}`] })) };
    await route.fulfill({
      status, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
      body: JSON.stringify(status === 200 ? { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: JSON.stringify(reply) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } : { type: 'error', error: { type: 'authentication_error', message: 'no' } })
    });
  });
  return got;
}

async function survey(page: Page, how: 'themes-open' | 'sort-open' = 'themes-open') {
  await open(page);
  await page.getByTestId('menu-button').click();
  await page.getByTestId('import').click();
  const wizard = page.getByTestId('wizard');
  await wizard.getByLabel('Paste cells').check();
  await wizard.getByTestId('paste').fill('Drink,Comment\ntea,wifi is slow\ntea,wifi drops all day\nlatte,queue is long mail me at sara@example.com\nlatte,queue again');
  await wizard.getByTestId('next').click();
  await wizard.getByLabel('Type of Comment').selectOption('text');
  await wizard.getByTestId('next').click();
  await wizard.getByTestId('build').click();
  await expect(wizard).toBeHidden();
  await page.evaluate((h) => (location.hash = h), COMMENT);
  await page.getByTestId(how).click();
}

test('nothing is sent before the owner agrees, and then only clean answers go to one place', async ({ page }) => {
  const got = await fakeService(page);
  const elsewhere: string[] = [];
  page.on('request', (r) => { const { host, protocol } = new URL(r.url()); if (protocol.startsWith('http') && !host.startsWith('localhost') && host !== 'api.anthropic.com') elsewhere.push(host); });
  await survey(page);
  const dialog = page.getByTestId('themes-dialog');
  await expect(dialog).toContainText('api.anthropic.com');
  await dialog.getByText('See the text that is sent').click();
  await expect(dialog.getByTestId('themes-sent')).toContainText('mail me at [email]');
  await dialog.getByTestId('themes-run').click();
  await expect(dialog.getByTestId('themes-error')).toContainText('not a Claude API key');
  await dialog.getByTestId('themes-key').fill(KEY);
  await dialog.getByTestId('themes-run').click();
  await expect(dialog.getByTestId('themes-error')).toContainText('Tick the box first');
  expect(got).toHaveLength(0);

  await dialog.getByTestId('themes-agree').check();
  await dialog.getByTestId('themes-run').click();
  await expect(dialog.getByTestId('themes-list').getByRole('listitem')).toHaveCount(2);
  expect(got).toHaveLength(1);
  expect(got[0]!.auth).toBe(`Bearer ${KEY}`);
  expect(got[0]!.body).not.toMatch(/sara@example\.com|latte/); // no contact detail, and no other column
  expect(elsewhere).toEqual([]);
  // The key was not kept: the box was not ticked. It is in no saved city.
  expect(await page.evaluate((k) => JSON.stringify({ ...localStorage }).includes(k), KEY)).toBe(false);
});

test('themes become towers, the owner can change them, and a reload gives the same ones with no new call', async ({ page }) => {
  const got = await fakeService(page);
  await survey(page);
  const dialog = page.getByTestId('themes-dialog');
  await dialog.getByTestId('themes-key').fill(KEY);
  await dialog.getByTestId('themes-agree').check();
  await dialog.getByTestId('themes-run').click();
  const names = dialog.getByTestId('themes-list').getByRole('textbox');
  await expect(names).toHaveCount(2);
  await names.first().fill('Slow internet');
  await names.first().press('Tab');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('themes')).toContainText('Slow internet');
  await expect(page.getByTestId('themes').getByRole('listitem')).toHaveCount(2);
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved');
  await reload(page);
  await expect(page.getByTestId('themes')).toContainText('Slow internet', { timeout: 20000 });
  expect(got).toHaveLength(1);

  await page.getByTestId('themes-open').click();
  await page.getByTestId('themes-dialog').getByRole('combobox', { name: /^Merge/ }).first().selectOption({ index: 1 });
  await expect(page.getByTestId('themes-list').getByRole('listitem')).toHaveCount(1);
  await page.getByTestId('themes-remove').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('themes')).toContainText('wifi'); // the common words are back
});

test('a wrong key gives a clear message, and nothing changes', async ({ page }) => {
  await fakeService(page, 401);
  await survey(page);
  const dialog = page.getByTestId('themes-dialog');
  await dialog.getByTestId('themes-key').fill(KEY);
  await dialog.getByTestId('themes-agree').check();
  await dialog.getByTestId('themes-run').click();
  await expect(dialog.getByTestId('themes-error')).toContainText('did not accept this key');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('themes')).toContainText('wifi');
});

test('sort by hand: every answer goes into a group with the keys, no request is made, and the city follows', async ({ page }) => {
  const elsewhere: string[] = [];
  page.on('request', (r) => { const { host, protocol } = new URL(r.url()); if (protocol.startsWith('http') && !host.startsWith('localhost')) elsewhere.push(host); });
  await survey(page, 'sort-open');
  const dialog = page.getByTestId('sort-dialog');
  await expect(dialog.getByTestId('sort-group')).toHaveCount(3);
  await expect(dialog.getByTestId('sort-list').getByRole('listitem')).toHaveCount(4); // all answers are in view
  await expect(dialog.getByTestId('sort-answer')).toContainText('wifi is slow');
  await page.keyboard.press('3');
  await expect(dialog.getByTestId('sort-answer')).toContainText('wifi drops all day'); // the next one comes by itself
  await page.keyboard.press('3');
  await page.keyboard.press('Backspace'); // a mistake
  await expect(dialog.getByTestId('sort-progress')).toHaveText('1 of 4 sorted');
  await page.keyboard.press('1');
  await dialog.getByTestId('sort-edit').click();
  await dialog.getByTestId('sort-new').fill('Idea');
  await page.keyboard.press('Enter');
  await dialog.getByTestId('sort-group').filter({ hasText: 'Idea' }).click();
  await dialog.getByTestId('sort-group').filter({ hasText: 'Reject' }).click();
  await expect(dialog.getByTestId('sort-progress')).toHaveText('4 of 4 sorted');
  await dialog.getByTestId('sort-show').selectOption({ label: 'Reject' });
  await expect(dialog.getByTestId('sort-list').getByRole('listitem')).toHaveCount(2);
  await dialog.getByTestId('sort-done').click();
  const bars = page.getByTestId('themes');
  await expect(bars.getByRole('listitem')).toHaveCount(3);
  await expect(bars.getByRole('listitem').first()).toContainText('Reject');
  await expect(bars.getByRole('listitem').first()).toContainText('50%');
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved');
  await reload(page);
  await expect(page.getByTestId('themes')).toContainText('Idea', { timeout: 20000 });
  await page.getByTestId('sort-open').click(); // go on, then start again
  await page.getByTestId('sort-clear').click();
  await page.keyboard.press('Escape'); // closing keeps the change
  await expect(page.getByTestId('themes')).toContainText('wifi');
  expect(elsewhere).toEqual([]);
});
