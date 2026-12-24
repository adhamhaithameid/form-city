/** Labels that the data core makes in English: section titles, "Other", and periods of time. Labels of the survey itself never change. */
import { HIDDEN_LABEL, type Aggregates, type Dataset, type OptionAggregate } from '@form-city/core';
import type { CitySpec, LegendSpec } from '@form-city/city';
import { shortDate, t, tn } from './i18n.svelte';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YEAR = 2024; // a leap year, so 29 Feb is a day in it

const sectionTitle = (title: string): string => {
  const n = /^Section (\d+)$/.exec(title)?.[1];
  return n ? t('Section {n}', { n: Number(n) }) : title;
};

function period(label: string): string {
  if (label === 'All dates') return t('All dates');
  const day = /^(Week of )?(\d{1,2}) (\w{3})$/.exec(label);
  if (day) {
    const text = shortDate(Date.UTC(YEAR, MONTHS.indexOf(day[3]), Number(day[2])), { day: 'numeric', month: 'short' });
    return day[1] ? t('Week of {date}', { date: text }) : text;
  }
  const month = /^(\w{3}) (\d{4})$/.exec(label);
  return month ? shortDate(Date.UTC(Number(month[2]), MONTHS.indexOf(month[1])), { month: 'short', year: 'numeric' }) : label;
}

/** The same results with the labels of the app in the language of the reader. */
export function localAggregates(aggregates: Aggregates, dataset: Dataset): Aggregates {
  const dates = new Set(dataset.questions.filter((q) => q.kind === 'date').map((q) => q.id));
  const label = (o: OptionAggregate, date: boolean) => (o.isOther && o.label === 'Other' ? t('Other|answers') : o.hidden && o.label === HIDDEN_LABEL ? t('Hidden for privacy') : date ? period(o.label) : o.label);
  return { ...aggregates, questions: aggregates.questions.map((q) => ({ ...q, options: q.options.map((o) => ({ ...o, label: label(o, dates.has(q.questionId)) })) })) };
}
export const localCity = (city: CitySpec): CitySpec => ({ ...city, districts: city.districts.map((d) => ({ ...d, title: sectionTitle(d.title) })) });

/** What the height of a building means, in two sentences. */
export function legendLines(legend: LegendSpec): [string, string] {
  return [legend.mode === 'count' ? tn('1 floor = {n} answer', '1 floor = {n} answers', legend.perFloor) : t('1 floor = {n}% of answers', { n: legend.perFloor }), t('Any answer shows at least 1 floor.')];
}
