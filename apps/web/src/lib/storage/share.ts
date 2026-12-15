/** The edit key of a published city. It stays on this device, next to the project. */
export interface ShareKey {
  shareId: string;
  editToken: string;
  /** The last version this device published. 0 when the key came from a recovery link. */
  version: number;
}

const str = (v: unknown, re: RegExp): v is string => typeof v === 'string' && re.test(v);

/** Storage is untrusted: a damaged record is ignored. */
export function parseShareKey(v: unknown): ShareKey | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  if (!str(r.shareId, /^[A-Za-z0-9_-]{1,64}$/) || !str(r.editToken, /^[A-Za-z0-9_-]{16,200}$/)) return null;
  if (typeof r.version !== 'number' || !Number.isInteger(r.version) || r.version < 0) return null;
  return { shareId: r.shareId, editToken: r.editToken, version: r.version };
}
