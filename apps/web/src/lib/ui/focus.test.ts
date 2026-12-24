import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { homeFocus, remember, takeFocus } from './focus';

/** As much of an element as the focus needs. */
class El {
  tabIndex = 0;
  isConnected = true;
  shown = true;
  dataset: { testid?: string } = {};
  constructor(testid?: string, private inPanel = false) { if (testid) this.dataset.testid = testid; }
  hasAttribute = () => false;
  closest = (q: string) => (q.startsWith('button') || this.inPanel ? this : null);
  checkVisibility = () => this.shown;
  focus() { page.activeElement = this; }
}
let page: { body: El; activeElement: El | null; querySelector: (q: string) => El | null };
const main = new El('main');
let twin: El | null;
const goTo = (el: El) => remember({ target: el } as unknown as FocusEvent);
const open = (el: El) => takeFocus(el as unknown as HTMLElement);

beforeEach(() => {
  twin = null;
  const body = new El();
  page = { body, activeElement: body, querySelector: (q) => (q === 'main' ? main : twin) };
  vi.stubGlobal('document', page);
  vi.stubGlobal('Element', El);
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => f());
});
afterEach(() => vi.unstubAllGlobals());

test('a panel takes the focus, and the button that opened it gets it back', () => {
  const [button, panel] = [new El('table-toggle'), new El('table', true)];
  goTo(button);
  const close = open(panel);
  expect(page.activeElement).toBe(panel);
  expect(panel.tabIndex).toBe(-1);
  goTo(new El('inside', true)); // the focus moves in the panel: that is not the way back
  page.activeElement = page.body; // the browser does this when the panel goes away
  close();
  expect(page.activeElement).toBe(button);
});

test('a button that was made again is found by its name, and one that is gone gives the focus to the page', () => {
  const [button, again] = [new El('mode-walk'), new El('mode-walk')];
  goTo(button);
  const close = open(new El('explore', true));
  Object.assign(button, { isConnected: false });
  twin = again;
  page.activeElement = page.body;
  close();
  expect(page.activeElement).toBe(again);
  again.shown = false;
  page.activeElement = page.body;
  close();
  expect(page.activeElement).toBe(main);
});

test('a person who already chose another button keeps it', () => {
  goTo(new El('a'));
  const close = open(new El('panel', true));
  const other = new El('b');
  page.activeElement = other;
  close();
  expect(page.activeElement).toBe(other);
});

test('a panel that never took the focus gives it to the page', () => {
  homeFocus()();
  expect(page.activeElement).toBe(main);
});
