let row: number[] = [];
let next: number[] = [];

/** The fewest letters (or sounds) to add, drop or swap to turn `a` into `b` */
export function editDistance(a: string | string[], b: string | string[]): number {
  const x = typeof a === 'string' ? [...a] : a;
  const y = typeof b === 'string' ? [...b] : b;
  const n = y.length;
  // The same two rows each time: a quiz compares the answer's sounds with those of every other saved word (LYR-520)
  for (let j = 0; j <= n; j++) row[j] = j;
  for (let i = 1; i <= x.length; i++) {
    next[0] = i;
    for (let j = 1; j <= n; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    [row, next] = [next, row];
  }
  return row[n];
}
