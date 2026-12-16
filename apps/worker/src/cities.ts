import { checkPublishable, parseSnapshot } from '@form-city/core';
import { errorResponse, json, type Env } from './http';
import { hashToken, newEditToken, newShareId, safeEqual, sha256Hex } from './ids';
import { clientKey, takeCreateQuota } from './quota';

export const MAX_BYTES = 5 * 1024 * 1024;
const SHARE_ID = /^[A-Za-z0-9_-]{22}$/;
const RETRY_AFTER_SECONDS = 60;
/** Versions kept per city. Older ones are deleted on update, so a city cannot grow without bound. */
const KEEP_VERSIONS = 2;

interface CityRow {
  share_id: string;
  title: string;
  current_version: number;
  edit_token_hash: string;
  removed_at: string | null;
}

// A unique key per write: two concurrent updates must never overwrite each other's object. D1 records which key is live.
const r2Key = (shareId: string, version: number): string => `cities/${shareId}/v${version}-${newShareId().slice(0, 8)}.json`;

const notFound = (): Response => errorResponse(404, 'not_found', 'This city was not found.');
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
  const tooLarge = errorResponse(413, 'too_large', 'The snapshot is larger than 5 MB.');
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
async function readSnapshot(request: Request): Promise<{ title: string; bytes: Uint8Array } | Response> {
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
  return { title: parsed.snapshot.title, bytes: new TextEncoder().encode(JSON.stringify(parsed.snapshot)) };
}

function versionInsert(env: Env, shareId: string, version: number, key: string, bytes: Uint8Array, sha: string, now: string): D1PreparedStatement {
  return env.DB.prepare('INSERT INTO city_versions (share_id, version, r2_key, bytes, sha256, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(
    shareId,
    version,
    key,
    bytes.byteLength,
    sha,
    now
  );
}

/**
 * Write the R2 object, then the D1 batch. If the batch fails, or `refused` says it changed nothing, the object is deleted.
 * `refused` gets the batch results. It is how an update notices that it lost a race.
 */
async function store(
  env: Env,
  shareId: string,
  version: number,
  bytes: Uint8Array,
  statements: (key: string, sha: string, now: string) => D1PreparedStatement[],
  refused: (results: D1Result[]) => boolean = () => false
): Promise<boolean> {
  const key = r2Key(shareId, version);
  await env.SNAPSHOTS.put(key, bytes, { httpMetadata: { contentType: 'application/json' } });
  try {
    const results = await env.DB.batch(statements(key, await sha256Hex(bytes), new Date().toISOString()));
    if (!refused(results)) return true;
  } catch (e) {
    await env.SNAPSHOTS.delete(key);
    throw e;
  }
  await env.SNAPSHOTS.delete(key);
  return false;
}

export async function createCity(request: Request, env: Env): Promise<Response> {
  const blocked = await limited(request, env.CREATE_LIMITER);
  if (blocked) return blocked;
  // Before the body is read: a refused client costs the Worker almost nothing.
  if (!(await takeCreateQuota(env, request.headers.get('CF-Connecting-IP')))) return tooMany();
  const snap = await readSnapshot(request);
  if (snap instanceof Response) return snap;

  const shareId = newShareId();
  const editToken = newEditToken();
  const tokenHash = await hashToken(editToken);
  await store(env, shareId, 1, snap.bytes, (key, sha, now) => [
    env.DB.prepare(
      "INSERT INTO cities (share_id, title, visibility, current_version, edit_token_hash, created_at, updated_at) VALUES (?, ?, 'unlisted', 1, ?, ?, ?)"
    ).bind(shareId, snap.title, tokenHash, now, now),
    versionInsert(env, shareId, 1, key, snap.bytes, sha, now)
  ]);
  return json({ shareId, editToken, version: 1 }, 201);
}

export async function getCity(request: Request, env: Env, shareId: string): Promise<Response> {
  if (!SHARE_ID.test(shareId)) return notFound();
  const row = await env.DB.prepare(
    'SELECT v.r2_key, v.sha256 FROM cities c JOIN city_versions v ON v.share_id = c.share_id AND v.version = c.current_version WHERE c.share_id = ? AND c.removed_at IS NULL'
  )
    .bind(shareId)
    .first<{ r2_key: string; sha256: string }>();
  if (!row) return notFound();
  // no-cache + ETag: every view checks with the Worker, so a take-down or an update shows at once. An unchanged city is a cheap 304.
  const etag = `"${row.sha256}"`;
  const headers = { 'Cache-Control': 'public, no-cache', ETag: etag };
  if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers });
  const object = await env.SNAPSHOTS.get(row.r2_key);
  if (!object) return notFound();
  return new Response(object.body, {
    headers: { 'Content-Type': 'application/json', ...headers }
  });
}

/** Load a live city and check the bearer token. Returns the row, or the error response. */
async function authorize(request: Request, env: Env, shareId: string, allowRemoved = false): Promise<CityRow | Response> {
  if (!SHARE_ID.test(shareId)) return notFound();
  const row = await env.DB.prepare('SELECT share_id, title, current_version, edit_token_hash, removed_at FROM cities WHERE share_id = ?')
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
  const snap = await readSnapshot(request);
  if (snap instanceof Response) return snap;

  const version = city.current_version + 1;
  // Both writes apply only while the city is still at the version this request read. A request that lost a race
  // changes no row: the insert is skipped and the update matches nothing. No error message is parsed.
  const stillCurrent = 'EXISTS (SELECT 1 FROM cities WHERE share_id = ? AND current_version = ?)';
  const won = await store(
    env,
    shareId,
    version,
    snap.bytes,
    (key, sha, now) => [
      env.DB.prepare(`INSERT INTO city_versions (share_id, version, r2_key, bytes, sha256, created_at) SELECT ?, ?, ?, ?, ?, ? WHERE ${stillCurrent}`).bind(
        shareId, version, key, snap.bytes.byteLength, sha, now, shareId, city.current_version
      ),
      env.DB.prepare('UPDATE cities SET title = ?, current_version = ?, updated_at = ? WHERE share_id = ? AND current_version = ?').bind(
        snap.title, version, now, shareId, city.current_version
      )
    ],
    ([inserted, updated]) => inserted?.meta.changes !== 1 || updated?.meta.changes !== 1
  );
  if (!won) return errorResponse(409, 'conflict', 'This city changed while you were saving. Try again.');
  await pruneVersions(env, shareId, version);
  return json({ version });
}

/** Keep the newest versions only. R2 first, then D1: if R2 fails, the rows stay and the next update tries again. */
async function pruneVersions(env: Env, shareId: string, latest: number): Promise<void> {
  try {
    const old = await env.DB.prepare('SELECT r2_key FROM city_versions WHERE share_id = ? AND version <= ?')
      .bind(shareId, latest - KEEP_VERSIONS)
      .all<{ r2_key: string }>();
    if (old.results.length === 0) return;
    await env.SNAPSHOTS.delete(old.results.map((r) => r.r2_key));
    await env.DB.prepare('DELETE FROM city_versions WHERE share_id = ? AND version <= ?').bind(shareId, latest - KEEP_VERSIONS).run();
  } catch (e) {
    console.log(JSON.stringify({ event: 'prune_failed', error: e instanceof Error ? e.name : 'unknown' })); // the update itself succeeded
  }
}

export async function deleteCity(request: Request, env: Env, shareId: string): Promise<Response> {
  const blocked = await limited(request, env.UPDATE_LIMITER);
  if (blocked) return blocked;
  // A removed city is allowed here with the right key: a retry can finish the R2 cleanup. Idempotent.
  const city = await authorize(request, env, shareId, true);
  if (city instanceof Response) return city;

  await env.DB.prepare('UPDATE cities SET removed_at = COALESCE(removed_at, ?) WHERE share_id = ?').bind(new Date().toISOString(), shareId).run();
  const { results } = await env.DB.prepare('SELECT r2_key FROM city_versions WHERE share_id = ?').bind(shareId).all<{ r2_key: string }>();
  if (results.length > 0) {
    await env.SNAPSHOTS.delete(results.map((r) => r.r2_key));
    // The objects are gone: drop the rows, so a retry has nothing left to do.
    await env.DB.prepare('DELETE FROM city_versions WHERE share_id = ?').bind(shareId).run();
  }
  return new Response(null, { status: 204 });
}
