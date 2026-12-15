import { columnCells } from './dataset';
import { normalizeDigits } from './text';
import type { RawTable } from './types';

export type PersonalKind = 'email' | 'phone' | 'name';

export interface PersonalColumn {
  index: number;
  header: string;
  kind: PersonalKind;
  /** Plain words for the privacy dialog. */
  reason: string;
}

// Header words, English and Arabic. Whole-phrase matches keep "name of your favourite drink" out.
const HEADERS: Array<[PersonalKind, RegExp]> = [
  ['email', /e-?mail|البريد|ايميل|إيميل/i],
  ['phone', /\b(phone|mobile|cell(phone)?|telephone|tel|whatsapp)\b|هاتف|جوال|موبايل|واتساب|رقم التليفون|تليفون/i],
  ['name', /^\s*(your |full |first |last |family |sur)?name\s*:?\s*$|\b(full|first|last|family) name\b|\bsurname\b|^\s*(الاسم|اسمك|الاسم الكامل|اسم الطالب|اسم المشارك)/i]
];

const EMAIL_CELL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CELL = (c: string) => /^[\d\s()+\-.]+$/.test(c) && /^\d{8,15}$/.test(c.replace(/[\s()+\-.]/g, ''));
const CELLS: Array<[PersonalKind, (c: string) => boolean]> = [
  ['email', (c) => EMAIL_CELL.test(c)],
  ['phone', (c) => PHONE_CELL(normalizeDigits(c))]
];

// A personal name: 2 to 4 words, no digits. Latin names start every word with a capital letter.
const LATIN_NAME = /^\p{Lu}[\p{L}'’.-]*(?: \p{Lu}[\p{L}'’.-]*){1,3}$/u;
const ARABIC_NAME = /^[\p{Script=Arabic}ـ]+(?: [\p{Script=Arabic}ـ]+){1,3}$/u;
const NAME_CELL = (c: string) => c.length <= 40 && (LATIN_NAME.test(c) ? !/[^\p{Script=Latin}\s'’.-]/u.test(c) : ARABIC_NAME.test(c));
// Names are mostly unique. A choice column ("Computer Science") repeats, so it is not a name column.
const MIN_NAME_CELLS = 6;
const looksLikeNames = (cells: string[]): boolean =>
  cells.length >= MIN_NAME_CELLS && new Set(cells).size / cells.length > 0.8 && cells.filter(NAME_CELL).length / cells.length > 0.8;

const WORDS: Record<PersonalKind, string> = { email: 'email addresses', phone: 'phone numbers', name: 'personal names' };

/**
 * Columns that probably hold email, phone, or personal names.
 * A header word is enough. A cell pattern counts when most non-empty cells match.
 * Names have no fixed pattern: a column of mostly unique 2 to 4 word names counts.
 */
export function detectPersonalColumns(table: RawTable): PersonalColumn[] {
  const found: PersonalColumn[] = [];
  table.header.forEach((header, index) => {
    const byHeader = HEADERS.find(([, re]) => re.test(header));
    if (byHeader) {
      found.push({ index, header, kind: byHeader[0], reason: `The title looks like ${WORDS[byHeader[0]]}.` });
      return;
    }
    const cells = columnCells(table, index);
    if (cells.length === 0) return;
    const byCells = CELLS.find(([, test]) => cells.filter(test).length / cells.length > 0.5);
    const kind = byCells?.[0] ?? (looksLikeNames(cells) ? 'name' : undefined);
    if (kind) found.push({ index, header, kind, reason: `Most answers look like ${WORDS[kind]}.` });
  });
  return found;
}
