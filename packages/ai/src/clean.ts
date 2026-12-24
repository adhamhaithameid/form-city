/** Take contact details out of an answer before it leaves the device. Digits of every script count. */
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const HANDLE = /(^|[\s(])@[\p{L}\p{N}_.]{2,}/gu;
const DIGIT = '\\p{Nd}';
// 8 to 15 digits, with the marks that people put between them. A year, a price, or a rating is shorter.
const PHONE = new RegExp(`(?:\\+|\\b|(?<!${DIGIT}))${DIGIT}(?:[\\s().\\-/]{0,3}${DIGIT}){7,14}(?!${DIGIT})`, 'gu');
const MAX = 600;
/** The patterns get slow on a very long text, and only its start is sent. */
const READ = MAX * 4;

export function cleanAnswer(text: string): string {
  // A cut can go through an email address, so the end goes too, as long as an address can be. Chinese has no spaces: the rest stays.
  const start = text.length > READ ? text.slice(0, READ).replace(/\S{1,254}$/, '') : text;
  const plain = start
    .normalize('NFC')
    .replace(EMAIL, '[email]')
    .replace(LINK, '[link]')
    .replace(HANDLE, '$1[name]')
    .replace(PHONE, '[phone]')
    .replace(/[\p{Cc}\u200b\u2060\ufeff]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const letters = Array.from(plain);
  return letters.length > MAX || start !== text ? `${letters.slice(0, MAX).join('')}…` : plain;
}
