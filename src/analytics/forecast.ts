/** Holt–Winters with an additive weekly season, trained by grid search and judged on days it never saw. */
export interface Forecast {
  readonly next: readonly { readonly mean: number; readonly low: number; readonly high: number }[];
  readonly error: number;
  readonly naiveError: number;
  readonly model: 'Holt–Winters' | 'Same day last week';
  readonly params: { readonly level: number; readonly trend: number; readonly season: number };
  readonly tested: number;
}
type Params = Forecast['params'];
const mean = (a: readonly number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);

function smooth(series: readonly number[], m: number, p: Params) {
  const first = mean(series.slice(0, m));
  let level = first;
  let trend = (mean(series.slice(m, 2 * m)) - first) / m;
  const season = series.slice(0, m).map((v) => v - first);
  let squares = 0;
  for (let t = m; t < series.length; t++) {
    const s = season[t % m]!;
    const y = series[t]!;
    squares += (y - (level + trend + s)) ** 2;
    const before = level;
    level = p.level * (y - s) + (1 - p.level) * (level + trend);
    trend = p.trend * (level - before) + (1 - p.trend) * trend;
    season[t % m] = p.season * (y - level) + (1 - p.season) * s;
  }
  const n = series.length;
  return { mse: squares / Math.max(1, n - m), ahead: (h: number) => level + trend * h + season[(n + h - 1) % m]! };
}
const GRID = [0.05, 0.15, 0.3, 0.5];
function train(series: readonly number[], m: number) {
  let best: { mse: number; p: Params } | undefined;
  for (const level of GRID) for (const trend of [0, 0.02, 0.08]) for (const season of GRID) {
    const p = { level, trend, season };
    const { mse } = smooth(series, m, p);
    if (!best || mse < best.mse) best = { mse, p };
  }
  return best!;
}
/** Weighted absolute percentage error: total miss as a share of total demand. */
export const wape = (actual: readonly number[], guess: readonly number[]) =>
  actual.reduce((s, v, i) => s + Math.abs(v - guess[i]!), 0) / Math.max(1e-9, actual.reduce((s, v) => s + Math.abs(v), 0));

export function forecast(series: readonly number[], days = 14, holdout = 28, m = 7): Forecast | undefined {
  if (series.length < holdout + 3 * m) return undefined;
  const actual: number[] = [];
  const model: number[] = [];
  const naive: number[] = [];
  // Roll forward a week at a time, retraining only on what was known at that point.
  for (let cut = series.length - holdout; cut < series.length; cut += m) {
    const known = series.slice(0, cut);
    const fit = smooth(known, m, train(known, m).p);
    for (let h = 1; h <= m && cut + h <= series.length; h++) {
      actual.push(series[cut + h - 1]!);
      model.push(Math.max(0, fit.ahead(h)));
      naive.push(known[cut - m + h - 1]!);
    }
  }
  const error = wape(actual, model);
  const naiveError = wape(actual, naive);
  const { p } = train(series, m);
  const fit = smooth(series, m, p);
  const useModel = error <= naiveError;
  const chosen = useModel ? model : naive;
  const spread = 1.28 * Math.sqrt(mean(actual.map((v, i) => (v - chosen[i]!) ** 2)));
  return {
    error, naiveError, params: p, tested: actual.length, model: useModel ? 'Holt–Winters' : 'Same day last week',
    next: Array.from({ length: days }, (_, i) => {
      const value = Math.max(0, useModel ? fit.ahead(i + 1) : series[series.length - m + (i % m)]!);
      const wide = spread * Math.sqrt(1 + i / 14);
      return { mean: value, low: Math.max(0, value - wide), high: value + wide };
    }),
  };
}
