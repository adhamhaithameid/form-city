import type { RawTable } from '@form-city/core';
import type { Request, Response } from './pipeline.worker';
import type { AnalyzeOptions, LoadResult, Project, XlsxResult } from './wizard';

/** Parse and analyze in a Web Worker, so a 10,000-row file never blocks the page. */
type Call = Request extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never; // Omit on the union would drop its variants

export function createPipeline() {
  const worker = new Worker(new URL('./pipeline.worker.ts', import.meta.url), { type: 'module' });
  const pending = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();
  let nextId = 0;

  worker.addEventListener('message', (e: MessageEvent<Response>) => {
    const p = pending.get(e.data.id);
    pending.delete(e.data.id);
    if (e.data.ok) p?.resolve(e.data.result as never);
    else p?.reject(new Error(e.data.error));
  });
  worker.addEventListener('error', () => {
    for (const p of pending.values()) p.reject(new Error('The import worker stopped.'));
    pending.clear();
  });

  const call = <T>(msg: Call, transfer: Transferable[] = []) =>
    new Promise<T>((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve: resolve as (v: never) => void, reject });
      worker.postMessage({ ...msg, id }, transfer);
    });

  return {
    load: (text: string) => call<LoadResult>({ type: 'load', text }),
    /** The buffer moves to the worker. Pass a copy (`buffer.slice(0)`) to read the same file again. */
    loadXlsx: (buffer: ArrayBuffer, sheet?: string) => call<XlsxResult>({ type: 'loadXlsx', buffer, sheet }, [buffer]),
    analyze: (table: RawTable, opts: AnalyzeOptions) => call<Project>({ type: 'analyze', table, opts }),
    terminate: () => worker.terminate()
  };
}
