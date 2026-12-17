import type { Env } from './http';

/** Creates per client per UTC day. A client is an IPv4 address or an IPv6 /64. */
export const CLIENT_DAILY_CAP = 50;
/** Requests with no CF-Connecting-IP share one bucket, so it is stricter. */
export const NO_IP_DAILY_CAP = 20;
/** Creates per UTC day for the whole service. The backstop for many clients. 500 x 1.5 MB is 750 MB a day at worst (ADR-0007). */
export const GLOBAL_DAILY_CAP = 500;
/** Stored snapshot bytes above which creates are refused: 60% of the 5 GB D1 free limit (ADR-0007). */
export const STORAGE_LIMIT_BYTES = 3_000_000_000;

const GLOBAL_KEY = '*';
const NO_IP_KEY = 'no-ip';

export const today = (): string => new Date().toISOString().slice(0, 10);

/** The quota key of a client: the IPv4 address, the first 64 bits of an IPv6 address, or a bucket for no address. */
export function clientKey(ip: string | null): string {
  if (!ip) return NO_IP_KEY;
  // An IPv4 address in IPv6 form (::ffff:a.b.c.d) is the same client as the plain IPv4 address.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return (mapped[1] as string).slice(0, 45);
  if (!ip.includes(':')) return ip.slice(0, 45);
  const [head = '', tail] = ip.toLowerCase().split('::');
  const first = head === '' ? [] : head.split(':');
  const last = tail === undefined || tail === '' ? [] : tail.split(':');
  const groups = tail === undefined ? first : [...first, ...Array<string>(Math.max(0, 8 - first.length - last.length)).fill('0'), ...last];
  const prefix = groups.slice(0, 4).map((g) => parseInt(g || '0', 16));
  return prefix.some(Number.isNaN) ? ip.slice(0, 45) : `${prefix.map((n) => n.toString(16)).join(':')}::/64`;
}

const bump = (env: Env, day: string, key: string): D1PreparedStatement =>
  env.DB.prepare('INSERT INTO usage (day, key, count) VALUES (?, ?, 1) ON CONFLICT (day, key) DO UPDATE SET count = count + 1 RETURNING count').bind(day, key);

/**
 * Count one create against the client and the global total. Returns false when a daily cap is used up.
 * A refused client does not touch the global count: one client cannot use up the global cap for everybody.
 */
export async function takeCreateQuota(env: Env, ip: string | null): Promise<boolean> {
  const day = today();
  const key = clientKey(ip);
  // Old days are not needed. Deleting them here keeps the table small with no scheduled job.
  const [mine] = await env.DB.batch<{ count: number }>([bump(env, day, key), env.DB.prepare('DELETE FROM usage WHERE day < ?').bind(day)]);
  if ((mine?.results[0]?.count ?? 0) > (ip ? CLIENT_DAILY_CAP : NO_IP_DAILY_CAP)) return false;
  const all = await bump(env, day, GLOBAL_KEY).first<{ count: number }>();
  return (all?.count ?? 0) <= GLOBAL_DAILY_CAP;
}

export const STORED_BYTES = 'stored_bytes';

/** SQL that adds `delta` to the stored-bytes counter. It is part of the same batch as the write it counts. */
export const addStored = (env: Env, delta: number): D1PreparedStatement =>
  env.DB.prepare('INSERT INTO counters (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = value + excluded.value').bind(STORED_BYTES, delta);

/** True while stored snapshots stay under the limit. One row read. */
export async function hasStorageRoom(env: Env): Promise<boolean> {
  const row = await env.DB.prepare('SELECT value FROM counters WHERE name = ?').bind(STORED_BYTES).first<{ value: number }>();
  return (row?.value ?? 0) <= STORAGE_LIMIT_BYTES;
}
