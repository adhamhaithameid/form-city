import { normalizeDigits } from './text';

const MAX_OFFSET = 14 * 60; // minutes: the largest real UTC offset
/** No date is longer. The patterns below get very slow on a long cell of spaces, and a file can hold one on purpose. */
const LONGEST = 64;

/**
 * One timestamp cell to a UTC instant in milliseconds, or null when it cannot be read.
 * Reads Google Forms text ("2026/11/02 9:06:04 AM GMT+2"), ISO 8601 ("2026-03-01T10:00:00Z"), and Excel serial numbers.
 * A cell with no time zone counts as UTC, so the result never depends on the machine.
 * A zone is read only after a time. A bare date has no zone.
 */
export function parseTimestamp(cell: string): number | null {
  const s = cell.trim();
  if (!s || s.length > LONGEST) return null;
  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s); // Excel serial day: days since 1899-12-30. Only a plausible range counts (1954 to 2119).
    return n >= 20000 && n <= 80000 ? Math.round((n - 25569) * 86400000) : null;
  }
  const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*([AaPp][Mm])?\s*(Z|z|(?:GMT|UTC)?\s*(?:([+-])(\d{1,2})(?::?(\d{2}))?)?)?)?$/.exec(s);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let hour = Number(m[4] ?? 0);
  const [minute, second] = [Number(m[5] ?? 0), Number(m[6] ?? 0)];
  if (m[7]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[7].toLowerCase() === 'pm' ? 12 : 0);
  }
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  const minutes = m[9] ? Number(m[10]) * 60 + Number(m[11] ?? 0) : 0;
  if (Number(m[11] ?? 0) > 59 || minutes > MAX_OFFSET) return null;
  const t = Date.UTC(year, month - 1, day, hour, minute, second);
  if (new Date(t).getUTCDate() !== day) return null; // 31 February and the like
  return t - (m[9] === '-' ? -minutes : minutes) * 60000;
}

const BEFORE_NOON = 'a\\.?\\s?m\\.?|ص|上午|午前|오전|sáng|πμ|öö|de\\.';
const AFTER_NOON = 'p\\.?\\s?m\\.?|م|下午|午後|오후|chiều|μμ|ös|du\\.';
const CLOCK = '(\\d{1,2}:\\d{2}(?::\\d{2})?)';
const HALVES = ([[BEFORE_NOON, 'AM'], [AFTER_NOON, 'PM']] as const).map(([w, half]) => ({ half, after: new RegExp(`${CLOCK}\\s*(?:${w})(?=\\s|$)`, 'iu'), before: new RegExp(`(?:${w})\\s*${CLOCK}`, 'iu') }));
/** Day and month in either order, and then the year: 28/02/2026, 28.02.2026, 2/28/2026, with or without a time. */
const YEAR_LAST = /^(\d{1,2})([./-])\s?(\d{1,2})[./-]\s?(\d{4})(?=\s|,|$),?(.*)$/;

/** Digits, "上午" and "p. m." in the one form that parseTimestamp reads. */
function plain(cell: string): string {
  if (cell.length > LONGEST * 4) return '';
  let s = normalizeDigits(cell).replace(/[\u200e\u200f]/g, '').replace(/[\u00a0\u202f]/g, ' ').trim().replace(/^(\d{4})\s?[.年]\s?(\d{1,2})\s?[.月]\s?(\d{1,2})[.日]?(?=\s|$)/, '$1-$2-$3');
  for (const { half, after, before } of HALVES) s = s.replace(before, `$1 ${half}`).replace(after, `$1 ${half}`);
  return s;
}

/**
 * A reader for the dates of one column. A date such as 03/04/2026 can be March or April, and only the column can tell:
 * a number over 12 is a day, a point or a dash is the European order, and forms add responses in time order.
 * When nothing in the column tells the order, those cells stay unread. The app then says so, and does not guess.
 */
export function dateReader(cells: string[]): (cell: string) => number | null {
  const parts = cells.map((c) => YEAR_LAST.exec(plain(c))).filter((m) => m !== null);
  const as = (dayFirst: boolean) => (m: RegExpExecArray) => parseTimestamp(`${m[4]}-${dayFirst ? m[3] : m[1]}-${dayFirst ? m[1] : m[3]}${m[5] ?? ''}`);
  const fits = (dayFirst: boolean) => parts.filter((m) => as(dayFirst)(m) !== null).length;
  const inOrder = (dayFirst: boolean) => parts.length > 2 && parts.map(as(dayFirst)).every((t, i, all) => t !== null && (i === 0 || t >= (all[i - 1] ?? 0)));
  const [day, month] = [fits(true), fits(false)];
  const european = parts.some((m) => m[2] !== '/');
  const [dayRuns, monthRuns] = [inOrder(true), inOrder(false)];
  const dayFirst = day !== month ? day > month : european ? true : dayRuns !== monthRuns ? dayRuns : null;
  return (cell) => {
    const s = plain(cell);
    const m = YEAR_LAST.exec(s);
    return m ? (dayFirst === null ? null : as(dayFirst)(m)) : parseTimestamp(s);
  };
}

/** The most periods of one date question. More than this, and the next larger period is used. */
const MAX_PERIODS = 12;
const DAY = 86400000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface Unit {
  /** The start of the period that holds a time. */
  floor(t: number): number;
  next(start: number): number;
  label(start: number): string;
}
const dayLabel = (t: number) => `${new Date(t).getUTCDate()} ${MONTHS[new Date(t).getUTCMonth()]}`;
const years = (n: number): Unit => ({
  floor: (t) => Date.UTC(Math.floor(new Date(t).getUTCFullYear() / n) * n, 0),
  next: (s) => Date.UTC(new Date(s).getUTCFullYear() + n, 0),
  label: (s) => (n === 1 ? String(new Date(s).getUTCFullYear()) : `${new Date(s).getUTCFullYear()}–${new Date(s).getUTCFullYear() + n - 1}`)
});
const UNITS: Unit[] = [
  { floor: (t) => Math.floor(t / DAY) * DAY, next: (s) => s + DAY, label: dayLabel },
  // Weeks start on Monday. Day 0 of the epoch was a Thursday.
  { floor: (t) => (Math.floor((Math.floor(t / DAY) + 3) / 7) * 7 - 3) * DAY, next: (s) => s + 7 * DAY, label: (s) => `Week of ${dayLabel(s)}` },
  { floor: (t) => Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth()), next: (s) => Date.UTC(new Date(s).getUTCFullYear(), new Date(s).getUTCMonth() + 1), label: (s) => `${MONTHS[new Date(s).getUTCMonth()]} ${new Date(s).getUTCFullYear()}` },
  years(1),
  years(5),
  years(10),
  years(50)
];

/**
 * Split times into at most 12 periods in time order: days, weeks, months, or years, whichever is the finest that fits.
 * A period with no answers stays in the list, so a gap in time shows as a gap.
 */
export function datePeriods(times: number[]): { labels: string[]; indexOf: (t: number) => number } {
  if (times.length === 0) return { labels: [], indexOf: () => -1 };
  let min = Infinity;
  let max = -Infinity;
  for (const t of times) {
    min = Math.min(min, t);
    max = Math.max(max, t);
  }
  for (const unit of UNITS) {
    const starts = [unit.floor(min)];
    while (starts.length <= MAX_PERIODS && unit.next(starts[starts.length - 1] as number) <= max) starts.push(unit.next(starts[starts.length - 1] as number));
    if (starts.length <= MAX_PERIODS) return { labels: starts.map((t) => unit.label(t)), indexOf: (t) => starts.findLastIndex((s) => s <= t) };
  }
  return { labels: ['All dates'], indexOf: () => 0 }; // more than 600 years
}
