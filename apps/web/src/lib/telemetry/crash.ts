/** The last errors of this page, for a person who wants to report them. It is the same safe shape as the automatic reports: no message, no text of a survey. */
import { APP_VERSION } from '../version';
import { scrubExceptionValue, scrubUrl } from './scrub';

const ISSUES = 'https://github.com/adhamhaithameid/form-city/issues/new';
const MOST = 5;
const kept: string[] = [];

export function keepError(err: unknown): void {
  const { type, frames } = scrubExceptionValue(err);
  kept.push([type, ...frames.reverse().slice(0, 12).map((f) => `  ${f.function ?? '?'} ${f.filename.replace(/^https?:\/\/[^/]+/, '')}:${f.lineno}:${f.colno}`)].join('\n'));
  if (kept.length > MOST) kept.shift();
}

export function crashReport(page = scrubUrl(location.href), browser = navigator.userAgent): string {
  return [`Form City ${APP_VERSION}`, page.replace(/^https?:\/\/[^/]+/, ''), browser, ...(kept.length ? kept : ['No error was kept.'])].join('\n');
}

/** The first part of a text that fits in `most` characters of an address. Half of an emoji has no place in one. */
function fit(text: string, most: number): string {
  let size = 0;
  let out = '';
  for (const letter of text.trim().replace(/\p{Cs}/gu, '')) {
    size += encodeURIComponent(letter).length;
    if (size > most) break;
    out += letter;
  }
  return out;
}
/** The form .github/ISSUE_TEMPLATE/problem.yml, filled in. The person reads it on GitHub and sends it, or not. */
export function issueUrl(words = '', report = crashReport()): string {
  return `${ISSUES}?${new URLSearchParams({ template: 'problem.yml', title: fit(words.trim().split('\n')[0], 600), words: fit(words, 3000), report: fit(report, 3000) })}`;
}
