import { checkPublishable, parseSnapshot } from '@form-city/core';
import { errorResponse, json, type Env } from './http';
import { hashToken, newEditToken, newShareId, safeEqual, sha256Hex } from './ids';
import { addStored, clientKey, hasStorageRoom, takeCreateQuota } from './quota';

/** Under the 2,000,000-byte D1 row limit, so a snapshot always fits one row (ADR-0007). */
export const MAX_BYTES = 1_500_000;
const SHARE_ID = /^[A-Za-z0-9_-]{22}$/;
const RETRY_AFTER_SECONDS = 60;
/** The create and update answers hold the edit token or the version: no cache may keep them. */
const NO_STORE = { 'Cache-Control': 'no-store' };
/** Smallest new group a viewer may be able to read by subtracting two versions (TM-003). */
const MIN_NEW_RESPONSES = 3;
/** Versions kept per city. Older ones are deleted on update, so a city cannot grow without bound. */
const KEEP_VERSIONS = 2;

interface CityRow {
  share_id: string;
  title: string;
  current_version: number;
  response_count: number | null;
  edit_token_hash: string;
  removed_at: string | null;
}

const notFound = (): Response => errorResponse(404, 'not_found', 'This city was not found.');
const conflict = (): Response => errorResponse(409, 'conflict', 'This city changed while you were saving. Try again.');
const unauthorized = (): Response => errorResponse(401, 'unauthorized', 'The edit key is missing or wrong.');

const tooMany = (): Response => errorResponse(429, 'rate_limited', 'Too many requests. Try again later.', { 'Retry-After': String(RETRY_AFTER_SECONDS) });

async function limited(request: Request, limiter: Env['CREATE_LIMITER']): Promise<Response | null> {
  const { success } = await limiter.limit({ key: clientKey(request.headers.get('CF-Connecting-IP')) });
  return success ? null : tooMany();
}

/** Read the body with a hard byte cap. Returns a Response on any problem. */
async function readBody(request: Request): Promise<{ text: string; bytes: Uint8Array } | Response> {
  if (!(request.headers.get('Content-Type') ?? '').toLowerCase().startsWith('application/json')) {
    return errorResponse(415, 'invalid_snapshot', 'Send the snapshot as application/json.');
  }
  const tooLarge = errorResponse(413, 'too_large', 'The snapshot is larger than 1.5 MB.');
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > MAX_BYTES) return tooLarge;
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        return tooLarge;
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return { text: new TextDecoder().decode(bytes), bytes };
}

/** Body to a validated snapshot. The stored bytes are the validated, rebuilt snapshot, not the raw input. */
async function readSnapshot(request: Request): Promise<{ title: string; responseCount: number; text: string; bytes: Uint8Array } | Response> {
  const body = await readBody(request);
  if (body instanceof Response) return body;
  let raw: unknown;
  try {
    raw = JSON.parse(body.text);
  } catch {
    return errorResponse(400, 'invalid_snapshot', 'The body is not valid JSON.');
  }
  const parsed = parseSnapshot(raw);
  if (!parsed.ok) return errorResponse(400, 'invalid_snapshot', `The snapshot is not valid: ${parsed.error}`);
  // The privacy rules again: a client that skips buildSnapshot must not publish a small group or an exact answer.
  const publishable = checkPublishable(parsed.snapshot);
  if (!publishable.ok) return errorResponse(400, 'invalid_snapshot', `The snapshot breaks a privacy rule: ${publishable.error}`);
  const text = JSON.stringify(parsed.snapshot);
  return { title: parsed.snapshot.title, responseCount: parsed.snapshot.dataset.responseCount, text, bytes: new TextEncoder().encode(text) };
}

export async function createCity(request: Request, env: Env): Promise<Response> {
  const blocked = await limited(request, env.CREATE_LIMITER);
  if (blocked) return blocked;
  // Before the body is read: a refused client costs the Worker almost nothing.
  if (!(await hasStorageRoom(env))) return errorResponse(503, 'storage_full', 'Sharing is paused. Try again later.');
  if (!(await takeCreateQuota(env, request.headers.get('CF-Connecting-IP')))) return tooMany();
  const snap = await readSnapshot(request);
  if (snap instanceof Response) return snap;

  const shareId = newShareId();
  const editToken = newEditToken();
  const tokenHash = await hashToken(editToken);
  const sha = await sha256Hex(snap.bytes);
  const now = new Date().toISOString();
  // One batch is one transaction: the city, its body, and the byte counter all land, or none does.
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO cities (share_id, title, visibility, current_version, response_count, edit_token_hash, created_at, updated_at) VALUES (?, ?, 'unlisted', 1, ?, ?, ?, ?)"
    ).bind(shareId, snap.title, snap.responseCount, tokenHash, now, now),
    env.DB.prepare('INSERT INTO city_versions (share_id, version, body, bytes, sha256, created_at) VALUES (?, 1, ?, ?, ?, ?)').bind(
      shareId, snap.text, snap.bytes.byteLength, sha, now
    ),
    addStored(env, snap.bytes.byteLength)
  ]);
  return json({ shareId, editToken, version: 1 }, 201, NO_STORE);
}

/** The cache key of one version. The version is in the key, so an update never serves an old body. */
const cacheKey = (request: Request, shareId: string, version: number): Request => {
  const url = new URL(request.url);
  return new Request(`${url.origin}/api/cities/${shareId}?v=${version}`);
};

/** If-None-Match: a comma list of validators, each maybe weak (W/). `*` matches any current version. */
function matchesEtag(header: string | null, etag: string): boolean {
  if (!header) return false;
  return header.split(',').some((part) => {
    const tag = part.trim().replace(/^W\//, '');
    return tag === '*' || tag === etag;
  });
}

export async function getCity(request: Request, env: Env, shareId: string): Promise<Response> {
  if (!SHARE_ID.test(shareId)) return notFound();
  // One small D1 read decides everything: a removed or updated city is seen here, before any cached body is used.
  const row = await env.DB.prepare(
    'SELECT v.version, v.sha256 FROM cities c JOIN city_versions v ON v.share_id = c.share_id AND v.version = c.current_version WHERE c.share_id = ? AND c.removed_at IS NULL'
  )
    .bind(shareId)
    .first<{ version: number; sha256: string }>();
  if (!row) return notFound();
  // no-cache + ETag: every view checks with the Worker, so a take-down or an update shows at once. An unchanged city is a cheap 304.
  const etag = `"${row.sha256}"`;
  const headers = { 'Cache-Control': 'public, no-cache', ETag: etag };
  if (matchesEtag(request.headers.get('If-None-Match'), etag)) return new Response(null, { status: 304, headers });
  const key = cacheKey(request, shareId, row.version);
  const cached = await caches.default.match(key);
  if (cached) return new Response(cached.body, { headers: { 'Content-Type': 'application/json', ...headers } });
  const body = await env.DB.prepare('SELECT body FROM city_versions WHERE share_id = ? AND version = ?').bind(shareId, row.version).first<{ body: string }>();
  if (!body) return notFound();
  // A version never changes, so the edge copy is immutable. It is only used after the D1 check above.
  try {
    await caches.default.put(key, new Response(body.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=31536000, immutable' } }));
  } catch {
    // The cache is an optimization. A failed put must not fail the read.
  }
  return new Response(body.body, { headers: { 'Content-Type': 'application/json', ...headers } });
}

/** Load a live city and check the bearer token. Returns the row, or the error response. */
async function authorize(request: Request, env: Env, shareId: string, allowRemoved = false): Promise<CityRow | Response> {
  if (!SHARE_ID.test(shareId)) return notFound();
  const row = await env.DB.prepare('SELECT share_id, title, current_version, response_count, edit_token_hash, removed_at FROM cities WHERE share_id = ?')
    .bind(shareId)
    .first<CityRow>();
  if (!row || (row.removed_at && !allowRemoved)) return notFound();
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  // A removed city looks missing to anybody without the key.
  const denied = row.removed_at ? notFound : unauthorized;
  if (!token) return denied();
  // Compare hashes: both sides are fixed-length hex, so the compare leaks nothing about the token.
  return safeEqual(await hashToken(token), row.edit_token_hash) ? row : denied();
}

export async function updateCity(request: Request, env: Env, shareId: string): Promise<Response> {
  const blocked = await limited(request, env.UPDATE_LIMITER);
  if (blocked) return blocked;
  const city = await authorize(request, env, shareId);
  if (city instanceof Response) return city;
  // If-Match is the version the client last saw. A client that sends none overwrites whatever is current.
  const ifMatch = request.headers.get('If-Match');
  if (ifMatch !== null) {
    const base = /^\s*(?:W\/)?"?(\d{1,9})"?\s*$/.exec(ifMatch);
    if (!base) return errorResponse(400, 'invalid_snapshot', 'If-Match must be a version number.');
    if (Number(base[1]) !== city.current_version) return conflict();
  }
  const snap = await readSnapshot(request);
  if (snap instanceof Response) return snap;
  // TM-003: two versions that differ by 1 or 2 responses let a viewer read those respondents.
  if (city.response_count !== null) {
    const added = Math.abs(snap.responseCount - city.response_count);
    if (added > 0 && added < MIN_NEW_RESPONSES) return errorResponse(400, 'invalid_snapshot', `The response count may change by 0 or by ${MIN_NEW_RESPONSES} or more, not by ${added}.`);
  }

  const version = city.current_version + 1;
  const sha = await sha256Hex(snap.bytes);
  const now = new Date().toISOString();
  // Every write applies only while the city is still at the version this request read. A request that lost a race
  // changes no row: the insert and the counter are skipped and the update matches nothing. No error message is parsed.
  const stillCurrent = 'EXISTS (SELECT 1 FROM cities WHERE share_id = ? AND current_version = ?)';
  const oldest = version - KEEP_VERSIONS;
  const [inserted, , updated] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO city_versions (share_id, version, body, bytes, sha256, created_at) SELECT ?, ?, ?, ?, ?, ? WHERE ${stillCurrent}`).bind(
      shareId, version, snap.text, snap.bytes.byteLength, sha, now, shareId, city.current_version
    ),
    env.DB.prepare(`UPDATE counters SET value = value + ? WHERE name = 'stored_bytes' AND ${stillCurrent}`).bind(snap.bytes.byteLength, shareId, city.current_version),
    env.DB.prepare('UPDATE cities SET title = ?, current_version = ?, response_count = ?, updated_at = ? WHERE share_id = ? AND current_version = ?').bind(
      snap.title, version, snap.responseCount, now, shareId, city.current_version
    ),
    // Prune in the same transaction: older versions go, and their bytes come off the counter. Safe for a loser too:
    // the city is already past these versions, and a second run finds nothing to remove.
    env.DB.prepare("UPDATE counters SET value = value - (SELECT COALESCE(SUM(bytes), 0) FROM city_versions WHERE share_id = ? AND version <= ?) WHERE name = 'stored_bytes'").bind(
      shareId, oldest
    ),
    env.DB.prepare('DELETE FROM city_versions WHERE share_id = ? AND version <= ?').bind(shareId, oldest)
  ]);
  if (inserted?.meta.changes !== 1 || updated?.meta.changes !== 1) return conflict();
  return json({ version }, 200, NO_STORE);
}

export async function deleteCity(request: Request, env: Env, shareId: string): Promise<Response> {
  const blocked = await limited(request, env.UPDATE_LIMITER);
  if (blocked) return blocked;
  // A removed city is allowed here with the right key. Idempotent.
  const city = await authorize(request, env, shareId, true);
  if (city instanceof Response) return city;

  // One transaction: mark removed, take the bytes off the counter, drop the bodies. A second call finds nothing left.
  await env.DB.batch([
    env.DB.prepare('UPDATE cities SET removed_at = COALESCE(removed_at, ?) WHERE share_id = ?').bind(new Date().toISOString(), shareId),
    env.DB.prepare("UPDATE counters SET value = value - (SELECT COALESCE(SUM(bytes), 0) FROM city_versions WHERE share_id = ?) WHERE name = 'stored_bytes'").bind(shareId),
    env.DB.prepare('DELETE FROM city_versions WHERE share_id = ?').bind(shareId)
  ]);
  return new Response(null, { status: 204 });
}
