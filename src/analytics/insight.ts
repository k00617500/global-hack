import { productOf, PRODUCTS, quote } from '../shop/catalog.ts';
import { DAY, history, midnight } from '../shop/seed.ts';
import { stageOf } from '../shop/run.ts';
import type { Order, Shape } from '../shop/types.ts';
import { forecast } from './forecast.ts';
import { survival } from './survival.ts';

export const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17] as const;
export interface Day { readonly at: number; readonly revenue: number; readonly orders: number; readonly late: number }

/** Everything the dashboards read, from one pass over the demo history. */
function build(today: number) {
  const past = history(today);
  const span = -past[0]!.day;
  const days = Array.from({ length: span }, (_, i) => ({ at: today + (i - span) * DAY, revenue: 0, orders: 0, late: 0 }));
  const usage: Record<string, number[]> = Object.fromEntries(PRODUCTS.map((p) => [p.stock, Array<number>(span).fill(0)]));
  const heat = Array.from({ length: 7 }, () => HOURS.map(() => 0));
  const mix = new Map<Shape, { revenue: number; before: number }>(PRODUCTS.map((p) => [p.id, { revenue: 0, before: 0 }]));
  for (const row of past) {
    const i = row.day + span;
    const day = days[i]!;
    day.revenue += row.total;
    day.orders++;
    if (row.late) day.late++;
    heat[new Date(day.at + DAY / 2).getDay()]![Math.min(HOURS.length - 1, row.hour - 8)]!++;
    const product = productOf(row.product);
    if (row.started) usage[product.stock]![i]! += Math.ceil(row.quantity / product.yield);
    const m = mix.get(row.product)!;
    if (row.day >= -30) m.revenue += row.total;
    else if (row.day >= -60) m.before += row.total;
  }
  const recent = past.filter((r) => r.day >= -30);
  return {
    days: days as readonly Day[], usage, heat, curve: survival(past), forecast: forecast(days.map((d) => d.revenue)),
    mix: [...mix].map(([id, m]) => ({ id, ...m })).sort((a, b) => b.revenue - a.revenue),
    onTime: 1 - recent.filter((r) => r.late).length / recent.length, sample: past.length,
  };
}
export type Insight = ReturnType<typeof build>;
let held: { readonly today: number; readonly value: Insight } | undefined;
export function insight(now: number): Insight {
  const today = midnight(now);
  if (held?.today !== today) held = { today, value: build(today) };
  return held.value;
}
export const sum = (a: readonly number[]) => a.reduce((s, v) => s + v, 0);
/** What was sold since midnight in this browser. */
export function todays(orders: readonly Order[], now: number) {
  const mine = orders.filter((o) => o.created >= midnight(now) && stageOf(o, now) !== 'cancelled');
  return { revenue: sum(mine.map((o) => quote(productOf(o.product), o.quantity).total)), count: mine.length };
}
