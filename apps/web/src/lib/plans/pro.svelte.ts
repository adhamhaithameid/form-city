/** Is Pro on in this browser, and the logo and colour that the owner of a Pro plan chose. */
import { day as dayOf } from '../i18n/i18n.svelte';
import { PLAIN, isActive, isOpen, logoSize, needsCheck, parseBrand, parseLicence, polar, type Brand, type Licence, type Refusal, type Seller } from './licence';

declare const __POLAR_ORG__: string; // set in vite.config.ts from PUBLIC_POLAR_ORG, and so on
declare const __POLAR_BENEFIT__: string;
declare const __POLAR_MONTH__: string;
declare const __POLAR_YEAR__: string;
declare const __POLAR_API__: string;
declare const __DONATE_URL__: string;

export const SELLER: Seller = { org: __POLAR_ORG__, benefit: __POLAR_BENEFIT__, month: __POLAR_MONTH__, year: __POLAR_YEAR__, api: __POLAR_API__ || 'https://api.polar.sh' };
/** Pro is for sale. Until then, nothing about it shows. */
export const SELLS = isOpen(SELLER);
export const DONATE = __DONATE_URL__;

const KEY = 'formcity.licence';
const BRAND = 'formcity.brand';

let licence = $state.raw<Licence | null>(null);
let chosen = $state.raw<Brand>(PLAIN);
const store = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* it then lasts for this visit only */ }
};
const service = polar(SELLER, (...a) => fetch(...a), () => Date.now());

export const isPro = () => SELLS && isActive(licence, Date.now());
export const planEnds = () => licence?.ends ?? null;
/** What pictures and reports show. Without Pro, it is the plain look. */
export const brand = (): Brand => (isPro() ? chosen : PLAIN);
export const setBrand = (b: Partial<Brand>) => { chosen = { ...chosen, ...b }; store(BRAND, chosen); };

/** At the start of the app. A key that Polar takes back stops here. With no internet, it goes on for some time. */
export async function loadPro() {
  if (!SELLS) return;
  try {
    licence = parseLicence(localStorage.getItem(KEY));
    chosen = parseBrand(localStorage.getItem(BRAND));
  } catch { /* no licence */ }
  if (licence && needsCheck(licence, Date.now())) await renew(licence);
}
async function renew(old: Licence) {
  const a = await service.check(old.key, old.device);
  if (a.ok) licence = a.licence;
  else if (a.why !== 'offline') licence = null;
  store(KEY, licence);
}
export async function enterKey(key: string): Promise<Refusal | null> {
  const a = await service.enter(key, `Form City, ${dayOf(Date.now())}`);
  if (!a.ok) return a.why;
  licence = a.licence;
  store(KEY, licence);
  return null;
}
export async function leavePro(): Promise<boolean> {
  if (licence && !(await service.leave(licence))) return false;
  licence = null;
  store(KEY, null);
  return true;
}

/** A logo as a small PNG. Drawing it again takes away everything in the file that is not picture. */
export async function readLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = logoSize(img.naturalWidth, img.naturalHeight);
    c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
