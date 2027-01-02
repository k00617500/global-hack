import { insight } from '../analytics/insight.ts';
import { gate, type Gate } from '../engine/gate.ts';
import { plan, type Job } from '../analytics/schedule.ts';
import { stockPlan } from '../analytics/stock.ts';
import { clockText, ordersFor, when } from './access.ts';
import { productOf, quote, SHOP } from './catalog.ts';
import { frameOf, inkNow, runOf, stageOf } from './run.ts';
import type { Db, Order, Person } from './types.ts';

/** Stock units this job still lacks. Zero or less means there is enough. */
// A custom item has no shelf of blanks: the material is bought for the job.
const shortBy = (db: Db, o: Order) => !productOf(o.product).stock ? 0 : Math.ceil(o.quantity / productOf(o.product).yield) - (db.stock.find((s) => s.id === productOf(o.product).stock)?.on ?? 0);
/** Whether a waiting job may start, and why. There is one press, so any job on it counts. */
export function gateOf(db: Db, order: Order, now: number): Gate {
  const p = productOf(order.product);
  const other = db.orders.find((o) => o.id !== order.id && (stageOf(o, now) === 'printing' || (o.stage === 'live' && runOf(o, now)?.truth.some((state) => state === 'started'))));
  const uncertain = !!other && stageOf(other, now) !== 'printing';
  return gate({ hold: order.hold, short: Math.max(0, shortBy(db, order)), material: db.stock.find((s) => s.id === p.stock)?.name.toLowerCase() ?? 'material',
    busy: other?.label, uncertainBusy: uncertain, arming: db.orders.find((o) => o.id !== order.id && armedAt(o, now))?.label });
}
/** Seconds between pressing Start and ink on paper. Long enough for a last message to land. */
export const ARM = 10;
/** A start nobody finished, because every screen was closed, no longer counts after five minutes. */
const armedAt = (o: Order, now: number) => o.stage === 'queued' && !!o.armed && now - o.armed.at < 300_000;
export const armedLeft = (o: Order, now: number) => (armedAt(o, now) ? Math.max(0, Math.ceil(ARM - (now - o.armed!.at) / 1000)) : undefined);
export const REST = 20;
/** The job Klərvoians would start by itself, and in how many seconds. The pause after a finished job lets a person step in. */
export function nextAuto(db: Db, now: number): { readonly order: Order; readonly inSeconds: number; readonly by?: string } | undefined {
  const armed = db.orders.find((o) => armedAt(o, now));
  if (armed) return gateOf(db, armed, now).verdict === 'start' ? { order: armed, inSeconds: armedLeft(armed, now)!, by: armed.armed!.by } : undefined;
  if (!(db.shop ?? SHOP).auto || db.orders.some((o) => stageOf(o, now) === 'printing')) return undefined;
  const id = pressPlan(db, { id: '', role: 'shop' }, now).smart.slots[0]?.id;
  const order = db.orders.find((o) => o.id === id);
  if (!order || gateOf(db, order, now).verdict !== 'start') return undefined;
  const freed = Math.max(0, ...db.orders.flatMap((o) => o.notes.filter((n) => isDone(n.text) || n.text === RESUMED || n.text.startsWith(`${RESUMED} by `)).map((n) => n.at)));
  return { order, inSeconds: Math.max(0, Math.ceil(REST - (now - freed) / 1000)) };
}
export const DONE = 'Printed and checked';
/** The note carries the name of whoever checked it. */
export const isDone = (t: string) => t === DONE || t.startsWith(`${DONE} by `);
export const RESUMED = 'Resumed';
export function pressPlan(db: Db, me: Pick<Person, 'id' | 'role'>, now: number) {
  const orders = ordersFor(db, me).map((o) => ({ ...o, now: stageOf(o, now) }));
  const waiting = orders.filter((o) => o.now === 'queued' && !o.hold && shortBy(db, o) <= 0);
  const jobs: Job[] = [...waiting].sort((a, b) => a.created - b.created).map((o) => ({
    id: o.id, ink: inkNow(o, now), minutes: quote(productOf(o.product), o.quantity).minutes, due: Math.max(0, (o.due - now) / 60_000),
  }));
  const on = orders.find((o) => o.now === 'printing');
  return plan(jobs, on && inkNow(on, now));
}
export const stockPlans = (db: Db, now: number) => {
  const { usage } = insight(now);
  return db.stock.map((s) => ({ ...s, ...stockPlan(s.on, usage[s.id] ?? [], s.lead, s.cost), coming: db.purchases?.find((p) => p.stock === s.id && p.state === 'sent') }));
};
export interface Alert { readonly id: string; readonly text: string; readonly order?: string; readonly view?: 'stock'; readonly hot: boolean }
/** What needs someone now, most urgent first. */
export function alertsFor(db: Db, me: Person, now: number): readonly Alert[] {
  const out: (Alert & { readonly rank: number })[] = [];
  for (const o of ordersFor(db, me)) {
    const stage = stageOf(o, now);
    const run = runOf(o, now);
    // A person at the press must hear of a cancel at once, or the change is lost while they look elsewhere.
    const job = stage === 'live' && run && me.role !== 'customer' && o.live?.config.provider === 'manual' ? frameOf(run).jobs.at(-1) : undefined;
    if (job && job.cancelAt !== undefined && !job.refused && (job.state === 'unknown' || job.state === 'queued')) out.push({ id: `${o.id}cancel${job.cancelAt}`, order: o.id, hot: true, rank: 0, text: `${o.label}: stop if you can, a cancel is waiting` });
    if (stage === 'printing' && o.late && !o.late.answer) out.push({ id: `${o.id}late${o.late.at}`, order: o.id, hot: true, rank: 0,
      text: me.role === 'customer' ? `${o.label}: asking the press if it has really started` : `${o.label}: the customer wants a change. Has paper moved?` });
    if (stage === 'live' && run) {
      const left = run.config.duration - run.now;
      const { decision } = frameOf(run);
      if (decision.action === 'ask') out.push({ id: `${o.id}ask`, order: o.id, hot: true, rank: 0, text: `${o.label}: Klərvoians needs an answer` });
      else if (left > 0 && left <= 60) out.push({ id: `${o.id}close`, order: o.id, hot: true, rank: 1, text: `${o.label}: changes close in under a minute` });
      else if (left > 0) out.push({ id: `${o.id}open`, order: o.id, hot: false, rank: 4, text: `${o.label}: open to changes for ${clockText(left)}` });
      else out.push({ id: `${o.id}lost`, order: o.id, hot: true, rank: 2, text: `${o.label}: no final word from the press` });
    } else if (stage === 'ready' && me.role === 'customer') out.push({ id: `${o.id}ready`, order: o.id, hot: false, rank: 3, text: `${o.label}: ready to collect` });
    else if (stage === 'queued' && o.hold === 'question') out.push({ id: `${o.id}hold`, order: o.id, hot: true, rank: 0, text: `${o.label}: paused, ${me.role === 'customer' ? 'Klərvoians has a question' : 'waiting for the customer'}` });
    else if ((stage === 'queued' || stage === 'printing') && me.role !== 'customer' && o.due - now < 4 * 3_600_000)
      out.push({ id: `${o.id}due`, order: o.id, hot: o.due - now < 2 * 3_600_000, rank: 2, text: `${o.label}: due ${when(o.due, now)}` });
  }
  // A follow-up stays on the team's list until a person answers it.
  if (me.role !== 'customer') for (const o of ordersFor(db, me)) {
    const last = db.messages.findLast((m) => m.thread === o.id && m.from !== 'latch');
    if (last?.from === o.customer && now - last.at < 24 * 3_600_000) out.push({ id: `${o.id}said${last.id}`, order: o.id, hot: false, rank: 1, text: `${o.label}: the customer sent a follow-up` });
  }
  if (me.role !== 'customer') for (const s of stockPlans(db, now)) if (s.status === 'low' && !s.coming) out.push({ id: `${s.id}low`, view: 'stock', hot: s.daysLeft < s.lead, rank: 3, text: `${s.name}: ${Math.floor(s.daysLeft)} days left` });
  return out.sort((a, b) => a.rank - b.rank);
}
