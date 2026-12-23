import { parseDsn, sanitizeProps, scrubEvent, scrubExceptionValue } from './scrub';

export interface Config {
  sentryDsn: string;
  posthogKey: string;
  posthogHost: string;
}

const MAX_ERRORS = 10; // per page load: a render loop must not flood the quota
const MAX_EVENTS = 50;

/**
 * Two small senders over `fetch`: Sentry envelopes and PostHog `/capture/`.
 * No SDK, so nothing is collected that we did not build here: no cookies, no storage, no autocapture,
 * no session replay, no breadcrumbs. The distinct id lives in memory and ends with the page.
 */
export function createSender(cfg: Config, doFetch: typeof fetch, pageUrl: () => string) {
  const sentry = cfg.sentryDsn ? parseDsn(cfg.sentryDsn) : null;
  const distinctId = crypto.randomUUID();
  let errors = 0;
  let events = 0;

  const post = (url: string, body: string) => {
    // Plain text keeps it a simple request (no preflight). Telemetry never throws into the app.
    try {
      void doFetch(url, { method: 'POST', body, keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => undefined);
    } catch {
      // A synchronous failure must not reach the app either.
    }
  };

  return {
    error(err: unknown) {
      // Never throws: this runs inside error handlers, and a throw would report itself again.
      try {
        if (!sentry || errors >= MAX_ERRORS) return;
        const { type, frames } = scrubExceptionValue(err);
        if (type === 'NonError' && frames.length === 0) return; // cross-origin "Script error." and the like: nothing to learn
        errors++;
        const event = {
          ...scrubEvent({ exception: { values: [{ type, stacktrace: { frames } }] }, request: { url: pageUrl() } }),
          event_id: crypto.randomUUID().replaceAll('-', ''),
          timestamp: Date.now() / 1000,
          platform: 'javascript',
          level: 'error'
        };
        const envelope = [JSON.stringify({ event_id: event.event_id, sent_at: new Date().toISOString(), dsn: sentry.dsn }), JSON.stringify({ type: 'event' }), JSON.stringify(event)].join('\n');
        post(sentry.url, envelope);
      } catch {
        // Telemetry must not break the app.
      }
    },
    event(name: string, props: Record<string, unknown> = {}) {
      if (!cfg.posthogKey || events >= MAX_EVENTS) return;
      const clean = sanitizeProps(name, props);
      if (!clean) return;
      events++;
      const body = { api_key: cfg.posthogKey, event: name, distinct_id: distinctId, timestamp: new Date().toISOString(), properties: { ...clean, $process_person_profile: false, $geoip_disable: true } };
      post(`${cfg.posthogHost.replace(/\/$/, '')}/capture/`, JSON.stringify(body));
    }
  };
}
export type Sender = ReturnType<typeof createSender>;

/** Report uncaught errors and rejected promises. Only the error object goes on: the scrubber drops its message. */
export function listen(target: EventTarget, onError: (err: unknown) => void) {
  target.addEventListener('error', (e) => onError((e as Omit<ErrorEvent, 'error'> & { error: unknown }).error));
  target.addEventListener('unhandledrejection', (e) => onError((e as Omit<PromiseRejectionEvent, 'reason'> & { reason: unknown }).reason));
}
