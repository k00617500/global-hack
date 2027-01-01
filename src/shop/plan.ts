import { insight } from '../analytics/insight.ts';
import { plan, type Job } from '../analytics/schedule.ts';
import { stockPlan } from '../analytics/stock.ts';
import { clockText, ordersFor, when } from './access.ts';
import { productOf, quote } from './catalog.ts';
import { frameOf, inkNow, runOf, stageOf } from './run.ts';
import type { Db, Person } from './types.ts';

export function pressPlan(db: Db, me: Person, now: number) {
  const orders = ordersFor(db, me).map((o) => ({ ...o, now: stageOf(o, now) }));
  const waiting = orders.filter((o) => o.now === 'queued');
  const jobs: Job[] = [...waiting].sort((a, b) => a.created - b.created).map((o) => ({
    id: o.id, ink: inkNow(o, now), minutes: quote(productOf(o.product), o.quantity).minutes, due: Math.max(0, (o.due - now) / 60_000),
  }));
  const on = orders.find((o) => o.now === 'printing');
  return plan(jobs, on && inkNow(on, now));
}
export const stockPlans = (db: Db, now: number) => {
  const { usage } = insight(now);
  return db.stock.map((s) => ({ ...s, ...stockPlan(s.on, usage[s.id] ?? [], s.lead, s.cost) }));
};
export interface Alert { readonly id: string; readonly text: string; readonly order?: string; readonly view?: 'stock'; readonly hot: boolean }
/** What needs someone now, most urgent first. */
export function alertsFor(db: Db, me: Person, now: number): readonly Alert[] {
  const out: (Alert & { readonly rank: number })[] = [];
  for (const o of ordersFor(db, me)) {
    const stage = stageOf(o, now);
    const run = runOf(o, now);
    if (stage === 'live' && run) {
      const left = run.config.duration - run.now;
      const { decision } = frameOf(run);
      if (decision.action === 'ask') out.push({ id: `${o.id}ask`, order: o.id, hot: true, rank: 0, text: `${o.label}: Latch needs an answer` });
      else if (left > 0 && left <= 60) out.push({ id: `${o.id}close`, order: o.id, hot: true, rank: 1, text: `${o.label}: changes close in under a minute` });
      else if (left > 0) out.push({ id: `${o.id}open`, order: o.id, hot: false, rank: 4, text: `${o.label}: open to changes for ${clockText(left)}` });
      else out.push({ id: `${o.id}lost`, order: o.id, hot: true, rank: 2, text: `${o.label}: no final word from the press` });
    } else if (stage === 'ready' && me.role === 'customer') out.push({ id: `${o.id}ready`, order: o.id, hot: false, rank: 3, text: `${o.label}: ready to collect` });
    else if ((stage === 'queued' || stage === 'printing') && me.role !== 'customer' && o.due - now < 4 * 3_600_000)
      out.push({ id: `${o.id}due`, order: o.id, hot: o.due - now < 2 * 3_600_000, rank: 2, text: `${o.label}: due ${when(o.due, now)}` });
  }
  if (me.role !== 'customer') for (const s of stockPlans(db, now)) if (s.status === 'low') out.push({ id: `${s.id}low`, view: 'stock', hot: s.daysLeft < s.lead, rank: 3, text: `${s.name}: ${Math.floor(s.daysLeft)} days left` });
  return out.sort((a, b) => a.rank - b.rank);
}
