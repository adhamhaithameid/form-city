/** Small text helpers. Internal to the package. */

const ARABIC_DIGITS = /[٠-٩۰-۹]/g;

/** Arabic-Indic and Persian digits to ASCII; Arabic decimal and thousands marks to . and , */
export function normalizeDigits(s: string): string {
  return s
    .replace(ARABIC_DIGITS, (c) => String(c.charCodeAt(0) & 0xf))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
}

/** Fast stable 32-bit hash (FNV-1a) as 8 hex digits. Deterministic in every runtime. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Key used to count equal answers: trimmed, single spaces, lower case. */
export const answerKey = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Split a multi-choice cell. Google Forms joins with ", ". Arabic comma is also accepted. */
export const splitMulti = (s: string): string[] =>
  s
    .split(/[,،]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

/** Number from a cell, or NaN. Accepts 1,234 and 1234.5. A decimal comma is not supported. */
export function toNumber(cell: string): number {
  const s = normalizeDigits(cell.trim());
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return NaN;
}

/** Round to 4 places so snapshots stay stable. */
export const round4 = (x: number): number => Math.round(x * 10000) / 10000;
