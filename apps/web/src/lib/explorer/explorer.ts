import { msg, t } from '../i18n/i18n.svelte';
import { isByHand, type Aggregates, type Dataset, type QuestionKind, type SavedThemes } from '@form-city/core';
import type { CitySpec } from '@form-city/city';

/** Where the viewer is. Empty = the whole city. City > District > Building (a question). */
export interface Selection {
  districtId?: string;
  questionId?: string;
}

export const parentOf = (sel: Selection): Selection => (sel.questionId ? { districtId: sel.districtId } : {});

/** URL fragment for a level, for example #district-2/question-5. Numbers are 1-based positions in form order. */
export function toHash(sel: Selection, city: CitySpec): string {
  if (!sel.districtId) return '';
  const d = city.districts.findIndex((x) => x.id === sel.districtId) + 1;
  if (!sel.questionId) return `#district-${d}`;
  return `#district-${d}/question-${city.buildings.findIndex((b) => b.questionId === sel.questionId) + 1}`;
}

/** Inverse of toHash. A bad or stale fragment gives the whole city. */
export function fromHash(hash: string, city: CitySpec): Selection {
  const m = /^#district-(\d+)(?:\/question-(\d+))?$/.exec(hash);
  const district = m && city.districts[Number(m[1]) - 1];
  if (!m || !district) return {};
  const building = m[2] ? city.buildings[Number(m[2]) - 1] : undefined;
  return building && building.districtId === district.id
    ? { districtId: district.id, questionId: building.questionId }
    : { districtId: district.id };
}

/** Selection for a building, with its district. */
export function selectBuilding(questionId: string, city: CitySpec): Selection {
  const b = city.buildings.find((x) => x.questionId === questionId);
  return b ? { districtId: b.districtId, questionId } : {};
}

/**
 * The next or previous building in form order, or the same selection at the ends.
 * With no building selected, it enters the first (or last) building of the district or the city.
 */
export function step(sel: Selection, city: CitySpec, delta: 1 | -1): Selection {
  if (!sel.questionId) {
    const level = city.buildings.filter((b) => !sel.districtId || b.districtId === sel.districtId);
    const entry = delta === 1 ? level[0] : level.at(-1);
    return entry ? selectBuilding(entry.questionId, city) : sel;
  }
  const i = city.buildings.findIndex((b) => b.questionId === sel.questionId);
  const next = city.buildings[i + delta];
  return next ? { districtId: next.districtId, questionId: next.questionId } : sel;
}

const titleOf = (dataset: Dataset, questionId: string) => dataset.questions.find((q) => q.id === questionId)?.title ?? questionId;

export interface Crumb {
  label: string;
  sel: Selection;
}

export function crumbs(sel: Selection, city: CitySpec, dataset: Dataset): Crumb[] {
  const out: Crumb[] = [{ label: dataset.title, sel: {} }];
  const district = city.districts.find((d) => d.id === sel.districtId);
  if (district) out.push({ label: district.title, sel: { districtId: district.id } });
  if (district && sel.questionId) out.push({ label: titleOf(dataset, sel.questionId), sel });
  return out;
}

/** Shown in place of top words. The owner sees the first; a shared city has no themes and shows the second. */
export const NO_THEMES = msg('No word repeats in at least 2 answers.');
export const THEMES_NOT_SHARED = msg('Top words stay on the owner’s device and are not shared.');

export type Detail =
  | { level: 'city'; title: string; districts: number; questions: number; responses: number; legend: string }
  | { level: 'district'; title: string; questions: { id: string; title: string }[] }
  | {
      level: 'question';
      title: string;
      kind: QuestionKind;
      answered: number;
      responses: number;
      options: { id: string; label: string; count: number; share: number }[];
      stats?: { mean: number; median?: number; min?: number; max?: number };
      /** Text questions only. `undefined` = not available (a published city never has themes); `[]` = none repeat. */
      themes?: { id: string; label: string; count: number; share: number }[];
      /** The themes come from an AI or from the owner, and are not common words. */
      grouped?: 'ai' | 'hand';
    };

/** Everything the detail sheet shows. Labels come from Aggregates, floors from the city; counts are exact. */
export function detailOf(sel: Selection, city: CitySpec, dataset: Dataset, aggregates: Aggregates, themes: Record<number, SavedThemes> = {}): Detail {
  const district = city.districts.find((d) => d.id === sel.districtId);
  const question = sel.questionId ? dataset.questions.find((q) => q.id === sel.questionId) : undefined;
  if (district && question) {
    const agg = aggregates.questions.find((a) => a.questionId === question.id);
    const set = themes[question.columnIndex];
    const grouped = set && (isByHand(set) ? 'hand' : 'ai');
    return {
      level: 'question',
      title: question.title,
      kind: question.kind,
      answered: agg?.answered ?? 0,
      responses: aggregates.responseCount,
      options: (agg?.options ?? []).map(({ id, label, count, share }) => ({ id, label, count, share })),
      ...(agg?.stats ? { stats: agg.stats } : {}),
      ...(question.kind === 'text' && agg?.themes ? { themes: agg.themes, ...(grouped ? { grouped } : {}) } : {})
    };
  }
  if (district) {
    const ids = city.buildings.filter((b) => b.districtId === district.id).map((b) => b.questionId);
    return { level: 'district', title: district.title, questions: ids.map((id) => ({ id, title: titleOf(dataset, id) })) };
  }
  return {
    level: 'city',
    title: dataset.title,
    districts: city.districts.length,
    questions: city.buildings.length,
    responses: aggregates.responseCount,
    legend: city.legend.text
  };
}

/** What the hover tooltip shows for one answer option. Counts are exact. */
export function optionInfo(questionId: string, optionId: string, dataset: Dataset, aggregates: Aggregates) {
  const agg = aggregates.questions.find((a) => a.questionId === questionId);
  const option = agg?.options.find((o) => o.id === optionId) ?? agg?.themes?.find((t) => t.id === optionId);
  return option ? { question: titleOf(dataset, questionId), label: option.label, count: option.count, share: option.share } : undefined;
}

/** The rows of a question: its answers, or the common words of a text question. */
export const rowsOf = (d: Extract<Detail, { level: 'question' }>) => (d.kind === 'text' ? (d.themes ?? []) : d.options);

/** One sentence with the top answer. A tie names the first two. Nothing when nobody answered. */
export function leadOf(d: Extract<Detail, { level: 'question' }>): string | null {
  const rows = [...rowsOf(d)].sort((a, b) => b.count - a.count);
  const [first, second] = rows;
  if (!first || first.count === 0) return null;
  const facts = { a: first.label, b: second?.label ?? '', n: first.count, all: d.answered };
  if (second && second.count === first.count && d.kind === 'text') return t('“{a}” and “{b}” come up most, in {n} of {all} answers each.', facts);
  if (second && second.count === first.count) return t('{a} and {b} lead, with {n} of {all} each.', facts);
  return d.kind === 'text' ? t('“{a}” comes up most, in {n} of {all} answers.', facts) : t('{a} leads, with {n} of {all}.', facts);
}
