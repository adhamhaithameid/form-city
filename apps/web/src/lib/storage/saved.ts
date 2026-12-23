import { MAX_CELL_CHARS, type QuestionKind, type RawTable, type SourceKind } from '@form-city/core';
import { KINDS, MAX_COLUMNS, MAX_ROWS, type Project } from '../wizard/wizard';

const FILE_FORMAT = 'formcity';
export const FILE_VERSION = 1;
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
}

export const savedOf = (p: Project): SavedProject => ({
  name: p.name,
  source: p.source,
  table: p.table,
  overrides: p.overrides,
  sectionSize: p.sectionSize,
  seed: p.seed,
  ...(p.scaleMode ? { scaleMode: p.scaleMode } : {})
});

/** The record we store and the .formcity file hold: plain JSON, versioned. */
export const toRecord = (s: SavedProject) => ({ format: FILE_FORMAT, version: FILE_VERSION, ...s });
export const toFile = (s: SavedProject): string => JSON.stringify(toRecord(s));

const isStrings = (x: unknown): x is string[] => Array.isArray(x) && x.every((v: unknown) => typeof v === 'string');

/** The table, or what is wrong with it. */
function parseRawTable(value: unknown): RawTable | string {
  const t = value as { header?: unknown; rows?: unknown } | null | undefined;
  if (!t || !isStrings(t.header) || t.header.length === 0 || t.header.length > MAX_COLUMNS) return 'The file has no valid header row.';
  const { header, rows } = t;
  const valid = (r: unknown): r is string[] => isStrings(r) && r.length === header.length;
  if (!Array.isArray(rows) || rows.length > MAX_ROWS || !rows.every(valid)) return 'The responses in the file are not valid.';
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

/** Check data from a file or from storage. It is untrusted: a shared file can hold anything. */
export function parseSaved(value: unknown): { ok: true; saved: SavedProject } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  if (typeof value !== 'object' || value === null) return bad('This is not a Form City file.');
  const v = value as Record<string, unknown>;
  if (v.format !== FILE_FORMAT) return bad('This is not a Form City file.');
  if (typeof v.version !== 'number' || v.version > FILE_VERSION) return bad('This file was made by a newer version of Form City.');
  const table = parseRawTable(v.table);
  if (typeof table === 'string') return bad(table);
  const width = table.header.length;
  if (typeof v.name !== 'string' || v.name === '' || v.name.length > 200) return bad('The file has no valid name.');
  if (!SOURCES.includes(v.source as SourceKind)) return bad('The file has an unknown source.');
  const { sectionSize, seed } = v;
  if (typeof sectionSize !== 'number' || !Number.isInteger(sectionSize) || sectionSize < 1 || sectionSize > 20) return bad('The file has an invalid section size.');
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed)) return bad('The file has an invalid seed.');
  if (v.scaleMode !== undefined && v.scaleMode !== 'share' && v.scaleMode !== 'count') return bad('The file has an unknown scale.');
  const overrides = parseOverrides(v.overrides, width);
  if (!overrides) return bad('The file has an invalid type setting.');
  return { ok: true, saved: { name: v.name, source: v.source as SourceKind, table, overrides, sectionSize, seed, ...(v.scaleMode ? { scaleMode: v.scaleMode } : {}) } };
}

const tooLong = (cells: string[]) => cells.some((c) => c.length > MAX_CELL_CHARS);

/** Open a file someone sent. The cell cap lives here, not in parseSaved: a project this app stored itself must always reopen. */
export function fromFile(text: string) {
  try {
    const opened = parseSaved(JSON.parse(text));
    if (opened.ok && (tooLong(opened.saved.table.header) || opened.saved.table.rows.some(tooLong))) return { ok: false as const, error: 'A cell in the file is too long (over 10000 characters).' };
    return opened;
  } catch {
    return { ok: false as const, error: 'This is not a Form City file.' };
  }
}
