/** The last errors of this page, for a person who wants to report them. It is the same safe shape as the automatic reports: no message, no text of a survey. */
import { APP_VERSION } from '../version';
import { scrubExceptionValue, scrubUrl } from './scrub';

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
