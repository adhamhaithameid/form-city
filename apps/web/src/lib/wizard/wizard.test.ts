import { parseTable } from '@form-city/core';
import { describe, expect, test } from 'vitest';
import { utils, write } from 'xlsx';
import { MAX_BYTES, analyze, gridToTable, importReason, loadText } from './wizard';
import { loadXlsx } from './xlsx';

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
  test('a workbook claiming an oversized range is refused before the sheet is read', () => {
    const book = utils.book_new();
    const ws = utils.aoa_to_sheet([['a', 'b'], ['1', '2']]);
    ws['!ref'] = 'A1:A500001';
    utils.book_append_sheet(book, ws, 'Huge');
    const buffer = write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const r = loadXlsx(buffer);
    expect(!r.ok && r.error).toContain('too large');
  });

  test('a normal workbook still loads', () => {
    const book = utils.book_new();
    utils.book_append_sheet(book, utils.aoa_to_sheet([['Name', 'Rating'], ['Ada', '5']]), 'Data');
    const buffer = write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const r = loadXlsx(buffer);
    expect(r.ok && r.table.rows.length).toBe(1);
  });
});
