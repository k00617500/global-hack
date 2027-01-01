/**
 * Kaplan–Meier estimate of how long an accepted order waits for the press. Cancelled orders count as
 * "had not started by then" instead of being thrown away, which would make the press look faster.
 * This only informs people. The safety rules never act on a probability.
 */
export interface Wait { readonly wait: number; readonly started: boolean }
export interface Curve { readonly points: readonly { readonly at: number; readonly waiting: number }[]; readonly median: number | null; readonly n: number }

export function survival(rows: readonly Wait[]): Curve {
  const sorted = [...rows].sort((a, b) => a.wait - b.wait);
  const points = [{ at: 0, waiting: 1 }];
  let s = 1;
  for (let i = 0; i < sorted.length;) {
    const at = sorted[i]!.wait;
    const risk = sorted.length - i;
    let starts = 0;
    while (i < sorted.length && sorted[i]!.wait === at) {
      if (sorted[i]!.started) starts++;
      i++;
    }
    if (starts) {
      s *= 1 - starts / risk;
      points.push({ at, waiting: s });
    }
  }
  return { points, n: rows.length, median: points.find((p) => p.waiting <= 0.5)?.at ?? null };
}
export const chanceStarted = (curve: Curve, seconds: number) =>
  1 - (curve.points.findLast((p) => p.at <= seconds)?.waiting ?? 1);
