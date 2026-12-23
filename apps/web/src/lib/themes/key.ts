/**
 * The API key of the owner. It lives in this tab. It goes into the storage of this browser only when the owner asks for that.
 * It never goes into a project, a file, a link, or a log.
 */
const KEY = 'formcity.aiKey';
let inTab = '';

export function readKey(): { key: string; kept: boolean } {
  try {
    const kept = localStorage.getItem(KEY);
    if (kept) return { key: kept, kept: true };
  } catch { /* storage is blocked: only the tab has it */ }
  return { key: inTab, kept: false };
}
export function writeKey(key: string, keep: boolean) {
  inTab = key;
  try {
    if (keep && key) localStorage.setItem(KEY, key);
    else localStorage.removeItem(KEY);
  } catch { /* the tab still has it */ }
}
/** The shape of a Claude key. A wrong paste shows an error here, and no answer is sent. */
export const looksLikeKey = (s: string) => /^sk-ant-[\w-]{20,}$/.test(s.trim());
