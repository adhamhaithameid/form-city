import { expect, test } from 'vitest';
import { LANGUAGES, pickLanguage } from './languages';
import { locales, problems } from '../../../scripts/messages.mjs';

const files = locales();

test('there is one file for each language, and none more', () => {
  expect(files.map((f) => f.id).sort()).toEqual(LANGUAGES.map(([id]) => id).filter((id) => id !== 'en').sort());
});
test.each(files.map((f) => [f.id, f] as const))('%s has every text, with its names and its plural forms', (_, file) => expect(problems(file)).toEqual([]));

test('the first language of the browser that the app has', () => {
  expect(pickLanguage(['xx', 'fr-CA', 'en'])).toBe('fr');
  expect(pickLanguage(['pt-PT'])).toBe('pt-BR');
  expect([pickLanguage(['zh']), pickLanguage(['zh-HK']), pickLanguage(['zh-Hant-TW'])]).toEqual(['zh-CN', 'zh-TW', 'zh-TW']);
  expect([pickLanguage(['no']), pickLanguage(['nn-NO']), pickLanguage(['iw']), pickLanguage(['tl'])]).toEqual(['nb', 'nb', 'he', 'fil']);
  expect(pickLanguage([])).toBe('en');
});
