import type { RawTable } from '@form-city/core';
import type { Request, Response } from './pipeline.worker';
import type { AnalyzeOptions, LoadResult, Project, XlsxResult } from './wizard';

/** Parse and analyze in a Web Worker, so a 10,000-row file never blocks the page. */
type Call = Request extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never; // Omit on the union would drop its variants

/** The slowest real file, 10,000 rows on a weak computer, needs some seconds. */
const LONGEST_MS = 60_000;

export function createPipeline() {
  const pending = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();
  let nextId = 0;
  const failAll = (why: string) => {
    for (const p of pending.values()) p.reject(new Error(why));
    pending.clear();
  };

  const start = () => {
    const w = new Worker(new URL('./pipeline.worker.ts', import.meta.url), { type: 'module' });
    w.addEventListener('message', (e: MessageEvent<Response>) => {
      const p = pending.get(e.data.id);
      pending.delete(e.data.id);
      if (e.data.ok) p?.resolve(e.data.result as never);
      else p?.reject(new Error(e.data.error));
    });
    w.addEventListener('error', () => failAll('The import worker stopped.'));
    return w;
  };
  let worker = start();

  const call = <T>(msg: Call, transfer: Transferable[] = []) =>
    new Promise<T>((resolve, reject) => {
      const id = nextId++;
      // A file can be made to take hours. Then the work stops, and the page goes on with a new worker.
      const late = setTimeout(() => {
        worker.terminate();
        failAll('The file took too long.');
        worker = start();
      }, LONGEST_MS);
      const end = <V>(done: (v: V) => void) => (v: V) => {
        clearTimeout(late);
        done(v);
      };
      pending.set(id, { resolve: end(resolve), reject: end(reject) });
      worker.postMessage({ ...msg, id }, transfer);
    });

  return {
    load: (text: string) => call<LoadResult>({ type: 'load', text }),
    /** The buffer moves to the worker. Pass a copy (`buffer.slice(0)`) to read the same file again. */
    loadXlsx: (buffer: ArrayBuffer, sheet?: string) => call<XlsxResult>({ type: 'loadXlsx', buffer, sheet }, [buffer]),
    analyze: (table: RawTable, opts: AnalyzeOptions) => call<Project>({ type: 'analyze', table, opts }),
    terminate: () => {
      worker.terminate();
      failAll('The page closed the import.');
    }
  };
}
