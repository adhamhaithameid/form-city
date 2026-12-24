/** The older survey that the city is compared with. It lives only while the page is open, and nothing is saved. */
import { allAnswers, type SurveyResults } from '@form-city/core';
import type { Project } from '../wizard/wizard';

export interface Older extends SurveyResults {
  name: string;
}

/** With a table, every answer is counted, also the ones that the city puts in "Other". */
export const resultsFor = (p: Project): SurveyResults => (p.results ? { dataset: p.dataset, aggregates: p.aggregates } : allAnswers(p.dataset, p.table));
export const olderOf = (p: Project): Older => ({ name: p.name, ...resultsFor(p) });
