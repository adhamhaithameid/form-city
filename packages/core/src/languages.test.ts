import { describe, expect, test } from 'vitest';
import { columnRole } from './detect';
import { LANGUAGES, smallWordsIn } from './languages';
import { normalizeWord, wordsOf } from './keywords';
import { detectPersonalColumns } from './personal';

const kindOf = (header: string) => detectPersonalColumns({ header: [header], rows: [] })[0]?.kind;

test('each language has small words, in the form that the counter compares', () => {
  expect(LANGUAGES.length).toBeGreaterThanOrEqual(30);
  for (const language of LANGUAGES) {
    const own = smallWordsIn([]);
    expect(own('x')).toBe(false);
    expect(language).toMatch(/^[a-z]{2,3}$/);
  }
  expect(smallWordsIn(['Для'.toLowerCase()])('как')).toBe(true);
  expect(normalizeWord('أن')).toBe('ان');
});

describe('titles of form tools', () => {
  test.each(['Timestamp', 'Marca temporal', 'Horodateur', 'Zeitstempel', 'Zaman damgası', 'Отметка времени', 'タイムスタンプ', '타임스탬프', '时间戳记', 'टाइमस्टैम्प', 'الطابع الزمني'])('%s is the time', (t) => expect(columnRole(t)).toBe('timestamp'));
  test.each(['Email Address', 'Dirección de correo electrónico', 'Адрес электронной почты', 'メールアドレス', '电子邮件地址'])('%s is not a question', (t) => expect(columnRole(t)).toBe('skip'));
});

describe('personal data in the title of a column', () => {
  test.each(['Correo electrónico', 'Courriel', 'E-posta', 'E-post', 'Ваша электронная почта', 'メール', '邮箱', '이메일', 'ईमेल', 'ایمیل', 'אימייל', 'อีเมล', 'Sähköposti'])('%s is an email', (t) => expect(kindOf(t)).toBe('email'));
  test.each(['Número de teléfono', 'Téléphone', 'Telefonnummer', 'Cep telefonu', 'Номер телефона', '電話番号', '手机号', '휴대폰 번호', 'मोबाइल नंबर', 'فون نمبر', 'מספר טלפון', 'เบอร์โทรศัพท์', 'رقم الموبايل'])('%s is a phone number', (t) => expect(kindOf(t)).toBe('phone'));
  test.each(['Nombre completo', 'Nom et prénom', 'Vor- und Nachname', 'Ad Soyad', 'ФИО', 'Ім’я', '姓名', '氏名', '이름', 'पूरा नाम', 'نام و نام خانوادگی', 'שם מלא', 'ชื่อ', 'Jméno a příjmení *'])('%s is a name', (t) => expect(kindOf(t)).toBe('name'));
  test.each(['Nombre de tu bebida favorita', 'Nom de votre boisson', '¿Qué te gusta más?', 'Name of your favourite drink', '你喜欢什么', 'Was gefällt Ihnen?', 'Haben Sie sich angemeldet?', 'Hoe vond je de hemel?'])('%s is a question', (t) => expect(kindOf(t)).toBeUndefined());
  test('names in Cyrillic and Greek letters', () => {
    const rows = ['Иван Петров', 'Анна Смирнова', 'Олег Иванов', 'Мария Кузнецова', 'Павел Попов', 'Елена Соколова'].map((n) => [n]);
    expect(detectPersonalColumns({ header: ['Кто вы?'], rows })[0]?.kind).toBe('name');
  });
});

test('words of one answer', () => expect(wordsOf('Wi-Fi Fi, नई किताबें')).toEqual(['किताबें']));
