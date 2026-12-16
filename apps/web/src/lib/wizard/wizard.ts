import { aggregate, buildDataset, parseTable } from '@form-city/core';
import type { Aggregates, Dataset, QuestionKind, RawTable, SnapshotCityConfig, SourceKind } from '@form-city/core';
import { generateCity, type CitySpec } from '@form-city/city';

/** Browser limit from PLAN 7.4: 10,000 rows are about 1 MB, so 10 MB leaves room. */
export const MAX_BYTES = 10 * 1024 * 1024;
export const KINDS: QuestionKind[] = ['single', 'multi', 'scale', 'number', 'text', 'date'];

export type LoadResult = { ok: true; table: RawTable } | { ok: false; error: string };
export type XlsxResult = { ok: true; table: RawTable; sheets: string[]; sheet: string } | { ok: false; error: string };

/** Shared checks for every source: at least two columns and at least one response. */
function checkTable(table: RawTable): LoadResult {
  if (table.header.length < 2) return { ok: false, error: 'Found only one column. Check that the first row holds the question titles.' };
  if (table.rows.length === 0) return { ok: false, error: 'Found a header row but no responses.' };
  return { ok: true, table };
}

/** Parse text from a file or from pasted cells. Never throws: the wizard shows the error. */
export function loadText(text: string): LoadResult {
  if (text.length > MAX_BYTES) return { ok: false, error: 'This file is larger than 10 MB. Export fewer columns or rows.' };
  try {
    return checkTable(parseTable(text));
  } catch {
    return { ok: false, error: 'No header row found. The first row must hold the question titles.' };
  }
}

/** Turn a grid of cell strings (first row = header) into a RawTable. Blank rows are dropped, short rows are padded, the header is trimmed. */
export function gridToTable(grid: string[][]): LoadResult {
  const [header, ...rows] = grid.filter((r) => r.some((c) => c.trim() !== ''));
  if (!header) return { ok: false, error: 'This sheet is empty. Choose another sheet.' };
  const width = header.length;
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
}

export interface AnalyzeOptions {
  name: string;
  source: SourceKind;
  overrides?: Record<number, QuestionKind>;
  sectionSize?: number;
  seed?: number;
  scaleMode?: SnapshotCityConfig['scaleMode'];
  tiers?: SnapshotCityConfig['tiers'];
}

/** RawTable in, a whole project out. Re-run it after every user fix; nothing is parsed again. */
export function analyze(table: RawTable, opts: AnalyzeOptions): Project {
  const overrides = opts.overrides ?? {};
  const sectionSize = opts.sectionSize ?? 4;
  const seed = opts.seed ?? 1;
  const dataset = buildDataset(table, { name: opts.name, kind: opts.source, overrides, sectionSize });
  const aggregates = aggregate(dataset, table);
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
    ...(opts.tiers && { tiers: opts.tiers })
  };
}
