export const SCHEMA_VERSION = 1;

export type QuestionKind = 'single' | 'multi' | 'scale' | 'number' | 'text' | 'date';
export type SourceKind = 'csv' | 'xlsx' | 'paste' | 'sheet';

/** Rows of text exactly as read. Every row has one cell per header. This is the one seam: store it, re-analyze it. */
export interface RawTable {
  header: string[];
  rows: string[][];
}

export interface Question {
  /** Stable: hash of column title + index. */
  id: string;
  title: string;
  kind: QuestionKind;
  /** The user can correct the detection. */
  kindSource: 'detected' | 'user';
  columnIndex: number;
}

export interface Section {
  id: string;
  title: string;
  questionIds: string[];
}

export interface Dataset {
  id: string;
  title: string;
  questions: Question[];
  sections: Section[];
  responseCount: number;
  source: { kind: SourceKind; name: string };
  /** Column of the response time, kept for the timeline feature. It is not a question. */
  timestampColumn?: number;
  schemaVersion: typeof SCHEMA_VERSION;
}

export interface OptionAggregate {
  id: string;
  label: string;
  count: number;
  /** count / answered, rounded to 4 places. Multi-choice shares can sum above 1. */
  share: number;
  isOther?: boolean;
  /** Set by the small-group rule: fewer than k people chose it, so count and share are hidden (0). */
  hidden?: boolean;
  /** Why it is hidden: a small group, or to stop a small group being worked out from the total (complement). */
  hiddenReason?: 'small' | 'complement';
}

/** A group of text answers: a common word, or a theme that an AI or the owner made. Never published (see buildSnapshot). */
export interface ThemeAggregate {
  id: string;
  label: string;
  /** Answers that contain it. */
  count: number;
  /** count / answered, rounded to 4 places. */
  share: number;
  source: 'keywords' | 'ai';
}

export interface QuestionAggregate {
  questionId: string;
  /** Non-empty cells. */
  answered: number;
  /** Empty for text questions, which have themes. Dates have one option for each period, in time order. */
  options: OptionAggregate[];
  /** min and max are exact answers of single people. A published snapshot leaves them out. */
  stats?: { mean: number; median?: number; min?: number; max?: number };
  /** Text questions only. Keyword counts in v1. */
  themes?: ThemeAggregate[];
}

export interface Aggregates {
  schemaVersion: typeof SCHEMA_VERSION;
  datasetId: string;
  responseCount: number;
  questions: QuestionAggregate[];
}
