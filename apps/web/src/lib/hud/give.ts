/** A phone that can hand a file to WhatsApp, email, and other apps. */
export const canSend = () => matchMedia('(pointer: coarse)').matches && !!navigator.canShare;
/** Give a file to the person: the share sheet on a phone, and a download everywhere else. */
export async function give(blob: Blob, name: string, share = false): Promise<void> {
  const file = new File([blob], name, { type: blob.type });
  if (share && canSend() && navigator.canShare({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // the person closed the sheet
    }
  }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** A name that every file system takes. */
export const fileName = (title: string, end: string) => `${title.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'city'}.${end}`;
