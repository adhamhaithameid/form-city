/**
 * The way of the focus. A panel that covers or replaces a part of the page takes the focus when it opens, and gives it
 * back when it closes. Without this, a person with a keyboard or a screen reader starts at the top of the page each time.
 * A `<dialog>` does it by itself. These functions are for everything else.
 */
let last: HTMLElement | null = null;

/**
 * The page calls this for every focus and every click: when a panel opens, the button that opened it can already be gone.
 * The clicks are for Safari, which does not give the focus to a button that you click.
 */
export function remember(e: Event): void {
  const at = e.target instanceof Element ? e.target.closest<HTMLElement>('button, a, input, select, summary, [tabindex]') : null;
  if (at && !at.closest('[data-focus], dialog, [popover]')) last = at;
}

/** The same button, or the new one with its name: Svelte makes the toolbar again after a walk. With neither, the page. */
function find(el: HTMLElement | null): HTMLElement | null {
  const twin = el?.dataset.testid && document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(el.dataset.testid)}"]`);
  return [el, twin].find((x) => x && x.isConnected && x.checkVisibility()) || document.querySelector('main');
}

/** When the panel is gone and took the focus with it. A click on another button keeps its focus. */
function giveBack(from: HTMLElement | null): void {
  requestAnimationFrame(() => {
    if (document.activeElement === null || document.activeElement === document.body) find(from)?.focus({ preventScroll: true });
  });
}

/** For `{@attach takeFocus}`. Give the element `data-focus`. It takes the focus itself, so a reader hears its name first. */
export function takeFocus(el: HTMLElement): () => void {
  const from = last;
  if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
  el.focus({ preventScroll: true });
  return () => giveBack(from);
}

/** For a panel that does not take the focus: when it closes with the focus in it, the page itself gets it, so the keys go on. */
export const homeFocus = () => () => giveBack(null);
