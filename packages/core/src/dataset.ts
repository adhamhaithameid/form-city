import { columnRole, detectKind } from './detect';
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

/** Turn a RawTable into typed questions and sections. Re-run it after a user override; no re-parse needed. */
export function buildDataset(table: RawTable, opts: BuildOptions): Dataset {
  const questions: Question[] = [];
  let timestampColumn: number | undefined;

  table.header.forEach((title, i) => {
    const role = columnRole(title);
    if (role === 'timestamp') {
      timestampColumn ??= i;
      return;
    }
    const cells = columnCells(table, i);
    if (role === 'skip' || cells.length === 0) return;
    const override = opts.overrides?.[i];
    questions.push({
      id: hash(`${title}#${i}`),
      title,
      kind: override ?? detectKind(cells),
      kindSource: override ? 'user' : 'detected',
      columnIndex: i
    });
  });

  const size = Math.max(1, opts.sectionSize ?? 4);
  const sections: Section[] = [];
  for (let s = 0; s * size < questions.length; s++) {
    sections.push({
      id: `s${s + 1}`,
      title: `Section ${s + 1}`,
      questionIds: questions.slice(s * size, (s + 1) * size).map((q) => q.id)
    });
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
