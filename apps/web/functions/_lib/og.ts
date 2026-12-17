// Link previews for /c/{shareId}. The page is a static shell, so a crawler sees only the default meta tags.
// The Pages Function in functions/c/[id].ts asks the share Worker for the city title and puts it in the head.
// The title is untrusted text from an imported file: it only goes in through HTMLRewriter attribute and text setters.

export const MAX_TITLE = 120;
export const META_TIMEOUT_MS = 1000;
const SHARE_ID = /^[A-Za-z0-9_-]{22}$/;

/** Clean the title: no control characters, collapsed spaces, at most MAX_TITLE characters. Empty means no title. */
export function cleanTitle(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const text = raw.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return [...text].slice(0, MAX_TITLE).join('');
}

/** Ask the Worker for the title. Returns '' on any problem. Never throws. Never logs. */
export async function fetchTitle(apiUrl: string | undefined, shareId: string, fetcher: typeof fetch = fetch): Promise<string> {
  if (!apiUrl || !SHARE_ID.test(shareId)) return '';
  try {
    const res = await fetcher(`${apiUrl.replace(/\/+$/, '')}/api/cities/${shareId}/meta`, { signal: AbortSignal.timeout(META_TIMEOUT_MS) });
    if (!res.ok) return '';
    return cleanTitle(((await res.json()) as { title?: unknown }).title);
  } catch {
    return '';
  }
}

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Add the per-page tags of a shared city to an HTML response. An empty title returns the response unchanged.
 * app.html holds only the tags that are the same on every page (type, site name, image), so the
 * landing page can set its own title tags without duplicates. Here they are added at the end of the head, escaped.
 */
export function applyTitle(response: Response, title: string, pageUrl?: string): Response {
  if (!title) return response;
  const full = escapeHtml(`${title} | Form City`);
  let hasTitle = false;
  const tags = [
    `<meta property="og:title" content="${full}" />`,
    `<meta name="twitter:title" content="${full}" />`,
    ...(pageUrl ? [`<meta property="og:url" content="${escapeHtml(pageUrl)}" />`] : [])
  ];
  return new HTMLRewriter()
    .on('title', {
      element(el) {
        hasTitle = true;
        el.setInnerContent(`${title} | Form City`); // text, escaped by HTMLRewriter
      }
    })
    .on('head', {
      element(el) {
        el.onEndTag((end) => {
          end.before([...(hasTitle ? [] : [`<title>${full}</title>`]), ...tags].join(''), { html: true });
        });
      }
    })
    .transform(response);
}
