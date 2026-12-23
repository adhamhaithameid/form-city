/** The languages of the app, with the name that its own speakers use. Each one, but English, has a file in locales/. */
export const LANGUAGES = [
  ['en', 'English'], ['ar', 'العربية'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt-BR', 'Português (Brasil)'], ['it', 'Italiano'],
  ['nl', 'Nederlands'], ['pl', 'Polski'], ['tr', 'Türkçe'], ['ru', 'Русский'], ['uk', 'Українська'], ['id', 'Bahasa Indonesia'], ['ms', 'Bahasa Melayu'],
  ['vi', 'Tiếng Việt'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['ur', 'اردو'], ['fa', 'فارسی'], ['he', 'עברית'], ['zh-CN', '简体中文'], ['zh-TW', '繁體中文'],
  ['ja', '日本語'], ['ko', '한국어'], ['sv', 'Svenska'], ['da', 'Dansk'], ['nb', 'Norsk'], ['fi', 'Suomi'], ['cs', 'Čeština'], ['ro', 'Română'],
  ['hu', 'Magyar'], ['el', 'Ελληνικά'], ['th', 'ไทย'], ['sw', 'Kiswahili'], ['fil', 'Filipino']
] as const;
export type Language = (typeof LANGUAGES)[number][0];

const RTL: ReadonlySet<string> = new Set(['ar', 'ur', 'fa', 'he']);
export const directionOf = (language: Language): 'rtl' | 'ltr' => (RTL.has(language) ? 'rtl' : 'ltr');

/** The first language of the list that the app has. "pt" gets Portuguese of Brazil, and "zh-HK" gets traditional Chinese. */
export function pickLanguage(wanted: readonly string[]): Language {
  for (const w of wanted) {
    const tag = w.toLowerCase();
    if (/^zh\b/.test(tag)) return /hant|tw|hk|mo/.test(tag) ? 'zh-TW' : 'zh-CN';
    const base = tag.split('-')[0];
    const same = { no: 'nb', nn: 'nb', iw: 'he', in: 'id', tl: 'fil' }[base] ?? base;
    const found = LANGUAGES.find(([id]) => id.toLowerCase() === tag) ?? LANGUAGES.find(([id]) => id.split('-')[0] === same);
    if (found) return found[0];
  }
  return 'en';
}
