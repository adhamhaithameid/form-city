export interface Env {
  DB: D1Database;
  SNAPSHOTS: R2Bucket;
  RATE_LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

type Handler = (request: Request, env: Env) => Response | Promise<Response>;

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

export function errorResponse(status: number, code: string, message: string): Response {
  return json({ error: { code, message } }, status);
}

interface Route {
  method: string;
  pattern: string;
  handler: Handler;
}

const routes: Route[] = [{ method: 'GET', pattern: '/api/health', handler: () => json({ ok: true }) }];

function match(request: Request): { pattern: string; handler: Handler } {
  const { pathname } = new URL(request.url);
  const route = routes.find((r) => r.method === request.method && r.pattern === pathname);
  if (route) return route;
  // Logs use a fixed label, never the raw path (it may hold a share id).
  return { pattern: 'unmatched', handler: () => errorResponse(404, 'not_found', 'Not found.') };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const start = Date.now();
    const { pattern, handler } = match(request);
    let response: Response;
    try {
      response = await handler(request, env);
    } catch {
      response = errorResponse(500, 'internal', 'Something went wrong.');
    }
    console.log(JSON.stringify({ method: request.method, route: pattern, status: response.status, ms: Date.now() - start }));
    return response;
  }
} satisfies ExportedHandler<Env>;
