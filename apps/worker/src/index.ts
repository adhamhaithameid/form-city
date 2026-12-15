import { createCity, deleteCity, getCity, updateCity } from './cities';
import { errorResponse, json, type Env } from './http';

export type { Env } from './http';

type Handler = (request: Request, env: Env, shareId: string) => Response | Promise<Response>;

interface Route {
  method: string;
  /** Route pattern. A `:shareId` segment is the share id. Also the label in logs. */
  pattern: string;
  handler: Handler;
}

const routes: Route[] = [
  { method: 'GET', pattern: '/api/health', handler: () => json({ ok: true }) },
  { method: 'POST', pattern: '/api/cities', handler: createCity },
  { method: 'GET', pattern: '/api/cities/:shareId', handler: getCity },
  { method: 'PUT', pattern: '/api/cities/:shareId', handler: updateCity },
  { method: 'DELETE', pattern: '/api/cities/:shareId', handler: deleteCity }
];

function match(request: Request): { pattern: string; handler: Handler; shareId: string } {
  const parts = new URL(request.url).pathname.split('/');
  for (const route of routes) {
    if (route.method !== request.method) continue;
    const want = route.pattern.split('/');
    if (want.length !== parts.length) continue;
    let shareId = '';
    const ok = want.every((w, i) => {
      if (w === ':shareId') {
        shareId = parts[i] ?? '';
        return shareId !== '';
      }
      return w === parts[i];
    });
    if (ok) return { pattern: route.pattern, handler: route.handler, shareId };
  }
  // Logs use a fixed label, never the raw path (it may hold a share id).
  return { pattern: 'unmatched', handler: () => errorResponse(404, 'not_found', 'Not found.'), shareId: '' };
}

function withCors(response: Response, env: Env): Response {
  const headers = new Headers(response.headers);
  // Fail closed: with no ALLOWED_ORIGIN, no origin is allowed. Local dev sets it in .dev.vars.
  if (env.ALLOWED_ORIGIN) headers.set('Access-Control-Allow-Origin', env.ALLOWED_ORIGIN);
  headers.set('Vary', 'Origin');
  return new Response(response.body, { status: response.status, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const start = Date.now();
    const { pattern, handler, shareId } = match(request);
    let response: Response;
    let errorName: string | undefined;
    if (request.method === 'OPTIONS') {
      response = new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Max-Age': '86400'
        }
      });
    } else {
      try {
        response = await handler(request, env, shareId);
      } catch (e) {
        errorName = e instanceof Error ? e.name : 'unknown'; // the name only: a message may hold ids, tokens, or answers
        response = errorResponse(500, 'internal', 'Something went wrong.');
      }
    }
    response = withCors(response, env);
    console.log(JSON.stringify({ method: request.method, route: pattern, status: response.status, ms: Date.now() - start, ...(errorName ? { error: errorName } : {}) }));
    return response;
  }
} satisfies ExportedHandler<Env>;
