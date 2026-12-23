import { msg } from '../i18n/msg';
import { MAX_CELL_CHARS, ParseError, aggregate, applyThemes, buildDataset, parseTable } from '@form-city/core';
import type { Aggregates, Dataset, QuestionKind, RawTable, SavedThemes, Snapshot, SnapshotCityConfig, SourceKind } from '@form-city/core';
import { generateCity, type CitySpec } from '@form-city/city';

/** Browser limit from PLAN 7.4: 10,000 rows are about 1 MB, so 10 MB leaves room. A file counts bytes, text counts characters. */
export const MAX_BYTES = 10 * 1024 * 1024;
/** Table limits for every source. A saved project is checked against the same numbers, so what imports also reopens. */
export const MAX_ROWS = 100_000;
export const MAX_COLUMNS = 500;
export const TOO_LARGE = msg('This file is larger than 10 MB. Export fewer columns or rows.');
const TOO_MANY = msg('This table has too many rows or columns (over 100,000 rows or 500 columns). Split it into smaller files.');
export const KINDS: QuestionKind[] = ['single', 'multi', 'scale', 'number', 'text', 'date'];
export const KIND_NAMES: Record<QuestionKind, string> = { single: msg('One answer each'), multi: msg('Several answers each'), scale: msg('Rating'), number: msg('Number'), text: msg('Written answers'), date: msg('Date') };

export type LoadResult = { ok: true; table: RawTable } | { ok: false; error: string };
export type XlsxResult = { ok: true; table: RawTable; sheets: string[]; sheet: string } | { ok: false; error: string };

/** A coarse reason code for a failed import. Sent as telemetry in place of the message. */
export function importReason(message: string): 'too_large' | 'one_column' | 'no_rows' | 'no_header' | 'unreadable' | 'empty_input' | 'other' {
  if (message.startsWith('This file is larger') || message.startsWith('This table has too many')) return 'too_large';
  if (message.startsWith('Found only one column')) return 'one_column';
  if (message.startsWith('Found a header row but') || message.startsWith('This sheet is empty') || message.startsWith('This workbook has no sheets')) return 'no_rows';
  if (message.startsWith('No header row')) return 'no_header';
  if (message.startsWith('Could not read') || message.startsWith('This is not a Form City file') || message.startsWith('Could not analyze')) return 'unreadable';
  if (/first\.$|^Choose a /.test(message)) return 'empty_input';
  return 'other';
}

/** Shared checks for every source: at least two columns and at least one response. */
function checkTable(table: RawTable): LoadResult {
  if (table.header.length > MAX_COLUMNS || table.rows.length > MAX_ROWS) return { ok: false, error: TOO_MANY };
  if (table.header.length < 2) return { ok: false, error: msg('Found only one column. Check that the first row holds the question titles.') };
  if (table.rows.length === 0) return { ok: false, error: msg('Found a header row but no responses.') };
  return { ok: true, table };
}

/** Parse text from a file or from pasted cells. Never throws: the wizard shows the error. */
export function loadText(text: string): LoadResult {
  if (text.length > MAX_BYTES) return { ok: false, error: TOO_LARGE };
  try {
    return checkTable(parseTable(text));
  } catch (e) {
    return { ok: false, error: e instanceof ParseError ? e.message : msg('No header row found. The first row must hold the question titles.') };
  }
}

/** Turn a grid of cell strings (first row = header) into a RawTable. Blank rows are dropped, short rows are padded, the header is trimmed. */
export function gridToTable(grid: string[][]): LoadResult {
  const [header, ...rows] = grid.filter((r) => r.some((c) => c.trim() !== ''));
  if (!header) return { ok: false, error: msg('This sheet is empty. Choose another sheet.') };
  const width = header.length;
  if (grid.some((r) => r.some((c) => c.length > MAX_CELL_CHARS)))
    return { ok: false, error: msg('A cell is too long (over 10000 characters). Shorten it or split the file.') };
  return checkTable({
    header: header.map((h) => h.trim()),
    rows: rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ''))
  });
}

export interface Project {
  name: string;
  source: SourceKind;
  table: RawTable;
  dataset: Dataset;
  aggregates: Aggregates;
  city: CitySpec;
  overrides: Record<number, QuestionKind>;
  sectionSize: number;
  seed: number;
  /** Set when the owner changed the city scale or tiers. Published with the city. */
  scaleMode?: SnapshotCityConfig['scaleMode'];
  tiers?: SnapshotCityConfig['tiers'];
  /** Themes for the written answers of a column. */
  themes?: Record<number, SavedThemes>;
  /** Someone sent only the results: there is no table. */
  results?: Snapshot;
}

export interface AnalyzeOptions {
  name: string;
  source: SourceKind;
  overrides?: Record<number, QuestionKind>;
  sectionSize?: number;
  seed?: number;
  scaleMode?: SnapshotCityConfig['scaleMode'];
  tiers?: SnapshotCityConfig['tiers'];
  themes?: Record<number, SavedThemes>;
  results?: Snapshot;
}

/** RawTable in, a whole project out. Re-run it after every user fix; nothing is parsed again. */
export function analyze(table: RawTable, opts: AnalyzeOptions): Project {
  const overrides = opts.overrides ?? {};
  const sectionSize = opts.sectionSize ?? 4;
  const seed = opts.seed ?? 1;
  if (opts.results) {
    const { dataset, aggregates } = opts.results;
    const scaleMode = opts.scaleMode ?? opts.results.city.scaleMode;
    return { name: opts.name, source: opts.source, table, dataset, aggregates, city: generateCity(aggregates, dataset, { ...opts.results.city, seed, scaleMode }), overrides, sectionSize, seed, ...(scaleMode && { scaleMode }), results: opts.results };
  }
  const dataset = buildDataset(table, { name: opts.name, kind: opts.source, overrides, sectionSize });
  const counted = aggregate(dataset, table);
  const aggregates = opts.themes ? applyThemes(counted, dataset, opts.themes) : counted;
  return {
    name: opts.name,
    source: opts.source,
    table,
    dataset,
    aggregates,
    city: generateCity(aggregates, dataset, { seed, scaleMode: opts.scaleMode, tiers: opts.tiers }),
    overrides,
    sectionSize,
    seed,
    ...(opts.scaleMode && { scaleMode: opts.scaleMode }),
    ...(opts.tiers && { tiers: opts.tiers }),
    ...(opts.themes && { themes: opts.themes })
  };
}
