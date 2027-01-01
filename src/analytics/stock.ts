/** Reorder point and order size for one material, from what was really used each day. */
export interface StockPlan {
  readonly perDay: number; readonly safety: number; readonly reorderAt: number; readonly buy: number;
  readonly daysLeft: number; readonly status: 'low' | 'watch' | 'fine';
}
export function stockPlan(on: number, usage: readonly number[], lead: number, unitCost: number): StockPlan {
  const n = Math.max(1, usage.length);
  const perDay = usage.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(usage.reduce((s, v) => s + (v - perDay) ** 2, 0) / n);
  const safety = Math.ceil(1.65 * sd * Math.sqrt(lead)); // about a 95% chance of lasting until delivery
  const reorderAt = Math.ceil(perDay * lead + safety);
  // Economic order quantity: $18 to place an order, 20% a year to hold stock.
  const buy = Math.max(1, Math.ceil(Math.sqrt((2 * perDay * 365 * 18) / Math.max(0.01, unitCost * 0.2))));
  const daysLeft = perDay > 0 ? on / perDay : Infinity;
  return { perDay, safety, reorderAt, buy, daysLeft, status: on <= reorderAt ? 'low' : on <= reorderAt * 1.35 ? 'watch' : 'fine' };
}
