import { applyTitle, fetchTitle } from '../_lib/og';

interface Env {
  /** Origin of the share Worker. Set in the Pages project settings. Not set means no per-city previews. */
  SHARE_API_URL?: string;
  ASSETS: Fetcher;
}

// Serve the static page shell (build/200.html, the same file the _redirects rule serves), then set the city title in the head.
// Any problem serves the unchanged page. Nothing is logged: the share id is in the URL.
export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  // ASSETS.fetch(request) would answer 308 to /200 (pretty URLs), so ask for the shell by its own path.
  const page = await env.ASSETS.fetch(new Request(new URL('/200', request.url), request));
  const type = page.headers.get('Content-Type') ?? '';
  if (!page.ok || !type.includes('text/html')) return page;
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const title = await fetchTitle(env.SHARE_API_URL, id ?? '');
  const url = new URL(request.url);
  return applyTitle(page, title, url.origin + url.pathname);
};
