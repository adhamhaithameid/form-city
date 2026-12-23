import { read, utils } from 'xlsx';
import { MAX_BYTES, MAX_COLUMNS, MAX_ROWS, TOO_LARGE, gridToTable, type XlsxResult } from './wizard';

const SHEET_TOO_LARGE = 'This sheet is too large. Export fewer columns or rows.';

/** Read one sheet of an XLSX workbook. Defaults to the first sheet. Never throws: the wizard shows the error. */
export function loadXlsx(buffer: ArrayBuffer, sheet?: string): XlsxResult {
  if (buffer.byteLength > MAX_BYTES) return { ok: false, error: TOO_LARGE };
  try {
    // sheetRows stops the parser one row past the limit, so a zip that inflates to gigabytes of rows is never read whole.
    const book = read(buffer, { type: 'array', sheetRows: MAX_ROWS + 1 });
    const sheets = book.SheetNames;
    const chosen = sheet && sheets.includes(sheet) ? sheet : sheets[0];
    const ws = chosen ? book.Sheets[chosen] : undefined;
    if (!chosen || !ws) return { ok: false, error: 'This workbook has no sheets.' };
    // A sheet can claim a huge range and sheet_to_json would fill every cell of it. Bound the range first.
    // With sheetRows set, !ref is already cut to MAX_ROWS + 1 rows, so a longer sheet shows up as one row too many.
    if (ws['!ref']) {
      const range = utils.decode_range(ws['!ref']);
      if (range.e.r - range.s.r + 1 > MAX_ROWS || range.e.c - range.s.c + 1 > MAX_COLUMNS) return { ok: false, error: SHEET_TOO_LARGE };
    }
    // raw: false keeps dates and numbers as the text the sheet shows.
    const grid = utils.sheet_to_json<(string | number | boolean | null)[]>(ws, { header: 1, raw: false, defval: '' }).map((r) => r.map((c) => String(c ?? '')));
    const result = gridToTable(grid);
    return result.ok ? { ...result, sheets, sheet: chosen } : result;
  } catch {
    return { ok: false, error: 'Could not read this Excel file. Save it again as .xlsx or export a CSV.' };
  }
}
