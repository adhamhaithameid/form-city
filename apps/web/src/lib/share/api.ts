import { parseSnapshot, type Snapshot } from '@form-city/core';
import { SHARE_ID, TOKEN } from './ids';

export type ErrorCode = 'invalid_snapshot' | 'too_large' | 'not_found' | 'unauthorized' | 'rate_limited' | 'conflict' | 'storage_full' | 'offline' | 'unknown';

/** Plain-English text for every error code. The server message is never shown: it is untrusted. */
export const MESSAGES: Record<ErrorCode, string> = {
  invalid_snapshot: 'The server could not accept this city. Build it again and try once more.',
  too_large: 'This city is too large to publish. Leave out some columns and try again. The limit is 1.5 MB.',
  not_found: 'This city was not found. The link may be wrong, or the owner took it down.',
  unauthorized: 'The edit key does not match this city. Open your recovery link on this device and try again.',
  rate_limited: 'Too many requests from this network. Wait a while and try again.',
  conflict: 'This city changed somewhere else since you last published it. Open your recovery link again to get the newest version, then try again.',
  storage_full: 'Sharing is paused for now because the free storage is full. Try again later. Your city is still saved on this device.',
  offline: 'The sharing service cannot be reached. Check your connection and try again.',
  unknown: 'Something went wrong. Try again in a moment.'
};

const CODES = Object.keys(MESSAGES) as ErrorCode[];
const BY_STATUS: Record<number, ErrorCode> = { 400: 'invalid_snapshot', 401: 'unauthorized', 403: 'unauthorized', 404: 'not_found', 409: 'conflict', 413: 'too_large', 429: 'rate_limited', 503: 'storage_full' };

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status = 0
  ) {
    super(MESSAGES[code]);
  }
}

export interface Created {
  shareId: string;
  editToken: string;
  version: number;
}

type Fetch = typeof fetch;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isVersion = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;
const isToken = (v: unknown): v is string => typeof v === 'string' && TOKEN.test(v);

async function json(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

async function failure(res: Response): Promise<ApiError> {
  const body = await json(res);
  const code = isObj(body) && isObj(body.error) ? body.error.code : undefined;
  const known = CODES.find((c) => c === code && c !== 'offline' && c !== 'unknown');
  return new ApiError(known ?? BY_STATUS[res.status] ?? 'unknown', res.status);
}

/** Typed client for the four share endpoints. Every response is checked: the server is not trusted either. */
export function createApi(base = '', fetchImpl?: Fetch) {
  const call = async (path: string, init: RequestInit): Promise<Response> => {
    try {
      return await (fetchImpl ?? fetch)(`${base}/api/cities${path}`, init);
    } catch {
      throw new ApiError('offline');
    }
  };
  const send = (method: string, snapshot: Snapshot, token?: string, baseVersion?: number): RequestInit => ({
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      // The version this device last saw: the server answers 409 if the city moved on.
      ...(baseVersion ? { 'if-match': String(baseVersion) } : {})
    },
    body: JSON.stringify(snapshot)
  });
  const bearer = (token: string): RequestInit => ({ method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
  const id = (shareId: string) => `/${encodeURIComponent(shareId)}`;

  return {
    async create(snapshot: Snapshot): Promise<Created> {
      const res = await call('', send('POST', snapshot));
      if (!res.ok) throw await failure(res);
      const b = await json(res);
      if (!isObj(b) || typeof b.shareId !== 'string' || !SHARE_ID.test(b.shareId) || !isToken(b.editToken) || !isVersion(b.version)) throw new ApiError('unknown', res.status);
      return { shareId: b.shareId, editToken: b.editToken, version: b.version };
    },
    async get(shareId: string): Promise<Snapshot> {
      const res = await call(id(shareId), { method: 'GET', headers: { accept: 'application/json' } });
      if (!res.ok) throw await failure(res);
      const parsed = parseSnapshot(await json(res));
      if (!parsed.ok) throw new ApiError('invalid_snapshot', res.status);
      return parsed.snapshot;
    },
    async update(shareId: string, token: string, snapshot: Snapshot, baseVersion?: number): Promise<{ version: number }> {
      const res = await call(id(shareId), send('PUT', snapshot, token, baseVersion));
      if (!res.ok) throw await failure(res);
      const b = await json(res);
      if (!isObj(b) || !isVersion(b.version)) throw new ApiError('unknown', res.status);
      return { version: b.version };
    },
    async remove(shareId: string, token: string): Promise<void> {
      const res = await call(id(shareId), bearer(token));
      if (!res.ok) throw await failure(res);
    }
  };
}

export type Api = ReturnType<typeof createApi>;
