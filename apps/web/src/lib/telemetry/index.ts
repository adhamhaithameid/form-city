import type { Config, Sender } from './sender';

declare const __SENTRY_DSN__: string; // set in vite.config.ts from PUBLIC_SENTRY_DSN
declare const __POSTHOG_KEY__: string; // from PUBLIC_POSTHOG_KEY
declare const __POSTHOG_HOST__: string; // from PUBLIC_POSTHOG_HOST

const fromBuild: Config = { sentryDsn: __SENTRY_DSN__, posthogKey: __POSTHOG_KEY__, posthogHost: __POSTHOG_HOST__ || 'https://eu.i.posthog.com' };

/** Honors Do Not Track and Global Privacy Control. */
export function optedOut(nav: Pick<Navigator, 'doNotTrack'> & { globalPrivacyControl?: boolean } = navigator): boolean {
  return nav.doNotTrack === '1' || nav.doNotTrack === 'yes' || nav.globalPrivacyControl === true;
}

/**
 * Off unless a key is set at build time and the visitor has not opted out. When off, nothing is imported or sent.
 * The sender loads on demand, so the main bundle does not change.
 */
export function createTelemetry(cfg: Config, isOptedOut: () => boolean = optedOut, load: () => Promise<typeof import('./sender')> = () => import('./sender')) {
  const on = Boolean(cfg.sentryDsn || cfg.posthogKey);
  let sender: Promise<Sender | null> | null = null;
  const get = () => {
    if (!on || isOptedOut()) return null;
    sender ??= load()
      .then((m) => {
        const s = m.createSender(cfg, (input, init) => fetch(input, init), () => location.href);
        m.listen(window, (err) => s.error(err));
        return s;
      })
      .catch(() => null);
    return sender;
  };
  return {
    enabled: () => on && !isOptedOut(),
    init: () => void get(),
    track: (name: string, props?: Record<string, unknown>) => void get()?.then((s) => s?.event(name, props)),
    captureError: (err: unknown) => void get()?.then((s) => s?.error(err))
  };
}

export const telemetry = createTelemetry(fromBuild);
export { bucketRows } from './scrub';
