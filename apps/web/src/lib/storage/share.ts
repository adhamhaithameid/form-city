import { SHARE_ID, TOKEN } from '../share/ids';

/** The edit key of a published city. It stays on this device, next to the project. */
export interface ShareKey {
  shareId: string;
  editToken: string;
  /** The last version this device published. 0 when the key came from a recovery link. */
  version: number;
  /** Responses in the last published version. Used to block an update that exposes a few respondents (TM-003). Missing for a recovery link. */
  responseCount?: number;
}

const str = (v: unknown, re: RegExp): v is string => typeof v === 'string' && re.test(v);

/** Storage is untrusted: a damaged record is ignored. */
export function parseShareKey(v: unknown): ShareKey | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  if (!str(r.shareId, SHARE_ID) || !str(r.editToken, TOKEN)) return null;
  if (typeof r.version !== 'number' || !Number.isInteger(r.version) || r.version < 0) return null;
  if (r.responseCount === undefined) return { shareId: r.shareId, editToken: r.editToken, version: r.version };
  if (typeof r.responseCount !== 'number' || !Number.isInteger(r.responseCount) || r.responseCount < 0) return null;
  return { shareId: r.shareId, editToken: r.editToken, version: r.version, responseCount: r.responseCount };
}
