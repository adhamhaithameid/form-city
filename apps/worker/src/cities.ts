import { parseSnapshot } from '@form-city/core';
import { errorResponse, json, type Env } from './http';
import { hashToken, newEditToken, newShareId, safeEqual } from './ids';

export const MAX_BYTES = 5 * 1024 * 1024;
const SHARE_ID = /^[A-Za-z0-9_-]{22}$/;
const RETRY_AFTER_SECONDS = 60;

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

async function limited(request: Request, limiter: Env['CREATE_LIMITER']): Promise<Response | null> {
  const key = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const { success } = await limiter.limit({ key });
  return success
    ? null
    : errorResponse(429, 'rate_limited', 'Too many requests. Try again later.', { 'Retry-After': String(RETRY_AFTER_SECONDS) });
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
  return { title: parsed.snapshot.title, bytes: new TextEncoder().encode(JSON.stringify(parsed.snapshot)) };
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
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

async function store(env: Env, shareId: string, version: number, bytes: Uint8Array, statements: (key: string, sha: string, now: string) => D1PreparedStatement[]): Promise<void> {
  const key = r2Key(shareId, version);
  await env.SNAPSHOTS.put(key, bytes, { httpMetadata: { contentType: 'application/json' } });
  try {
    await env.DB.batch(statements(key, await sha256Hex(bytes), new Date().toISOString()));
  } catch (e) {
    await env.SNAPSHOTS.delete(key);
    throw e;
  }
}

export async function createCity(request: Request, env: Env): Promise<Response> {
  const blocked = await limited(request, env.CREATE_LIMITER);
  if (blocked) return blocked;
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
async function authorize(request: Request, env: Env, shareId: string): Promise<CityRow | Response> {
  if (!SHARE_ID.test(shareId)) return notFound();
  const row = await env.DB.prepare('SELECT share_id, title, current_version, edit_token_hash, removed_at FROM cities WHERE share_id = ?')
    .bind(shareId)
    .first<CityRow>();
  if (!row || row.removed_at) return notFound();
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return unauthorized();
  // Compare hashes: both sides are fixed-length hex, so the compare leaks nothing about the token.
  return safeEqual(await hashToken(token), row.edit_token_hash) ? row : unauthorized();
}

export async function updateCity(request: Request, env: Env, shareId: string): Promise<Response> {
  const blocked = await limited(request, env.UPDATE_LIMITER);
  if (blocked) return blocked;
  const city = await authorize(request, env, shareId);
  if (city instanceof Response) return city;
  const snap = await readSnapshot(request);
  if (snap instanceof Response) return snap;

  const version = city.current_version + 1;
  try {
    await store(env, shareId, version, snap.bytes, (key, sha, now) => [
      versionInsert(env, shareId, version, key, snap.bytes, sha, now),
      env.DB.prepare('UPDATE cities SET title = ?, current_version = ?, updated_at = ? WHERE share_id = ?').bind(snap.title, version, now, shareId)
    ]);
  } catch (e) {
    // Another update took this version first (primary key on share_id + version). The batch rolled back.
    if (e instanceof Error && /UNIQUE|constraint/i.test(e.message)) return errorResponse(409, 'conflict', 'This city changed while you were saving. Try again.');
    throw e;
  }
  return json({ version });
}

export async function deleteCity(request: Request, env: Env, shareId: string): Promise<Response> {
  const blocked = await limited(request, env.UPDATE_LIMITER);
  if (blocked) return blocked;
  const city = await authorize(request, env, shareId);
  if (city instanceof Response) return city;

  await env.DB.prepare('UPDATE cities SET removed_at = ? WHERE share_id = ?').bind(new Date().toISOString(), shareId).run();
  const { results } = await env.DB.prepare('SELECT r2_key FROM city_versions WHERE share_id = ?').bind(shareId).all<{ r2_key: string }>();
  if (results.length > 0) await env.SNAPSHOTS.delete(results.map((r) => r.r2_key));
  return new Response(null, { status: 204 });
}
