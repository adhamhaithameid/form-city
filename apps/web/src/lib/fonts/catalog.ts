/** Font choices for the font lab. Every font is self-hosted from a @fontsource package and loads only when picked. */

export type FontRole = 'ui' | 'heading';
export type FontChoice = { id: string; label: string; family: string; note: string; generic: 'sans-serif' | 'serif' };

export const UI_FONTS: FontChoice[] = [
  { id: 'inter', label: 'Inter', family: 'Inter Variable', generic: 'sans-serif', note: 'Neutral screen workhorse' },
  { id: 'ibm-plex-sans', label: 'IBM Plex Sans', family: 'IBM Plex Sans Variable', generic: 'sans-serif', note: 'Owner rule: IBM Plex' },
  { id: 'atkinson-hyperlegible-next', label: 'Atkinson Hyperlegible Next', family: 'Atkinson Hyperlegible Next Variable', generic: 'sans-serif', note: 'Built for low vision' },
  { id: 'source-sans-3', label: 'Source Sans 3', family: 'Source Sans 3 Variable', generic: 'sans-serif', note: 'Calm and compact' },
  { id: 'dm-sans', label: 'DM Sans', family: 'DM Sans Variable', generic: 'sans-serif', note: 'Geometric, friendly' },
  { id: 'manrope', label: 'Manrope', family: 'Manrope Variable', generic: 'sans-serif', note: 'Modern, slightly wide' },
  { id: 'lexend', label: 'Lexend', family: 'Lexend Variable', generic: 'sans-serif', note: 'Tuned for reading speed' },
  { id: 'public-sans', label: 'Public Sans', family: 'Public Sans Variable', generic: 'sans-serif', note: 'Plain, civic' },
  { id: 'figtree', label: 'Figtree', family: 'Figtree Variable', generic: 'sans-serif', note: 'Warm, clear digits' }
];

export const HEADING_FONTS: FontChoice[] = [
  { id: 'newsreader', label: 'Newsreader', family: 'Newsreader Variable', generic: 'serif', note: 'Editorial serif' },
  { id: 'source-serif-4', label: 'Source Serif 4', family: 'Source Serif 4 Variable', generic: 'serif', note: 'Sturdy, readable serif' },
  { id: 'fraunces', label: 'Fraunces', family: 'Fraunces Variable', generic: 'serif', note: 'Soft, characterful serif' },
  { id: 'ibm-plex-serif', label: 'IBM Plex Serif', family: 'IBM Plex Serif', generic: 'serif', note: 'Pairs with IBM Plex Sans' },
  { id: 'space-grotesk', label: 'Space Grotesk', family: 'Space Grotesk Variable', generic: 'sans-serif', note: 'Technical sans display' },
  { id: 'instrument-serif', label: 'Instrument Serif', family: 'Instrument Serif', generic: 'serif', note: 'Condensed display serif, one weight' }
];

/** The Arabic face. It follows every picked font, so Arabic text never falls back to a system font. */
export const ARABIC_ID = 'ibm-plex-sans-arabic';
const ARABIC_FAMILY = 'IBM Plex Sans Arabic';

export const DEFAULT_LABEL = 'System (current)';
export type FontState = { ui: string | null; heading: string | null }; // null: the system stack
export const EMPTY: FontState = { ui: null, heading: null };

const list = (role: FontRole) => (role === 'ui' ? UI_FONTS : HEADING_FONTS);
export const find = (role: FontRole, id: string | null) => (id ? list(role).find((f) => f.id === id) : undefined);

/** Value for --fc-font-ui or --fc-font-heading. `null` means: remove the variable and use the default stack in app.css. */
export function stackFor(role: FontRole, id: string | null): string | null {
  const f = find(role, id);
  if (!f) return null;
  // The system stack comes last, so a slow or failed download never leaves a gap.
  const tail = role === 'ui' ? 'var(--fc-font-system)' : f.generic === 'serif' ? 'ui-serif, Georgia, serif' : 'var(--fc-font-system)';
  return `'${f.family}', '${ARABIC_FAMILY}', ${tail}`;
}

/** Read a stored value. Unknown ids and bad JSON give the default, never an error. */
export function parseState(raw: string | null): FontState {
  try {
    const v: unknown = JSON.parse(raw ?? 'null');
    if (typeof v !== 'object' || v === null) return EMPTY;
    const o = v as Record<string, unknown>;
    const pick = (role: FontRole) => {
      const id = o[role];
      return typeof id === 'string' && find(role, id) ? id : null;
    };
    return { ui: pick('ui'), heading: pick('heading') };
  } catch {
    return EMPTY;
  }
}

/** The text the owner copies, for example `UI: Inter, Heading: Newsreader`. */
export function choiceText(s: FontState): string {
  return `UI: ${find('ui', s.ui)?.label ?? DEFAULT_LABEL}, Heading: ${find('heading', s.heading)?.label ?? DEFAULT_LABEL}`;
}

// One lazy chunk of CSS per font. Vite splits each file and loads it on the first call.
const loaders = import.meta.glob('./css/*.css');
export function loadFont(id: string): Promise<unknown> {
  const load = loaders[`./css/${id}.css`];
  return load ? load() : Promise.resolve();
}
