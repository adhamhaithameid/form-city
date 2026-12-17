import { errorResponse, json, type Env } from './http';

const SHARE_ID = /^[A-Za-z0-9_-]{22}$/;

/** Metadata only: the title of a live city, for link previews. A few bytes instead of the 1.5 MB snapshot. */
export async function getCityMeta(_request: Request, env: Env, shareId: string): Promise<Response> {
  const notFound = () => errorResponse(404, 'not_found', 'This city was not found.');
  if (!SHARE_ID.test(shareId)) return notFound();
  const row = await env.DB.prepare('SELECT title FROM cities WHERE share_id = ? AND removed_at IS NULL').bind(shareId).first<{ title: string }>();
  if (!row) return notFound();
  // Short cache: a take-down reaches link previews within five minutes.
  return json({ title: row.title }, 200, { 'Cache-Control': 'public, max-age=300' });
}
