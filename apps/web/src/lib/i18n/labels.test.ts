import type { Aggregates, Dataset } from '@form-city/core';
import type { CitySpec } from '@form-city/city';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { chooseLanguage, currentLanguage, day, direction, num, pct, readLanguage, setLanguage, t, tn, together } from './i18n.svelte';
import { legendLines, localAggregates, localCity } from './labels';

const FR = { 'Section {n}': 'Partie {n}', 'Other|answers': 'Autre', 'Week of {date}': 'Semaine du {date}', '1 floor = {n} answers': { one: '1 étage = {n} réponse', many: 'x', other: '1 étage = {n} réponses' } };
const reply = (body: unknown, ok = true) => vi.stubGlobal('fetch', () => Promise.resolve({ ok, json: () => Promise.resolve(body) }));
beforeEach(() => reply(FR));
afterEach(async () => { await setLanguage('en'); vi.unstubAllGlobals(); });

test('English needs no file, and a note for the translators never shows', () => {
  expect([t('Clear|weather'), t('Hello {name}', { name: 'Mona' }), t('Keep {this}')]).toEqual(['Clear', 'Hello Mona', 'Keep {this}']);
  expect([tn('{n} answer', '{n} answers', 1), tn('{n} answer', '{n} answers', 1200)]).toEqual(['1 answer', '1,200 answers']);
  expect([num(3.14159), pct(0.4567), pct(0.4567, 0)]).toEqual(['3.14', '45.7%', '46%']);
  expect(together(['a', 'b', 'c'])).toBe('a, b, and c');
});

test('a language gives its words, its plural forms, and its numbers', async () => {
  await setLanguage('fr');
  expect(currentLanguage()).toBe('fr');
  expect(tn('1 floor = {n} answer', '1 floor = {n} answers', 0)).toBe('1 étage = 0 réponse'); // zero is singular in French
  expect(tn('1 floor = {n} answer', '1 floor = {n} answers', 5)).toBe('1 étage = 5 réponses');
  expect(num(1.5)).toBe('1,5');
  expect(t('Not translated yet')).toBe('Not translated yet');
  expect(day(Date.UTC(2026, 2, 5, 12))).toContain('mars');
});

test('Arabic runs from the right, and its numbers are the numbers of the signs in the city', async () => {
  await setLanguage('ar');
  expect([direction(), num(42)]).toEqual(['rtl', '42']);
  // An English name in an Arabic sentence is set apart, so the order of the words stays right.
  expect([t('To {name}', { name: 'Tea' }), t('To {name}', { name: 'شاي' })]).toEqual(['To \u2068Tea\u2069', 'To شاي']);
});

test('when the file of a language cannot be read, the language on the screen stays', async () => {
  reply({}, false);
  await setLanguage('fr');
  expect(currentLanguage()).toBe('en');
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
  await setLanguage('fr');
  expect(currentLanguage()).toBe('en');
});

test('the last choice wins when two languages load at the same time', async () => {
  await Promise.all([setLanguage('fr'), setLanguage('en')]);
  expect(currentLanguage()).toBe('en');
});

test('the choice is kept, and the browser decides before there is one', async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
  vi.stubGlobal('navigator', { languages: ['ar-EG', 'en'] });
  expect(readLanguage()).toBe('ar');
  await chooseLanguage('fr');
  expect(readLanguage()).toBe('fr');
});

test('labels of the app change, and labels of the survey stay', async () => {
  await setLanguage('fr');
  const option = (label: string, isOther = false) => ({ id: label, label, count: 1, share: 1, ...(isOther ? { isOther } : {}) });
  const dataset = { questions: [{ id: 'd', kind: 'date' }, { id: 's', kind: 'single' }] } as unknown as Dataset;
  const aggregates = { questions: [{ questionId: 'd', options: ['3 Mar', 'Week of 2 Mar', 'Mar 2026', '2026', 'All dates'].map((l) => option(l)) }, { questionId: 's', options: [option('3 Mar'), option('Other', true), option('Other')] }] } as unknown as Aggregates;
  const labels = localAggregates(aggregates, dataset).questions.map((q) => q.options.map((o) => o.label));
  expect(labels).toEqual([['3 mars', 'Semaine du 2 mars', 'mars 2026', '2026', 'All dates'], ['3 Mar', 'Autre', 'Other']]);
  expect(localCity({ districts: [{ title: 'Section 2' }, { title: 'Section two' }] } as unknown as CitySpec).districts.map((d) => d.title)).toEqual(['Partie 2', 'Section two']);
  expect(legendLines({ mode: 'count', perFloor: 5, text: '' })[0]).toBe('1 étage = 5 réponses');
  expect(legendLines({ mode: 'share', perFloor: 4, text: '' })[0]).toBe('1 floor = 4% of answers');
});
