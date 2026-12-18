import { describe, expect, it } from 'vitest';
import { inlinePieces, latestRelease, parseChangelog } from './parse';

const MD = `# Changelog

Intro text that is not a release.

## [Unreleased]

### Added
- First \`thing\`.
- Second thing that wraps
  onto a second line.

### Changed

- A change.

## [0.0.3] - 2026-12-18

### Fixed
- A fix.

## [0.0.1] \u2014 2026-12-11

- A bullet with no section.
`;

describe('parseChangelog', () => {
  const r = parseChangelog(MD);
  it('finds the releases in order', () => {
    expect(r.map((x) => x.version)).toEqual(['Unreleased', '0.0.3', '0.0.1']);
    expect(r.map((x) => x.date)).toEqual(['', '2026-12-18', '2026-12-11']);
  });
  it('groups bullets by section and joins wrapped lines', () => {
    expect(r[0]?.sections.map((s) => s.title)).toEqual(['Added', 'Changed']);
    expect(r[0]?.sections[0]?.items).toEqual(['First `thing`.', 'Second thing that wraps onto a second line.']);
    expect(r[0]?.sections[1]?.items).toEqual(['A change.']);
  });
  it('keeps a bullet that has no section under an untitled section', () => {
    expect(r[2]?.sections).toEqual([{ title: '', items: ['A bullet with no section.'] }]);
  });
  it('picks the latest numbered release, never Unreleased', () => {
    expect(latestRelease(r)?.version).toBe('0.0.3');
    expect(latestRelease(parseChangelog('## [Unreleased]\n- x'))).toBeUndefined();
  });
  it('returns nothing for an empty file', () => {
    expect(parseChangelog('')).toEqual([]);
  });
});

describe('inlinePieces', () => {
  it('splits code spans', () => {
    expect(inlinePieces('Open `/app` now')).toEqual([
      { text: 'Open ', code: false },
      { text: '/app', code: true },
      { text: ' now', code: false }
    ]);
  });
  it('keeps an unpaired backtick as text, and never makes HTML', () => {
    expect(inlinePieces('a ` b')).toEqual([{ text: 'a ', code: false }, { text: '` b', code: false }]);
    expect(inlinePieces('<img src=x onerror=1>')).toEqual([{ text: '<img src=x onerror=1>', code: false }]);
  });
});
