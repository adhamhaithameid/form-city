import { parseTable } from '@form-city/core';
import csv from '../../../../fixtures/cafe-survey.csv?raw';
import { analyze } from './wizard/wizard';

/** The demo project on the landing page: the synthetic cafe survey from fixtures/. */
export const sampleProject = () => analyze(parseTable(csv), { name: 'Cafe survey', source: 'csv' });
