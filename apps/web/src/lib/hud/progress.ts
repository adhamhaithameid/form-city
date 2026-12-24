/** The number in the loader: how much of the page is ready, and about how many seconds are left. Loader.svelte shows it. */

/** Files are the first part, and app.html counts them up to this number. The rest is the work of this computer. */
export const FILES = 55;

/** About how long it still takes, when `percent` took `seconds`. Empty while it is too early to say. */
export const timeLeft = (percent: number, seconds: number) => (percent < 15 || percent >= 100 || seconds < 0.8 ? '' : `≈ ${Math.max(1, Math.ceil((seconds * (100 - percent)) / percent))} s`);

let most = 0;
/** The number never goes back. CSS reads both texts, so app.html can write them before this page runs. */
export function progress(percent: number) {
  if (percent <= most) return;
  most = percent;
  (window as { __fcReady?: boolean }).__fcReady = true; // app.html stops its count
  const { style } = document.documentElement;
  style.setProperty('--fc-load', `"${Math.round(percent)}%"`);
  style.setProperty('--fc-left', `"${timeLeft(percent, performance.now() / 1000)}"`);
}
