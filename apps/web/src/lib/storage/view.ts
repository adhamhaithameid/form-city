import type { CitySpec } from '@form-city/city';
import type { Look, Vec3 } from '../city/camera/frame';
import { selectBuilding, type Selection } from '../explorer/explorer';

/** What the sender had on the screen, so that the file opens the same way. It is not part of the data. */
export interface SharedView {
  districtId?: string;
  questionId?: string;
  /** The city from straight above. */
  top?: true;
  night?: boolean;
  /** Where the hand of the sender moved the camera. Left out: the camera was at its normal place. */
  look?: Look;
}

const numbers = (v: unknown, most: number): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((n: unknown) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= most);

function parseLook(value: unknown): Look | undefined {
  const { dir, zoom, shift } = (value ?? {}) as Record<string, unknown>;
  if (!numbers(dir, 1) || !numbers(shift, 5) || typeof zoom !== 'number' || !(zoom >= 0.02 && zoom <= 5)) return undefined;
  const length = Math.hypot(...dir);
  if (length < 0.9 || dir[1] <= 0) return undefined; // not a direction, or from under the ground
  return { dir: dir.map((n) => n / length) as Vec3, zoom, shift: [...shift] };
}

/** Untrusted, as the rest of the file. A part that is wrong is left out: a strange view is no reason to refuse the data. */
export function parseView(value: unknown): SharedView | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const v = value as Record<string, unknown>;
  const id = (key: 'districtId' | 'questionId') => (typeof v[key] === 'string' && v[key].length <= 200 ? { [key]: v[key] } : {});
  const look = parseLook(v.look);
  return { ...id('districtId'), ...id('questionId'), ...(v.top === true ? { top: true as const } : {}), ...(typeof v.night === 'boolean' ? { night: v.night } : {}), ...(look ? { look } : {}) };
}

/** What to open in this city. A question or a district that is not in it gives the next bigger place. */
export function selectionOf(view: SharedView | undefined, city: CitySpec): Selection {
  const open = view?.questionId ? selectBuilding(view.questionId, city) : {};
  if (open.questionId) return open;
  return city.districts.some((d) => d.id === view?.districtId) ? { districtId: view!.districtId! } : {};
}
