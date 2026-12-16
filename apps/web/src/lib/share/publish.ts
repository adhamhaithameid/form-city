import { SMALL_GROUP_K, buildSnapshot, detectPersonalColumns, type PersonalColumn, type Snapshot, type SnapshotReport, type SnapshotTheme } from '@form-city/core';
import type { Project } from '../wizard/wizard';
import { SHARE_ID, TOKEN } from './ids';

export interface Prepared {
  /** Columns that look personal. The owner can keep any of them. */
  detected: PersonalColumn[];
  snapshot: Snapshot;
  report: SnapshotReport;
}

/**
 * What the owner may publish. Personal columns are left out unless their index is in `keep`.
 * The city config is the one the owner sees: the seed, and the scale mode and tiers when the project has them.
 */
export function prepare(project: Project, theme: SnapshotTheme, keep: ReadonlySet<number> = new Set()): Prepared {
  const detected = detectPersonalColumns(project.table);
  const { snapshot, report } = buildSnapshot(
    { dataset: project.dataset, aggregates: project.aggregates, city: { seed: project.seed, ...(project.scaleMode && { scaleMode: project.scaleMode }), ...(project.tiers && { tiers: project.tiers }) }, theme },
    { personalColumns: detected.filter((c) => !keep.has(c.index)) }
  );
  return { detected, snapshot, report };
}

export const isShareId = (s: string) => SHARE_ID.test(s);
export const shareLink = (origin: string, shareId: string) => `${origin}/c/${shareId}`;
export const recoveryLink = (origin: string, shareId: string, editToken: string) => `${shareLink(origin, shareId)}#key=${editToken}`;

/** The edit key in a URL fragment such as "#key=abc", or null. */
export function keyFromHash(hash: string): string | null {
  const m = /^#key=([^&]*)$/.exec(hash);
  return m && TOKEN.test(m[1] as string) ? (m[1] as string) : null;
}

export type UpdateCheck = { ok: true } | { ok: false; message: string };

/**
 * TM-003: a viewer who saved two versions can subtract them. If only 1 or 2 responses changed,
 * the difference is the answers of those people. Block that update until enough responses arrive.
 * `published` is null when nothing was published before.
 */
export function updateCheck(published: number | null, next: number, k = SMALL_GROUP_K): UpdateCheck {
  if (published === null) return { ok: true };
  const change = Math.abs(next - published);
  if (change > 0 && change < k) return { ok: false, message: `Only ${change} ${change === 1 ? 'response' : 'responses'} changed since the last update. Anyone who saved the old version could work out those answers. Wait for at least ${k} new responses, then update.` };
  return { ok: true };
}
