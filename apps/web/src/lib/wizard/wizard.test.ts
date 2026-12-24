import { parseTable } from '@form-city/core';
import { describe, expect, test } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { utils, write } from 'xlsx';
import { MAX_BYTES, MAX_COLUMNS, MAX_ROWS, analyze, gridToTable, importReason, loadText } from './wizard';
import { loadXlsx } from './xlsx';
import { unzippedSize } from './zip';

const CSV = 'Name,Drink,Rating\nAda,tea,5\nBo,tea,4\nCy,latte,4\nDi,tea,3';

describe('loadText', () => {
  test('a good file gives a table', () => {
    const r = loadText(CSV);
    expect(r.ok && r.table.rows).toHaveLength(4);
  });

  test('an unclosed quote shows its own message', () => {
    const r = loadText('a,b\n1,"2');
    expect(!r.ok && r.error).toMatch(/quote/i);
  });

  test.each([
    ['empty text', '  \n '],
    ['one column', 'a\n1\n2'],
    ['header only', 'a,b,c'],
    ['too large', 'x,y\n' + 'a'.repeat(MAX_BYTES)]
  ])('%s gives a readable error, not an exception', (_name, text) => {
    const r = loadText(text);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.length).toBeGreaterThan(10);
  });
});

describe('analyze', () => {
  const table = parseTable(CSV);

  test('builds dataset, aggregates, and city together', () => {
    const p = analyze(table, { name: 'Test', source: 'paste' });
    expect(p.dataset.questions.map((q) => q.title)).toEqual(['Name', 'Drink', 'Rating']);
    expect(p.dataset.source).toEqual({ kind: 'paste', name: 'Test' });
    expect(p.city.buildings).toHaveLength(3);
    expect(p.aggregates.questions[2]!.stats?.mean).toBe(4);
  });

  test('an override changes the kind and the city; the table is not touched', () => {
    const base = analyze(table, { name: 'T', source: 'csv' });
    const fixed = analyze(table, { name: 'T', source: 'csv', overrides: { 2: 'single' } });
    expect(fixed.dataset.questions[2]).toMatchObject({ kind: 'single', kindSource: 'user' });
    expect(fixed.table).toBe(base.table);
    expect(fixed.aggregates.questions[2]!.stats).toBeUndefined();
  });

  test('section size groups questions into districts', () => {
    expect(analyze(table, { name: 'T', source: 'csv', sectionSize: 2 }).city.districts).toHaveLength(2);
    expect(analyze(table, { name: 'T', source: 'csv', sectionSize: 3 }).city.districts).toHaveLength(1);
  });

  test('same input gives the same city', () => {
    expect(JSON.stringify(analyze(table, { name: 'T', source: 'csv' }).city)).toBe(JSON.stringify(analyze(table, { name: 'T', source: 'csv' }).city));
  });
});

describe('gridToTable', () => {
  test('trims the header, pads short rows, and drops blank rows', () => {
    const r = gridToTable([[' Name ', 'Drink', 'Rating'], ['Ada', 'tea'], ['', ' ', ''], ['Bo', 'latte', '4']]);
    expect(r.ok && r.table).toEqual({ header: ['Name', 'Drink', 'Rating'], rows: [['Ada', 'tea', ''], ['Bo', 'latte', '4']] });
  });

  test.each([
    ['an empty sheet', [[], ['', '']]],
    ['one column', [['a'], ['1']]],
    ['a header only', [['a', 'b']]]
  ])('%s gives a readable error', (_n, grid) => {
    const r = gridToTable(grid);
    expect(!r.ok && r.error.length).toBeGreaterThan(10);
  });
});

describe('table limits (one set for every source, and the same set a saved project is held to)', () => {
  test('a table over the row limit is refused, one at the limit loads', () => {
    const rows = (n: number) => 'a,b\n' + Array.from({ length: n }, () => '1,2').join('\n');
    const over = loadText(rows(MAX_ROWS + 1));
    expect(!over.ok && over.error).toMatch(/too many rows/);
    expect(!over.ok && importReason(over.error)).toBe('too_large');
    expect(loadText(rows(MAX_ROWS)).ok).toBe(true);
  });

  test('a table over the column limit is refused', () => {
    const r = loadText(Array.from({ length: MAX_COLUMNS + 1 }, (_, i) => `c${i}`).join(',') + '\n' + Array.from({ length: MAX_COLUMNS + 1 }, () => '1').join(','));
    expect(!r.ok && r.error).toMatch(/too many rows or columns/);
  });
});

describe('importReason', () => {
  test('maps each fixed message to a code and anything else to other', () => {
    expect(importReason('This file is larger than 10 MB. Export fewer columns or rows.')).toBe('too_large');
    expect(importReason('Found only one column. Check that the first row holds the question titles.')).toBe('one_column');
    expect(importReason('Found a header row but no responses.')).toBe('no_rows');
    expect(importReason('No header row found. The first row must hold the question titles.')).toBe('no_header');
    expect(importReason('Could not read this Excel file. Save it again as .xlsx or export a CSV.')).toBe('unreadable');
    expect(importReason('Paste your cells first.')).toBe('empty_input');
    expect(importReason('Choose a CSV or Excel file first.')).toBe('empty_input');
    expect(importReason('Something with أحمد in it')).toBe('other');
  });
});

describe('loadXlsx range guard', () => {
  test('a workbook that only claims a huge range reads just its real cells', () => {
    const book = utils.book_new();
    const ws = utils.aoa_to_sheet([['a', 'b'], ['1', '2']]);
    ws['!ref'] = 'A1:B500001';
    utils.book_append_sheet(book, ws, 'Lie');
    const r = loadXlsx(write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
    expect(r.ok && r.table.rows).toEqual([['1', '2']]);
  });

  test('a workbook that really holds too many rows is refused, one at the limit loads', () => {
    const sheet = (n: number) => {
      const book = utils.book_new();
      utils.book_append_sheet(book, utils.aoa_to_sheet(Array.from({ length: n }, (_, i) => [`r${i}`, 'x'])), 'Data');
      return write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    };
    const over = loadXlsx(sheet(MAX_ROWS + 2));
    expect(!over.ok && over.error).toContain('too large');
    expect(loadXlsx(sheet(MAX_ROWS)).ok).toBe(true);
  });

  test('a normal workbook still loads', () => {
    const book = utils.book_new();
    utils.book_append_sheet(book, utils.aoa_to_sheet([['Name', 'Rating'], ['Ada', '5']]), 'Data');
    const buffer = write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const r = loadXlsx(buffer);
    expect(r.ok && r.table.rows.length).toBe(1);
  });
});

/** A zip with one file. `claims` is the size that its list tells. */
function zip(name: string, data: Buffer, claims = data.length, comment = 0): ArrayBuffer {
  const packed = deflateRawSync(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(claims, 22); local.writeUInt16LE(name.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(claims, 24); entry.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(30 + name.length + packed.length, 16); end.writeUInt16LE(comment, 20);
  return new Uint8Array(Buffer.concat([local, Buffer.from(name), packed, entry, Buffer.from(name), end, Buffer.alloc(comment)])).buffer;
}

test('the size of a zip comes from its list, also with a comment behind it', () => {
  expect(unzippedSize(zip('a.xml', Buffer.alloc(5000)))).toBe(5000);
  expect(unzippedSize(zip('a.xml', Buffer.alloc(5000), 5000, 300))).toBe(5000);
});

test('a small file that grows to 400 MB is refused before it is unpacked', () => {
  const bomb = zip('xl/worksheets/sheet1.xml', Buffer.alloc(1000), 400 * 1024 * 1024);
  expect(bomb.byteLength).toBeLessThan(1000);
  expect(loadXlsx(bomb)).toMatchObject({ ok: false, error: expect.stringContaining('too large') });
});

test('a zip with a broken list is refused, and a real workbook opens', () => {
  expect(unzippedSize(new ArrayBuffer(100))).toBe(Infinity);
  expect(unzippedSize(new ArrayBuffer(3))).toBe(Infinity);
  const broken = zip('a.xml', Buffer.alloc(100));
  new DataView(broken).setUint32(broken.byteLength - 6, 0xffffff, true); // the list starts behind the end of the file
  expect(unzippedSize(broken)).toBe(Infinity);
  const book = utils.book_new();
  utils.book_append_sheet(book, utils.aoa_to_sheet([['Name', 'Drink'], ['Ada', 'tea']]), 'One');
  expect(loadXlsx(write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)).toMatchObject({ ok: true });
});
