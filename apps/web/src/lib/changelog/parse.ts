/** A tiny parser for CHANGELOG.md (Keep a Changelog style). Pure: no DOM, no imports. */
export type Section = { title: string; items: string[] };
export type Release = { version: string; date: string; sections: Section[] };
export type Piece = { text: string; code: boolean };

const VERSION = /^##\s+\[?([^\]\s]+)\]?\s*(?:[-\u2013\u2014]\s*(\S.*))?$/;

/** Read the file into releases, newest first as written. Text before the first `## ` heading is dropped. */
export function parseChangelog(md: string): Release[] {
  const releases: Release[] = [];
  let release: Release | undefined;
  let section: Section | undefined;
  let last: string[] | undefined; // the item list that a wrapped line continues

  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const head = line.match(VERSION);
    if (head && !line.startsWith('###')) {
      release = { version: head[1] as string, date: head[2]?.trim() ?? '', sections: [] };
      releases.push(release);
      section = undefined;
      last = undefined;
    } else if (!release) {
      continue;
    } else if (line.startsWith('### ')) {
      section = { title: line.slice(4).trim(), items: [] };
      release.sections.push(section);
      last = undefined;
    } else if (/^\s*[-*]\s+/.test(line)) {
      if (!section) {
        section = { title: '', items: [] };
        release.sections.push(section);
      }
      section.items.push(line.replace(/^\s*[-*]\s+/, ''));
      last = section.items;
    } else if (line.trim() === '') {
      last = undefined;
    } else if (last && /^\s+\S/.test(line)) {
      last[last.length - 1] += ' ' + line.trim(); // a wrapped bullet
    }
  }
  return releases;
}

/** Split text on `code` spans. The caller renders each piece as a text node, so no HTML is ever parsed. */
export function inlinePieces(text: string): Piece[] {
  const out: Piece[] = [];
  text.split('`').forEach((part, i, all) => {
    // An odd number of backticks leaves the last piece unpaired: show it as plain text with its backtick.
    const closed = i % 2 === 1 && i < all.length - 1;
    const unpaired = i % 2 === 1 && !closed;
    const piece = unpaired ? '`' + part : part;
    if (piece) out.push({ text: piece, code: closed });
  });
  return out;
}

/** The newest release that has a real version number, not "Unreleased". */
export const latestRelease = (releases: Release[]): Release | undefined =>
  releases.find((r) => /^\d+\.\d+\.\d+/.test(r.version));
