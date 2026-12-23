import { parseTable } from '@form-city/core';
import csv from '../../../../fixtures/cafe-survey.csv?raw';
import { msg } from './i18n/msg';
import { analyze, type Project } from './wizard/wizard';

/** The demo project on the landing page: the synthetic cafe survey from fixtures/. */
export const sampleProject = (): Project => analyze(parseTable(csv), { name: 'Cafe survey', source: 'csv' });

/** Samples to try. All of them are made up (fixtures/generate.py). The first is in the app, and the others come when somebody asks. */
export const SAMPLES: { id: string; name: string; load: () => Promise<Project> }[] = [
  { id: 'cafe', name: msg('Cafe|place for coffee'), load: () => Promise.resolve(sampleProject()) },
  { id: 'course', name: msg('Course|at a school'), load: async () => analyze(parseTable((await import('../../../../fixtures/course-survey.csv?raw')).default), { name: 'Course feedback', source: 'csv' }) },
  { id: 'event', name: msg('Event|with visitors'), load: async () => analyze(parseTable((await import('../../../../fixtures/event-survey.csv?raw')).default), { name: 'Event feedback', source: 'csv' }) }
];
