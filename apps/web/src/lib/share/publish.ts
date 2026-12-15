import { buildSnapshot, detectPersonalColumns, type PersonalColumn, type Snapshot, type SnapshotReport, type SnapshotTheme } from '@form-city/core';
import type { Project } from '../wizard/wizard';

export interface Prepared {
  /** Columns that look personal. The owner can keep any of them. */
  detected: PersonalColumn[];
  snapshot: Snapshot;
  report: SnapshotReport;
}

/**
 * What the owner may publish. Personal columns are left out unless their index is in `keep`.
 * The city config holds only the seed, like the city the owner sees.
 */
export function prepare(project: Project, theme: SnapshotTheme, keep: ReadonlySet<number> = new Set()): Prepared {
  const detected = detectPersonalColumns(project.table);
  const { snapshot, report } = buildSnapshot(
    { dataset: project.dataset, aggregates: project.aggregates, city: { seed: project.seed }, theme },
    { personalColumns: detected.filter((c) => !keep.has(c.index)) }
  );
  return { detected, snapshot, report };
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const TOKEN = /^[A-Za-z0-9_-]{16,200}$/;

export const isShareId = (s: string) => ID.test(s);
export const shareLink = (origin: string, shareId: string) => `${origin}/c/${shareId}`;
export const recoveryLink = (origin: string, shareId: string, editToken: string) => `${shareLink(origin, shareId)}#key=${editToken}`;

/** The edit key in a URL fragment such as "#key=abc", or null. */
export function keyFromHash(hash: string): string | null {
  const m = /^#key=([^&]*)$/.exec(hash);
  return m && TOKEN.test(m[1] as string) ? (m[1] as string) : null;
}
