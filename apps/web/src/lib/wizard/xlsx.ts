import { read, utils } from 'xlsx';
import { MAX_BYTES, gridToTable, type XlsxResult } from './wizard';

/** Read one sheet of an XLSX workbook. Defaults to the first sheet. Never throws: the wizard shows the error. */
export function loadXlsx(buffer: ArrayBuffer, sheet?: string): XlsxResult {
  if (buffer.byteLength > MAX_BYTES) return { ok: false, error: 'This file is larger than 10 MB. Export fewer columns or rows.' };
  try {
    const book = read(buffer, { type: 'array' });
    const sheets = book.SheetNames;
    const chosen = sheet && sheets.includes(sheet) ? sheet : sheets[0];
    const ws = chosen ? book.Sheets[chosen] : undefined;
    if (!chosen || !ws) return { ok: false, error: 'This workbook has no sheets.' };
    // raw: false keeps dates and numbers as the text the sheet shows.
    const grid = utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '' }).map((r) => r.map((c) => String(c ?? '')));
    const result = gridToTable(grid);
    return result.ok ? { ...result, sheets, sheet: chosen } : result;
  } catch {
    return { ok: false, error: 'Could not read this Excel file. Save it again as .xlsx or export a CSV.' };
  }
}
