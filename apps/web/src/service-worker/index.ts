/**
 * Lets the app open with no internet. It keeps the files of this version, and a language when somebody has used it.
 * It never sees a survey: those stay in the page and in IndexedDB, and they are not requests.
 */
import { version } from '$app/env';
import { assets, immutable, prerendered } from '$app/manifest';
import { self as worker } from '$app/service-worker';

const CACHE = `form-city-${version}`;
const HASHED = '/_app/immutable/';
/** Languages and fonts of other alphabets come when they are needed. The rest is the app itself. */
const later = (path: string) => path.endsWith('.json') || /inter-(?!latin-wght)/.test(path);
const rooted = (list: readonly { path: string }[]) => list.map(({ path }) => (path.startsWith('/') ? path : `/${path}`));
const ASSETS = [...rooted(immutable).filter((p) => !later(p)), ...rooted(assets).filter((p) => !p.includes('og-default') && !p.startsWith('/.well-known/')), ...rooted(prerendered)];

worker.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => worker.skipWaiting()));
});
worker.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('form-city-')).map((k) => caches.delete(k)))).then(() => worker.clients.claim()));
});

/** A file with a hash in its name never changes: the copy is right. */
async function copyFirst(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  const copy = await cache.match(request);
  if (copy) return copy;
  const reply = await fetch(request);
  if (reply.ok) void cache.put(request, reply.clone());
  return reply;
}
/** Pages come from the internet when there is one, so a new version shows at once. */
async function netFirst(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  try {
    return await fetch(request);
  } catch (e) {
    const copy = (await cache.match(request, { ignoreSearch: true })) ?? (request.mode === 'navigate' ? await cache.match('/app') : undefined);
    if (copy) return copy;
    throw e;
  }
}
worker.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== worker.location.origin) return; // Anthropic and the like are none of its business
  event.respondWith(url.pathname.startsWith(HASHED) ? copyFirst(request) : netFirst(request));
});
