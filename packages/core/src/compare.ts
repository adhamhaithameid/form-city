import { aggregate } from './aggregate';
import { answerKey } from './text';
import type { Aggregates, Dataset, OptionAggregate, Question, QuestionAggregate, RawTable } from './types';

/** One survey for a comparison. With the table, every answer is counted. Without it, only the answers that were shared are known. */
export interface SurveyResults {
  dataset: Dataset;
  aggregates: Aggregates;
}

export interface AnswerChange {
  /** The answer in the newer survey. An answer that nobody gives now has the id of the older one. */
  id: string;
  label: string;
  now: number;
  before: number;
  /**
   * `higher` and `lower` only when the difference is too big for chance: two shares, tested at 95%, with enough people.
   * Everything else is `same`: about the same, as far as these numbers can tell.
   */
  change: 'higher' | 'lower' | 'same';
  /** Nobody gives this answer now. */
  gone: boolean;
}

export interface QuestionChange {
  questionId: string;
  answers: AnswerChange[];
  /** Numbers and ratings. */
  mean?: { now: number; before: number };
}

export interface SurveyChanges {
  questions: QuestionChange[];
  /** Questions of only one of the two surveys, as their titles. */
  onlyNow: string[];
  onlyBefore: string[];
}

/** Every answer of a survey that still has its table, with no "Other" group. */
export const allAnswers = (dataset: Dataset, table: RawTable): SurveyResults => ({ dataset, aggregates: aggregate(dataset, table, { topN: Infinity }) });

/** A normal curve needs some people on both sides. With fewer, no change is clear. */
const FEW = 5;
const Z95 = 1.96;
function changeOf(now: number, nowOf: number, before: number, beforeOf: number): AnswerChange['change'] {
  const both = (now + before) / (nowOf + beforeOf);
  const smaller = Math.min(nowOf, beforeOf);
  if (smaller * both < FEW || smaller * (1 - both) < FEW) return 'same';
  const z = (now / nowOf - before / beforeOf) / Math.sqrt(both * (1 - both) * (1 / nowOf + 1 / beforeOf));
  return z >= Z95 ? 'higher' : z <= -Z95 ? 'lower' : 'same';
}

/** The section belongs to the key of a grid: "Food" can be a row of two grids. A section with only a number says nothing. */
function keysOf(dataset: Dataset): Map<string, Question> {
  const out = new Map<string, Question>();
  const sections = new Map(dataset.sections.flatMap((s) => s.questionIds.map((id) => [id, s.title] as const)));
  for (const q of dataset.questions) {
    const section = sections.get(q.id) ?? '';
    const key = `${/^Section \d+$/.test(section) ? '' : answerKey(section)}|${answerKey(q.title)}|${q.kind}`;
    if (!out.has(key)) out.set(key, q); // the same title two times: the first ones belong together
  }
  return out;
}

const isKnown = (o: OptionAggregate) => !o.isOther && !o.hidden;
/** Is every answer of this question in the list? Then an answer that is not there has 0. */
const isComplete = (q: QuestionAggregate) => q.options.every(isKnown);

function answersOf(kind: Question['kind'], now: QuestionAggregate, before: QuestionAggregate): AnswerChange[] {
  // The groups of numbers and dates follow the data, so they are not the same in two surveys. Texts have only common words.
  if ((kind !== 'single' && kind !== 'multi' && kind !== 'scale') || now.answered === 0 || before.answered === 0) return [];
  const old = new Map(before.options.filter(isKnown).map((o) => [answerKey(o.label), o]));
  const seen = new Set<string>();
  const out: AnswerChange[] = [];
  const add = (o: OptionAggregate, a: number, b: number, gone: boolean) =>
    out.push({ id: o.id, label: o.label, now: a / now.answered, before: b / before.answered, change: changeOf(a, now.answered, b, before.answered), gone });
  for (const o of now.options.filter(isKnown)) {
    const key = answerKey(o.label);
    seen.add(key);
    const match = old.get(key);
    if (match || isComplete(before)) add(o, o.count, match?.count ?? 0, false);
  }
  if (isComplete(now)) for (const [key, o] of old) if (!seen.has(key) && o.count > 0) add(o, 0, o.count, true);
  return out;
}

/**
 * What changed from an older survey to a newer one. Questions match when the title and the kind are the same, and answers
 * match by their text. Shares are of the people who answered the question, so two surveys of different size can be compared.
 */
export function compareSurveys(now: SurveyResults, before: SurveyResults): SurveyChanges {
  const [a, b] = [keysOf(now.dataset), keysOf(before.dataset)];
  const find = (s: SurveyResults, id: string) => s.aggregates.questions.find((q) => q.questionId === id);
  const questions: QuestionChange[] = [];
  const onlyNow: string[] = [];
  for (const [key, q] of a) {
    const match = b.get(key);
    const [x, y] = [find(now, q.id), match && find(before, match.id)];
    if (!x || !y) {
      onlyNow.push(q.title);
      continue;
    }
    questions.push({ questionId: q.id, answers: answersOf(q.kind, x, y), ...(x.stats && y.stats ? { mean: { now: x.stats.mean, before: y.stats.mean } } : {}) });
  }
  return { questions, onlyNow, onlyBefore: [...b].filter(([key]) => !a.has(key)).map(([, q]) => q.title) };
}

/** The clear changes of all questions, the biggest first. */
export const clearChanges = (c: SurveyChanges) =>
  c.questions
    .flatMap((q) => q.answers.filter((x) => x.change !== 'same').map((x) => ({ questionId: q.questionId, ...x })))
    .sort((x, y) => Math.abs(y.now - y.before) - Math.abs(x.now - x.before) || (x.label < y.label ? -1 : 1));
