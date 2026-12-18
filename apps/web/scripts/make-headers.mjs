// Derives a Content-Security-Policy from the built pages and writes build/_headers.
// Hashes must come from the real build output: SvelteKit's inline scripts embed a build id,
// so their hashes change with every build and a static _headers file would break the app.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUILD = fileURLToPath(new URL('../build', import.meta.url));

const htmlFiles = [];
const walk = (dir) => {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    if (name.isDirectory()) walk(p);
    else if (name.name.endsWith('.html')) htmlFiles.push(p);
  }
};
walk(BUILD);

const hashes = new Set();
let inlineScripts = 0;
let hashedScripts = 0;
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  // An inline script: no src attribute, and not an inert data block.
  for (const m of html.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/type\s*=\s*["']application\/json["']/i.test(m[1] ?? '')) continue;
    hashes.add(`'sha256-${createHash('sha256').update(m[2]).digest('base64')}'`);
    hashedScripts++;
  }
  // Independent count: every non-external, non-JSON script tag must have been hashed.
  // A mismatch means the hashing regex missed one, and that script would be blocked at runtime.
  for (const m of html.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>/gi)) {
    if (/type\s*=\s*["']application\/json["']/i.test(m[1] ?? '')) continue;
    inlineScripts++;
  }
}
if (hashes.size === 0) throw new Error('make-headers: no inline scripts found; the CSP would be wrong.');
if (inlineScripts !== hashedScripts) {
  throw new Error(`make-headers: ${inlineScripts - hashedScripts} inline script(s) were not hashed; the CSP would block them.`);
}

const scriptSrc = ['\'self\'', ...hashes].join(' ');
const csp = [
  `default-src 'self'`,
  `script-src ${scriptSrc}`,
  // SvelteKit injects style attributes and transition styles; style hashes would change per page.
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data:`,
  `font-src 'self'`,
  // Telemetry hosts are build-time choices; the wildcard covers every region of both vendors.
  `connect-src 'self' https://*.posthog.com https://*.sentry.io https://*.ingest.sentry.io`,
  `worker-src 'self'`,
  `frame-ancestors 'none'`,
  // form-action does not fall back to default-src, so it needs its own rule.
  `form-action 'none'`,
  `base-uri 'none'`,
  `object-src 'none'`
].join('; ');

const out = [
  '/*',
  `  Content-Security-Policy: ${csp}`,
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  X-Frame-Options: DENY',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
  ''
].join('\n');
writeFileSync(join(BUILD, '_headers'), out);
console.log(`make-headers: wrote build/_headers with ${hashes.size} script hash(es) from ${htmlFiles.length} page(s).`);
