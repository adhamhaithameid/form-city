/** Small text helpers. Internal to the package. */

/** The digit zero of each script that surveys use: Arabic, Persian, Hindi, Bengali, and others. The nine digits after it follow in order. */
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xe50, 0xed0, 0x1040, 0x17e0, 0xff10];

/** Digits of any script to ASCII; Arabic decimal and thousands marks to . and , */
export function normalizeDigits(s: string): string {
  return s
    .replace(/[^\P{Nd}0-9]/gu, (c) => { const at = c.codePointAt(0)!; const zero = ZEROS.find((z) => at >= z && at < z + 10); return zero === undefined ? c : String(at - zero); })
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

const COMMA = /[,،]\s+|[，、]\s*/;
const SEMICOLON = /[;؛；]\s*/;

/**
 * How the cells of one multi-choice column are split. A sheet joins the answers with ", ". Other exports join them with ";".
 * One column uses one of them: with ";" a comma is a part of the answer, as in "Tea, with milk;Coffee".
 * The commas of Arabic, Chinese, and Japanese are also accepted.
 */
export function splitterFor(cells: string[]): (cell: string) => string[] {
  const semicolons = cells.filter((c) => SEMICOLON.test(c)).length;
  const commas = cells.filter((c) => !SEMICOLON.test(c) && COMMA.test(c)).length;
  // One free answer with a ";" does not change the column.
  const by = semicolons > 0 && semicolons * 4 >= commas ? SEMICOLON : COMMA;
  return (cell) => cell.split(by).map((p) => p.trim()).filter(Boolean);
}

/**
 * Number from a cell, or NaN. Accepts 1,234 and 1234.5, and the forms with a decimal comma: 4,5 and 1.234,5 and 1 234,5.
 * "1,234" is one thousand and "1.234" is a bit more than one: the two forms that could mean both keep the English reading.
 * The points of a quiz, "3 / 5", are the first number. The spaces must be there: "3/5" can be a date.
 */
export function toNumber(cell: string): number {
  const s = normalizeDigits(cell.trim()).replace(/^(\d+(?:[.,]\d+)?) \/ \d+(?:[.,]\d+)?$/, '$1');
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^-?\d+,\d{1,2}$/.test(s) || /^-?\d{1,3}([.\s'’]\d{3})+,\d+$/.test(s)) return Number(s.replace(/[.\s'’]/g, '').replace(',', '.'));
  if (/^-?\d{1,3}(\s\d{3})+$/.test(s)) return Number(s.replace(/\s/g, ''));
  return NaN;
}

/** Round to 4 places so snapshots stay stable. */
export const round4 = (x: number): number => Math.round(x * 10000) / 10000;
