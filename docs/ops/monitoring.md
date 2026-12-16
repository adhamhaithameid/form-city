# Monitoring

Form City reports crashes to Sentry and four usage events to PostHog. Both are **off by default**.
The rule from `CLAUDE.md` applies: never send dataset contents, answers, share tokens, or API keys.

## Turn it on

Set these variables when you build `apps/web`. They are public by design: they ship in the bundle.

| Variable | Meaning |
| --- | --- |
| `PUBLIC_SENTRY_DSN` | Sentry DSN (`https://KEY@HOST/PROJECT`). Empty means no error reports. |
| `PUBLIC_POSTHOG_KEY` | PostHog project key. Empty means no product events. |
| `PUBLIC_POSTHOG_HOST` | Optional. Default `https://eu.i.posthog.com`. |

With both keys empty, the sender code is not even downloaded. The e2e test `monitoring.test.ts` checks that no request goes to Sentry or PostHog.
**The owner must turn on "discard client IP" in both services.** Sentry: project setting "Prevent Storing of IP Addresses". PostHog: project setting "Discard client IP data". The app cannot enforce this from the browser.

The visitor can opt out: the app sends nothing when `navigator.doNotTrack` is `1` or Global Privacy Control is on.

## What is sent

- **Sentry:** one event per uncaught error or rejected promise (at most 10 per page load). It holds the error type (for example `TypeError`), the stack frames (function, file, line, column), the page URL as `origin + path`, and a random event id.
- **PostHog:** only these events. Each property is checked against an allowlist.

| Event | Properties |
| --- | --- |
| `city_built` | `rows_bucket` (`1-9`, `10-99`, `100-999`, `1000-9999`, `10000+`), `questions` (count, at most 999) |
| `share_published` | none |
| `share_viewed` | none |
| `import_failed` | `reason`: `too_large`, `one_column`, `no_rows`, `no_header`, `unreadable`, `empty_input`, `other` |

PostHog gets a random id that lives in memory and ends with the page. No person profile, no geo lookup, no cookies, no storage, no autocapture, no session replay.

## What is never sent

- The URL fragment. The recovery key lives there (`#key=...`).
- The query string, edit tokens, and share ids. `/c/<id>` becomes `/c/:id`.
- Error messages. They can hold cell text, in any language. Only the error type and stack frames remain.
- Request bodies, headers, cookies, breadcrumbs (none are collected), and user data.
- File names, titles, answers, and any event or property outside the allowlist.

All of this is enforced in one place, `apps/web/src/lib/telemetry/scrub.ts`. The senders build a fixed shape from it and copy nothing else. Tests: `scrub.test.ts`, `index.test.ts`.

## Why no vendor SDK

`@sentry/browser` and `posthog-js` collect more by default (breadcrumbs with DOM text, autocapture, storage). Each needs a scrubbing layer to be safe, and each adds tens of kilobytes. Two `fetch` senders are about 60 lines, add no dependency, and cannot collect what we did not write. If we need source maps, sampling, or replay later, add `@sentry/browser` behind the same `telemetry` module.

## Worker logs

`apps/worker/wrangler.jsonc` turns on Workers Logs. The automatic request log is off (`invocation_logs: false`) because it holds the full URL, which has the share id.
The Worker writes one JSON line per request: `method`, `route` (a pattern such as `/api/cities/:shareId`), `status`, `ms`, and the error name after a 500. There is no Sentry in the Worker.
