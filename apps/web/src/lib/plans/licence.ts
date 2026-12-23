/**
 * A licence key of Polar (docs/OWNER-GUIDE.md section 2). The page asks Polar if a key is good. It needs no secret and no
 * server of ours, and it sends only the key and a name for this browser: never a survey. Pure, except for `fetch`.
 */
export interface Seller {
  /** Public values from the build. All empty means that nothing is for sale yet. */
  org: string;
  benefit: string;
  month: string;
  year: string;
  api: string;
}
export const isOpen = (s: Seller) => [s.org, s.benefit, s.month, s.year].every(Boolean);

export interface Licence {
  key: string;
  /** This browser, in the list of devices of the customer. */
  device: string | null;
  /** ISO date, or null for a plan with no end. */
  ends: string | null;
  /** When Polar last said yes, in milliseconds. */
  checked: number;
}
const DAY = 86_400_000;
/** Ask again after this time. */
export const FRESH = 3 * DAY;
/** With no internet, a good key works for this long. */
export const GRACE = 30 * DAY;

export const isActive = (l: Licence | null, now: number): l is Licence => !!l && now - l.checked < GRACE && l.checked <= now + DAY && (l.ends === null || Date.parse(l.ends) > now);
export const needsCheck = (l: Licence, now: number) => now - l.checked > FRESH;

/** Read a stored licence. Anything damaged is no licence. */
export function parseLicence(raw: string | null): Licence | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<Record<keyof Licence, unknown>> | null;
    if (!v || typeof v.key !== 'string' || !v.key || typeof v.checked !== 'number') return null;
    return { key: v.key, checked: v.checked, device: typeof v.device === 'string' ? v.device : null, ends: typeof v.ends === 'string' ? v.ends : null };
  } catch {
    return null;
  }
}

/** Why a key did not work. `offline` says nothing about the key. */
export type Refusal = 'unknown' | 'ended' | 'devices' | 'offline';
export type Answer = { ok: true; licence: Licence } | { ok: false; why: Refusal };

interface PolarKey { status?: string; benefit_id?: string; expires_at?: string | null }

/** Calls to Polar. `now` and `doFetch` come from outside, so tests need no network. */
export function polar(s: Seller, doFetch: typeof fetch, now: () => number) {
  const call = async (path: 'activate' | 'validate' | 'deactivate', body: Record<string, unknown>) => {
    const r = await doFetch(`${s.api}/v1/customer-portal/license-keys/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organization_id: s.org, ...body }), credentials: 'omit', referrerPolicy: 'no-referrer' });
    return { status: r.status, data: r.ok && r.status !== 204 ? ((await r.json()) as Record<string, unknown>) : null };
  };
  const judge = (key: string, k: PolarKey, device: string | null): Answer => {
    if (k.benefit_id !== s.benefit) return { ok: false, why: 'unknown' }; // a key of another product
    const licence = { key, device, ends: k.expires_at ?? null, checked: now() };
    return k.status === 'granted' && isActive(licence, now()) ? { ok: true, licence } : { ok: false, why: 'ended' };
  };
  const refuse = (status: number): Answer => ({ ok: false, why: status === 404 || status === 422 ? 'unknown' : status >= 500 || status === 429 ? 'offline' : 'ended' });
  const check = async (key: string, device: string | null): Promise<Answer> => {
    try {
      const { status, data } = await call('validate', { key, benefit_id: s.benefit, ...(device ? { activation_id: device } : {}) });
      return data ? judge(key, data, device) : refuse(status);
    } catch {
      return { ok: false, why: 'offline' };
    }
  };
  return {
    check,
    /** Use a key in this browser for the first time. */
    async enter(raw: string, label: string): Promise<Answer> {
      const key = raw.trim();
      if (!key) return { ok: false, why: 'unknown' };
      try {
        // First ask about the key. A key at its limit of devices gives a clear answer only in the second step.
        const known = await check(key, null);
        if (!known.ok) return known;
        const { status, data } = await call('activate', { key, label });
        if (data && typeof data.id === 'string') return { ok: true, licence: { ...known.licence, device: data.id } };
        return status === 403 ? { ok: false, why: 'devices' } : refuse(status);
      } catch {
        return { ok: false, why: 'offline' };
      }
    },
    /** Free this browser's place, so the key works on another device. */
    async leave(l: Licence): Promise<boolean> {
      if (!l.device) return true;
      try {
        const { status } = await call('deactivate', { key: l.key, activation_id: l.device });
        return status < 300 || status === 404;
      } catch {
        return false;
      }
    }
  };
}

/** The logo and colour of a Pro customer. */
export interface Brand { logo: string | null; color: string }
export const PLAIN: Brand = { logo: null, color: '#0b5a86' };
/** Read a stored brand. Only a small PNG that this app made, and a plain colour, come through. */
export function parseBrand(raw: string | null): Brand {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<Record<keyof Brand, unknown>> | null;
    const logo = typeof v?.logo === 'string' && v.logo.startsWith('data:image/png;base64,') ? v.logo : null;
    return { logo, color: typeof v?.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : PLAIN.color };
  } catch {
    return PLAIN;
  }
}
/** The size of a stored logo: at most 320 pixels on its long side. A drawing with no size of its own becomes a square. */
export function logoSize(width: number, height: number): [number, number] {
  const [w, h] = [width || 320, height || 320];
  const k = Math.min(1, 320 / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}
