import { describe, expect, it } from 'vitest';
import { choiceText, EMPTY, HEADING_FONTS, parseState, stackFor, UI_FONTS } from './catalog';

describe('font lab state', () => {
  it('reads a stored choice', () => {
    expect(parseState('{"ui":"inter","heading":"newsreader"}')).toEqual({ ui: 'inter', heading: 'newsreader' });
  });
  it('ignores bad JSON, wrong types, and unknown or cross-role ids', () => {
    expect(parseState('{nope')).toEqual(EMPTY);
    expect(parseState(null)).toEqual(EMPTY);
    expect(parseState('42')).toEqual(EMPTY);
    expect(parseState('{"ui":"newsreader","heading":7}')).toEqual(EMPTY);
    expect(parseState('{"ui":"comic-sans"}')).toEqual(EMPTY);
  });
  it('builds a stack with the Arabic face and the system fallback', () => {
    expect(stackFor('ui', 'inter')).toBe("'Inter Variable', 'IBM Plex Sans Arabic', var(--fc-font-system)");
    expect(stackFor('heading', 'fraunces')).toContain('ui-serif');
    expect(stackFor('ui', null)).toBeNull();
    expect(stackFor('ui', 'unknown')).toBeNull();
  });
  it('writes the text to copy', () => {
    expect(choiceText({ ui: 'inter', heading: 'newsreader' })).toBe('UI: Inter, Heading: Newsreader');
    expect(choiceText(EMPTY)).toBe('UI: System (current), Heading: System (current)');
  });
  it('has unique ids', () => {
    const ids = [...UI_FONTS, ...HEADING_FONTS].map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
