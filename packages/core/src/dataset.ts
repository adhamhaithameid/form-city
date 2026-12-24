import { columnRole, detectKind, looksLikeLinks } from './detect';
import { hash } from './text';
import type { Dataset, Question, QuestionKind, RawTable, Section, SourceKind } from './types';
import { SCHEMA_VERSION } from './types';

export interface BuildOptions {
  name: string;
  kind?: SourceKind;
  /** User corrections, by column index. They win over detection. */
  overrides?: Record<number, QuestionKind>;
  /** Questions per section when the source has no pages. Default 4. */
  sectionSize?: number;
}

/** The non-empty, trimmed cells of one column. */
export const columnCells = (table: RawTable, i: number): string[] =>
  table.rows.map((r) => (r[i] ?? '').trim()).filter(Boolean);

/** The rows of a grid question become columns with one title and the row in brackets: "How good was it? [Food]". */
const GRID = /^(.+\S)\s*\[([^[\]]+)\]$/s;

/** Turn a RawTable into typed questions and sections. Re-run it after a user override; no re-parse needed. */
export function buildDataset(table: RawTable, opts: BuildOptions): Dataset {
  const questions: Question[] = [];
  let timestampColumn: number | undefined;
  // A grid is two or more columns, side by side, with the same title.
  const parts = table.header.map((h) => GRID.exec(h));
  const inGrid = (i: number) => parts[i] && [i - 1, i + 1].some((k) => parts[k]?.[1] === parts[i]?.[1]);
  const gridOf = new Map<string, string>(); // question to the title of its grid

  table.header.forEach((title, i) => {
    const role = columnRole(title);
    if (role === 'timestamp') {
      timestampColumn ??= i;
      return;
    }
    const cells = columnCells(table, i);
    if (role === 'skip' || cells.length === 0 || looksLikeLinks(cells)) return;
    const override = opts.overrides?.[i];
    const id = hash(`${title}#${i}`);
    const grid = inGrid(i) ? parts[i] : null;
    if (grid) gridOf.set(id, grid[1] as string);
    questions.push({
      id,
      title: grid ? (grid[2] as string).trim() : title,
      kind: override ?? detectKind(cells),
      kindSource: override ? 'user' : 'detected',
      columnIndex: i
    });
  });

  const size = Math.max(1, opts.sectionSize ?? 4);
  const sections: Section[] = [];
  // Each grid is a section with its own title. The questions between the grids fill sections of the chosen size.
  let last: { grid: string | undefined; ids: string[] } | undefined;
  for (const q of questions) {
    const grid = gridOf.get(q.id);
    if (last && last.grid === grid && (grid !== undefined || last.ids.length < size)) {
      last.ids.push(q.id);
      continue;
    }
    last = { grid, ids: [q.id] };
    const n = sections.length + 1;
    sections.push({ id: `s${n}`, title: grid ?? `Section ${n}`, questionIds: last.ids });
  }

  return {
    id: hash(`${opts.name}|${table.header.join('\u0001')}|${table.rows.length}`),
    title: opts.name,
    questions,
    sections,
    responseCount: table.rows.length,
    source: { kind: opts.kind ?? 'csv', name: opts.name },
    ...(timestampColumn === undefined ? {} : { timestampColumn }),
    schemaVersion: SCHEMA_VERSION
  };
}
