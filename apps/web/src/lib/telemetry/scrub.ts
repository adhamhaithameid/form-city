/**
 * Pure scrubbers. Everything that leaves the browser passes through here.
 * Rule: send a fixed shape that we build, never a copy of what the SDK or the page gave us.
 * Never sent: URL fragment (holds the recovery key), query string, share ids, messages (may hold cell text),
 * request data, breadcrumbs, user data.
 */

/** Product events. Anything else is dropped. */
export const EVENTS = ['city_built', 'share_published', 'share_viewed', 'import_failed'] as const;
export type EventName = (typeof EVENTS)[number];

export const IMPORT_REASONS = ['too_large', 'one_column', 'no_rows', 'no_header', 'unreadable', 'empty_input', 'other'] as const;
const BUCKETS = ['0', '1-9', '10-99', '100-999', '1000-9999', '10000+'];

export function bucketRows(n: number): string {
  if (!(n >= 1)) return '0';
  if (n < 10) return '1-9';
  if (n < 100) return '10-99';
  if (n < 1000) return '100-999';
  if (n < 10000) return '1000-9999';
  return '10000+';
}

const clampCount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(999, Math.max(0, Math.trunc(v))) : 0);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | 'other' => (list.includes(v as T) ? (v as T) : 'other');

/** Keep only the allowlisted properties of an allowlisted event. Returns null for any other event. */
export function sanitizeProps(name: string, props: Record<string, unknown>): Record<string, string | number> | null {
  switch (name) {
    case 'city_built':
      return { rows_bucket: oneOf(props.rows_bucket, BUCKETS), questions: clampCount(props.questions) };
    case 'import_failed':
      return { reason: oneOf(props.reason, IMPORT_REASONS) };
    case 'share_published':
    case 'share_viewed':
      return {};
    default:
      return null;
  }
}

/** A path segment that looks like an id or token: 20 or more URL-safe characters. */
const ID_LIKE = /^[A-Za-z0-9_-]{20,}$/;

/** Origin and path only. No query, no fragment. `/c/<id>` becomes `/c/:id`. Empty string if not a URL. */
export function scrubUrl(input: unknown): string {
  if (typeof input !== 'string') return '';
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return '';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
  const parts = url.pathname.split('/').map((s) => (ID_LIKE.test(s) ? ':id' : s));
  const ci = parts.indexOf('c');
  if (ci >= 0 && parts[ci + 1]) parts[ci + 1] = ':id';
  return url.origin + parts.join('/');
}

export interface Frame {
  function?: string;
  filename: string;
  lineno: number;
  colno: number;
}

const V8 = /^\s*at (?:(.*?) \()?(.+?):(\d+):(\d+)\)?\s*$/;
const GECKO = /^(.*?)@(.+?):(\d+):(\d+)\s*$/;
const NAME = /^[A-Za-z0-9_$.<>\s[\]]{1,80}$/;

function parseFrame(line: string): Frame | null {
  const m = V8.exec(line) ?? GECKO.exec(line);
  if (!m) return null;
  const filename = scrubUrl(m[2]);
  if (!filename) return null;
  const fn = m[1]?.trim();
  return { ...(fn && NAME.test(fn) ? { function: fn } : {}), filename, lineno: Number(m[3]), colno: Number(m[4]) };
}

/** Error type and stack frames only. The message is dropped: it can hold cell text. Frames are oldest first. */
export function scrubExceptionValue(err: unknown): { type: string; frames: Frame[] } {
  if (!(err instanceof Error)) return { type: 'NonError', frames: [] };
  const type = /^[A-Za-z]{1,40}$/.test(err.name) ? err.name : 'Error';
  const frames = (typeof err.stack === 'string' ? err.stack.split('\n') : []).map(parseFrame).filter((f): f is Frame => f !== null);
  return { type, frames: frames.reverse() };
}

interface EventIn {
  exception?: { values?: { type?: unknown; stacktrace?: { frames?: Partial<Record<keyof Frame, unknown>>[] } }[] };
  request?: { url?: unknown };
  release?: unknown;
  environment?: unknown;
  [key: string]: unknown;
}
export interface EventOut {
  exception?: { values: { type: string; stacktrace: { frames: Frame[] } }[] };
  request?: { url: string };
  release?: string;
  environment?: string;
}

const short = (v: unknown) => (typeof v === 'string' && /^[\w.@+-]{1,64}$/.test(v) ? v : undefined);

/** Rebuild an error event from known safe fields. Unknown fields (message, breadcrumbs, user, extra, request data) are not copied. */
export function scrubEvent(event: EventIn): EventOut {
  const out: EventOut = {};
  const values = event.exception?.values;
  if (Array.isArray(values)) {
    out.exception = {
      values: values.map((v) => ({
        type: typeof v.type === 'string' && /^[A-Za-z]{1,40}$/.test(v.type) ? v.type : 'Error',
        stacktrace: {
          frames: (v.stacktrace?.frames ?? []).flatMap((f) => {
            const filename = scrubUrl(f.filename);
            if (!filename) return [];
            const fn = typeof f.function === 'string' && NAME.test(f.function) ? { function: f.function } : {};
            return [{ ...fn, filename, lineno: Number(f.lineno) || 0, colno: Number(f.colno) || 0 }];
          })
        }
      }))
    };
  }
  const url = scrubUrl(event.request?.url);
  if (url) out.request = { url };
  const release = short(event.release);
  if (release) out.release = release;
  const environment = short(event.environment);
  if (environment) out.environment = environment;
  return out;
}

/** `https://KEY@HOST/PROJECT` -> the envelope URL. Null for anything else. */
export function parseDsn(dsn: string): { url: string; dsn: string } | null {
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\//, '');
    if (u.protocol !== 'https:' || !u.username || !/^\d+$/.test(project)) return null;
    return { url: `https://${u.host}/api/${project}/envelope/?sentry_key=${encodeURIComponent(u.username)}&sentry_version=7`, dsn };
  } catch {
    return null;
  }
}
