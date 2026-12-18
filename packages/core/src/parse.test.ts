import { describe, expect, test } from 'vitest';
import { MAX_CELL_CHARS, parseTable } from './parse';

describe('parseTable', () => {
  test('comma CSV with CRLF', () => {
    expect(parseTable('a,b\r\n1,2\r\n3,4\r\n')).toEqual({ header: ['a', 'b'], rows: [['1', '2'], ['3', '4']] });
  });

  test('semicolon CSV', () => {
    expect(parseTable('a;b;c\n1;2;3').rows).toEqual([['1', '2', '3']]);
  });

  test('tab separated (pasted from a spreadsheet)', () => {
    expect(parseTable('a\tb\n1\t2').rows).toEqual([['1', '2']]);
  });

  test('UTF-8 BOM is removed from the first header', () => {
    expect(parseTable('\uFEFFname,age\nAda,36').header).toEqual(['name', 'age']);
  });

  test('quotes: embedded delimiter, doubled quote, and newline', () => {
    const t = parseTable('q,a\n"x, y","say ""hi"""\n"line1\nline2",z');
    expect(t.rows).toEqual([['x, y', 'say "hi"'], ['line1\nline2', 'z']]);
  });

  test('delimiter in a quoted header does not mislead the sniffer', () => {
    expect(parseTable('"a;b;c;d",e\n1,2').header).toEqual(['a;b;c;d', 'e']);
  });

  test('blank rows are dropped and short rows are padded', () => {
    expect(parseTable('a,b,c\n\n1,2\n ,  ,\n').rows).toEqual([['1', '2', '']]);
  });

  test('explicit delimiter wins', () => {
    expect(parseTable('a|b\n1|2', { delimiter: '|' }).rows).toEqual([['1', '2']]);
  });

  test('last row without a trailing newline keeps its data', () => {
    expect(parseTable('a,b\n1,2').rows).toEqual([['1', '2']]);
  });

  test('a quote left open at the end of the input throws a clear error', () => {
    expect(() => parseTable('a,b\n1,"2')).toThrow(/quote.*not closed/i);
    expect(() => parseTable('a,"b\n1,2')).toThrow(/quote.*not closed/i);
  });

  test('a cell past the length limit throws, and a cell at the limit passes', () => {
    expect(() => parseTable(`a,b\n1,${'x'.repeat(MAX_CELL_CHARS + 1)}`)).toThrow(/too long/i);
    expect(parseTable(`a,b\n1,${'x'.repeat(MAX_CELL_CHARS)}`).rows[0]?.[1]).toBe('x'.repeat(MAX_CELL_CHARS));
  });

  test('empty input throws', () => {
    expect(() => parseTable('  \n ')).toThrow('No header');
  });
});
