/** Agreement of two groupings, 0 to 1. For each pair of answers: do both say "together"? This is the F1 score of the pairs, so names do not matter. */
export function agreement(mine: string[][], truth: string[][]): number {
  const together = (g: string[][], a: number, b: number) => g[a]!.some((x) => g[b]!.includes(x));
  let both = 0;
  let one = 0;
  for (let a = 0; a < truth.length; a++)
    for (let b = a + 1; b < truth.length; b++) {
      const [m, t] = [together(mine, a, b), together(truth, a, b)];
      if (m && t) both++;
      else if (m || t) one++;
    }
  return both === 0 ? 0 : (2 * both) / (2 * both + one);
}
