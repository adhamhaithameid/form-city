/** Take contact details out of an answer before it leaves the device. English and Arabic digits both count. */
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const HANDLE = /(^|[\s(])@[\p{L}\p{N}_.]{2,}/gu;
const DIGIT = '[0-9\u0660-\u0669\u06f0-\u06f9]';
// 8 to 15 digits, with the marks that people put between them. A year, a price, or a rating is shorter.
const PHONE = new RegExp(`(?:\\+|\\b|(?<!${DIGIT}))${DIGIT}(?:[\\s().\\-/]{0,3}${DIGIT}){7,14}(?!${DIGIT})`, 'gu');
const MAX = 600;

export function cleanAnswer(text: string): string {
  const plain = text
    .normalize('NFC')
    .replace(EMAIL, '[email]')
    .replace(LINK, '[link]')
    .replace(HANDLE, '$1[name]')
    .replace(PHONE, '[phone]')
    .replace(/[\p{Cc}\u200b\u2060\ufeff]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const letters = Array.from(plain);
  return letters.length > MAX ? `${letters.slice(0, MAX).join('')}…` : plain;
}
