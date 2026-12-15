import type { RawTable } from '@form-city/core';
import { analyze, loadText, type AnalyzeOptions } from './wizard';
import { loadXlsx } from './xlsx';

export type Request = { id: number } & (
  | { type: 'load'; text: string }
  | { type: 'loadXlsx'; buffer: ArrayBuffer; sheet?: string }
  | { type: 'analyze'; table: RawTable; opts: AnalyzeOptions }
);
export type Response = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };

// The DOM lib types `self` as Window. This is the small part of the worker scope we use.
const scope = self as unknown as { addEventListener(type: 'message', fn: (e: MessageEvent<Request>) => void): void; postMessage(m: Response): void };

function run(m: Request): unknown {
  if (m.type === 'load') return loadText(m.text);
  if (m.type === 'loadXlsx') return loadXlsx(m.buffer, m.sheet);
  return analyze(m.table, m.opts);
}

scope.addEventListener('message', (e) => {
  const m = e.data;
  try {
    scope.postMessage({ id: m.id, ok: true, result: run(m) });
  } catch (err) {
    scope.postMessage({ id: m.id, ok: false, error: err instanceof Error ? err.message : 'Analysis failed.' });
  }
});
