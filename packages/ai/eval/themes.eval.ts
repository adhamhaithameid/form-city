/**
 * Prints the agreement score of the prompt on the labelled set: `pnpm --filter @form-city/ai eval`.
 * With ANTHROPIC_API_KEY set it calls Claude and costs a few cents. Without it, it scores the common words, as a base line.
 * Run it before and after each change of a prompt, and write both scores in the pull request.
 */
import { expect, test } from 'vitest';
import { anthropic } from '../src/anthropic';
import { PROMPT_VERSION, themeAnswers } from '../src/themes';
import { agreement } from './score';
import { SET } from './set';

const key = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.ANTHROPIC_API_KEY;

test('agreement', { timeout: 600_000 }, async () => {
  const scores: number[] = [];
  for (const { question, groups } of SET) {
    // One answer of each group in turn, so that the order gives nothing away.
    const lists = Object.entries(groups);
    const rows = Array.from({ length: Math.max(...lists.map(([, l]) => l.length)) }, (_, i) => lists.flatMap(([g, l]) => (l[i] ? [{ g, text: l[i] }] : []))).flat();
    const mine = key ? (await themeAnswers(anthropic(key), question, rows.map((r) => r.text))).rows : rows.map((r) => r.text.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
    scores.push(agreement(mine, rows.map((r) => [r.g])));
    console.log(`${(scores.at(-1)! * 100).toFixed(0)}%  ${question}`);
  }
  console.log(`${((scores.reduce((a, b) => a + b, 0) / scores.length) * 100).toFixed(0)}%  mean, ${key ? `prompt version ${PROMPT_VERSION}` : 'common words (no key)'}`);
  expect(scores).toHaveLength(SET.length);
});
test('the score knows equal, different, and half', () => {
  const g = [['a'], ['a'], ['b'], ['b']];
  expect(agreement(g, g)).toBe(1);
  expect(agreement([['x'], ['x'], ['y'], ['y']], g)).toBe(1); // names do not matter
  expect(agreement([['1'], ['2'], ['3'], ['4']], g)).toBe(0);
  expect(agreement([['a'], ['a'], ['a'], ['a']], g)).toBeCloseTo(0.5);
});
