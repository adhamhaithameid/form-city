import { createCity, deleteCity, getCity, updateCity } from './cities';
import { errorResponse, json, type Env } from './http';
import { getCityMeta } from './meta';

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
  { method: 'GET', pattern: '/api/cities/:shareId/meta', handler: getCityMeta },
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

// Fail closed: with no ALLOWED_ORIGIN, no origin is allowed. Local dev sets it in .dev.vars.
// A comma-separated list echoes the request origin only when it is in the list.
function allowedOrigin(request: Request, env: Env): string | undefined {
  const list = (env.ALLOWED_ORIGIN ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  if (list.length === 1) return list[0];
  const origin = request.headers.get('Origin') ?? '';
  return list.includes(origin) ? origin : undefined;
}

function withCors(response: Response, request: Request, env: Env): Response {
  const headers = new Headers(response.headers);
  const origin = allowedOrigin(request, env);
  if (origin) headers.set('Access-Control-Allow-Origin', origin);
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
          'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-Match',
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
    response = withCors(response, request, env);
    console.log(JSON.stringify({ method: request.method, route: pattern, status: response.status, ms: Date.now() - start, ...(errorName ? { error: errorName } : {}) }));
    return response;
  }
} satisfies ExportedHandler<Env>;
