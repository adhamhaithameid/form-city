import { MAX_CELL_CHARS, buildSnapshot, checkPublishable, detectPersonalColumns, parseSnapshot, parseThemes, type QuestionKind, type RawTable, type SavedThemes, type Snapshot, type SnapshotReport, type SourceKind } from '@form-city/core';
import { msg } from '../i18n/msg';
import { parseView, type SharedView } from './view';
import { KINDS, MAX_COLUMNS, MAX_ROWS, type Project } from '../wizard/wizard';

const FILE_FORMAT = 'formcity';
export const FILE_VERSION = 2;
const SOURCES: SourceKind[] = ['csv', 'xlsx', 'paste', 'sheet'];

/** What we keep: the raw table and the user's choices. Aggregates and the city are recomputed, so they never go stale. */
export interface SavedProject {
  name: string;
  source: SourceKind;
  table: RawTable;
  overrides: Record<number, QuestionKind>;
  sectionSize: number;
  seed: number;
  /** What height shows. Left out: the share. */
  scaleMode?: 'share' | 'count';
  /** Themes for the written answers of a column. Made one time, and never again when the project opens. */
  themes?: Record<number, SavedThemes>;
  /** Only the results: the table is empty, and nobody can get the answers of one person back. */
  results?: Snapshot;
  /** Only in a file that somebody sends. */
  view?: SharedView;
}

export const savedOf = (p: Project): SavedProject => ({
  name: p.name,
  source: p.source,
  table: p.table,
  overrides: p.overrides,
  sectionSize: p.sectionSize,
  seed: p.seed,
  ...(p.scaleMode ? { scaleMode: p.scaleMode } : {}),
  ...(p.themes && Object.keys(p.themes).length ? { themes: p.themes } : {}),
  ...(p.results ? { results: p.results } : {})
});

/**
 * The record we store and the .formcity file hold: plain JSON, versioned. A file with every response stays version 1, so an
 * older app opens it too. Only a file with results alone needs version 2.
 */
export const toRecord = (s: SavedProject) => ({ format: FILE_FORMAT, version: s.results ? FILE_VERSION : 1, ...s });

const NO_TABLE: RawTable = { header: ['Results only'], rows: [] };
/**
 * A copy for other people: counts and shares, with no table. It leaves out written answers, dates, columns that look like
 * names or contact details, and answers that fewer than 3 people gave (the rules of buildSnapshot).
 */
export function resultsOf(p: Project): { ok: true; saved: SavedProject; report: SnapshotReport } | { ok: false; error: string } {
  if (p.results) return { ok: true, saved: savedOf(p), report: { removedColumns: [], hiddenOptions: 0, hiddenInQuestions: [], countOnlyQuestions: [] } };
  const { snapshot, report } = buildSnapshot({ dataset: p.dataset, aggregates: p.aggregates, city: { seed: p.seed, ...(p.scaleMode ? { scaleMode: p.scaleMode } : {}), ...(p.tiers ? { tiers: p.tiers } : {}) }, theme: 'system' }, { personalColumns: detectPersonalColumns(p.table) });
  const check = checkPublishable(snapshot);
  if (!check.ok) return { ok: false, error: msg('This survey cannot be shared as results only, because a number could show what one person answered.') };
  return { ok: true, report, saved: { name: p.name, source: p.source, table: NO_TABLE, overrides: {}, sectionSize: p.sectionSize, seed: p.seed, ...(p.scaleMode ? { scaleMode: p.scaleMode } : {}), results: snapshot } };
}
/** The file that somebody sends, with what is on the screen now. A place that the results leave out is not in it. */
export function toShare(s: SavedProject, view: SharedView): string {
  const d = s.results?.dataset;
  const { districtId, questionId, ...rest } = view;
  return toFile({ ...s, view: { ...rest, ...(districtId && (!d || d.sections.some((x) => x.id === districtId)) ? { districtId } : {}), ...(questionId && (!d || d.questions.some((q) => q.id === questionId)) ? { questionId } : {}) } });
}
export const toFile = (s: SavedProject): string => JSON.stringify(toRecord(s));

const isStrings = (x: unknown): x is string[] => Array.isArray(x) && x.every((v: unknown) => typeof v === 'string');

/** The table, or what is wrong with it. */
function parseRawTable(value: unknown): RawTable | string {
  const t = value as { header?: unknown; rows?: unknown } | null | undefined;
  if (!t || !isStrings(t.header) || t.header.length === 0 || t.header.length > MAX_COLUMNS) return msg('The file has no valid header row.');
  const { header, rows } = t;
  const valid = (r: unknown): r is string[] => isStrings(r) && r.length === header.length;
  if (!Array.isArray(rows) || rows.length > MAX_ROWS || !rows.every(valid)) return msg('The responses in the file are not valid.');
  return { header, rows };
}

/** The question types that the owner set by hand, or null when one is wrong. */
function parseOverrides(value: unknown, width: number): Record<number, QuestionKind> | null {
  const out: Record<number, QuestionKind> = {};
  for (const [k, kind] of Object.entries((value ?? {}) as Record<string, unknown>)) {
    const col = Number(k);
    if (!Number.isInteger(col) || col < 0 || col >= width || !KINDS.includes(kind as QuestionKind)) return null;
    out[col] = kind as QuestionKind;
  }
  return out;
}

/** The themes of each column, or null when one set is wrong. */
function parseAllThemes(value: unknown, table: RawTable): Record<number, SavedThemes> | null {
  const out: Record<number, SavedThemes> = {};
  if (typeof value !== 'object') return null;
  for (const [k, set] of Object.entries((value ?? {}) as Record<string, unknown>)) {
    const col = Number(k);
    const themes = parseThemes(set, table.rows.length);
    if (!Number.isInteger(col) || col < 0 || col >= table.header.length || !themes) return null;
    out[col] = themes;
  }
  return out;
}

/** The results of a file that has no table, or what is wrong with them. */
function parseResults(value: unknown): Snapshot | string | undefined {
  if (value === undefined) return undefined;
  const parsed = parseSnapshot(value);
  if (!parsed.ok) return msg('The results in the file are not valid.');
  // A file that breaks a privacy rule was changed by hand. Do not show it.
  return checkPublishable(parsed.snapshot).ok ? parsed.snapshot : msg('The results in the file break a privacy rule.');
}

/** Check data from a file or from storage. It is untrusted: a shared file can hold anything. */
export function parseSaved(value: unknown): { ok: true; saved: SavedProject } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  if (typeof value !== 'object' || value === null) return bad(msg('This is not a Form City file.'));
  const v = value as Record<string, unknown>;
  if (v.format !== FILE_FORMAT) return bad(msg('This is not a Form City file.'));
  if (typeof v.version !== 'number' || v.version > FILE_VERSION) return bad(msg('This file was made by a newer version of Form City.'));
  const results = parseResults(v.results);
  if (typeof results === 'string') return bad(results);
  const table = results ? NO_TABLE : parseRawTable(v.table);
  if (typeof table === 'string') return bad(table);
  const width = table.header.length;
  if (typeof v.name !== 'string' || v.name === '' || v.name.length > 200) return bad(msg('The file has no valid name.'));
  if (!SOURCES.includes(v.source as SourceKind)) return bad(msg('The file has an unknown source.'));
  const { sectionSize, seed } = v;
  if (typeof sectionSize !== 'number' || !Number.isInteger(sectionSize) || sectionSize < 1 || sectionSize > 20) return bad(msg('The file has an invalid section size.'));
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed)) return bad(msg('The file has an invalid seed.'));
  if (v.scaleMode !== undefined && v.scaleMode !== 'share' && v.scaleMode !== 'count') return bad(msg('The file has an unknown scale.'));
  const overrides = parseOverrides(v.overrides, width);
  if (!overrides) return bad(msg('The file has an invalid type setting.'));
  const themes = parseAllThemes(v.themes ?? {}, table);
  if (!themes) return bad(msg('The themes in the file are not valid.'));
  const view = parseView(v.view);
  return { ok: true, saved: { name: v.name, source: v.source as SourceKind, table, overrides, sectionSize, seed, ...(v.scaleMode ? { scaleMode: v.scaleMode } : {}), ...(Object.keys(themes).length ? { themes } : {}), ...(results ? { results } : {}), ...(view ? { view } : {}) } };
}

const tooLong = (cells: string[]) => cells.some((c) => c.length > MAX_CELL_CHARS);

/** Open a file someone sent. The cell cap lives here, not in parseSaved: a project this app stored itself must always reopen. */
export function fromFile(text: string) {
  try {
    const opened = parseSaved(JSON.parse(text));
    if (opened.ok && (tooLong(opened.saved.table.header) || opened.saved.table.rows.some(tooLong))) return { ok: false as const, error: msg('A cell in the file is too long (over 10000 characters).') };
    return opened;
  } catch {
    return { ok: false as const, error: msg('This is not a Form City file.') };
  }
}
