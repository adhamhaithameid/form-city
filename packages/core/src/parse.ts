import type { RawTable } from './types';

const DELIMITERS = ['\t', ',', ';'] as const;

/** A cell longer than this is not survey data: it breaks tooltips, tables, and the detail sheet. */
export const MAX_CELL_CHARS = 10_000;

/** A parse failure whose message is written for people: show it as it is. */
export class ParseError extends Error {}

/** Count each delimiter in the first record, outside quotes. The most frequent wins; a tie goes to tab, comma, semicolon. */
function sniffDelimiter(text: string): string {
  const counts = new Map<string, number>(DELIMITERS.map((d) => [d, 0]));
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === '\n') break;
    else if (!quoted && counts.has(ch)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  return DELIMITERS.reduce((best, d) => ((counts.get(d) ?? 0) > (counts.get(best) ?? 0) ? d : best), ',');
}

/**
 * Parse CSV, TSV, or pasted spreadsheet text (RFC 4180 quotes, BOM, CRLF).
 * The delimiter is detected unless given. Blank rows are dropped. Short rows are padded.
 * Throws when there is no header, or when a quote is still open at the end of the input.
 */
export function parseTable(input: string, opts: { delimiter?: string } = {}): RawTable {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const delimiter = opts.delimiter ?? sniffDelimiter(text);
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  const endCell = () => {
    if (cell.length > MAX_CELL_CHARS) throw new ParseError('A cell is too long (over 10000 characters). Shorten it or split the file.');
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c.trim() !== '')) records.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delimiter) endCell();
    else if (ch === '\n') endRow();
    else cell += ch;
  }
  if (quoted) throw new ParseError('A quote (") is not closed. Check the end of the file for a missing closing quote.');
  if (cell !== '' || row.length > 0) endRow();

  const [header, ...rows] = records;
  if (!header) throw new Error('No header row found.');
  const width = header.length;
  return {
    header: header.map((h) => h.trim()),
    rows: rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ''))
  };
}
