import { chatSides } from '../shop/access.ts';
import { frameOf, replay, runOf, stageOf } from '../shop/run.ts';
import { isDone } from '../shop/plan.ts';
import type { Message, Order } from '../shop/types.ts';
import { efficiency } from './bench.ts';
import { sum } from './insight.ts';
import type { Slot } from './schedule.ts';

/** Share of the planned press time that prints. */
export const planEfficiency = (p: { readonly slots: readonly Slot[]; readonly wash: number }) => efficiency(sum(p.slots.map((s) => s.minutes)), p.wash);

export interface Guarded { readonly orders: number; readonly batches: number; readonly twice: number; readonly saved: number; readonly blind: number; readonly compared: number }
/**
 * What Klərvoians did with the live orders in this browser, and what sending again at once would have done with
 * the same press and the same messages. Orders answered by a person have no simulated press to compare with.
 */
export function guarded(orders: readonly Order[], now: number): Guarded {
  const live = orders.filter((o) => o.live);
  const mine = live.map((o) => ({ o, latch: runOf(o, now)! }));
  const same = mine.filter(({ o }) => o.live!.config.provider !== 'manual').map(({ o, latch }) => ({ o, latch: latch.metrics.duplicates, blind: replay(o.live!, now, 'Blind retry').metrics.duplicates }));
  return {
    orders: live.length, batches: sum(mine.map((m) => m.latch.metrics.started)), twice: sum(mine.map((m) => m.latch.metrics.duplicates)),
    blind: same.filter((s) => s.blind > s.latch).length, compared: same.length, saved: sum(same.map((s) => Math.max(0, s.blind - s.latch) * s.o.total)),
  };
}
/** The latest thing Klərvoians decided for each live order, newest first. */
export const decisions = (orders: readonly Order[], now: number) => orders.filter((o) => o.live && o.stage === 'live').map((o) => {
  const run = runOf(o, now)!;
  return { order: o, stage: stageOf(o, now), decision: frameOf(run).decision, at: o.live!.sentAt + run.now * 1000 };
}).sort((a, b) => b.at - a.at);

/** Orders whose printing was recorded here, and how many of those were ready in time. */
export function punctual(orders: readonly Order[]) {
  const done = orders.flatMap((o) => { const n = o.notes.find((x) => isDone(x.text)); return n ? [n.at <= o.due] : []; });
  return { done: done.length, share: done.length ? done.filter(Boolean).length / done.length : undefined };
}
/** The middle wait, in minutes, between a customer's message and the next answer from the shop or from Klərvoians. */
export function replyTime(messages: readonly Message[], orders: readonly Order[]) {
  const waits = { people: [] as number[], latch: [] as number[] };
  for (const [i, m] of messages.entries()) {
    if (!chatSides(orders, m).customer) continue;
    const answer = messages.slice(i + 1).find((x) => x.thread === m.thread && !x.invoice);
    if (answer && answer.from !== m.from) waits[answer.from === 'latch' ? 'latch' : 'people'].push((answer.at - m.at) / 60_000);
  }
  const middle = (a: readonly number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : undefined);
  return { people: middle(waits.people), latch: middle(waits.latch), byLatch: waits.latch.length, answered: waits.latch.length + waits.people.length };
}
/** Profit share of one piece before press time: price less material. */
export const margin = (price: number, unitCost: number, pieces: number) => (price > 0 ? (price - unitCost / pieces) / price : 0);
