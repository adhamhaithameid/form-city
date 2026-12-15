export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  DB: D1Database;
  SNAPSHOTS: R2Bucket;
  CREATE_LIMITER: RateLimiter;
  UPDATE_LIMITER: RateLimiter;
  /** The web origin allowed by CORS. Not set means no origin is allowed. */
  ALLOWED_ORIGIN?: string;
}

export function json(body: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(body, { status, headers });
}

export function errorResponse(status: number, code: string, message: string, headers?: HeadersInit): Response {
  return json({ error: { code, message } }, status, headers);
}
