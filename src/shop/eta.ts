/**
 * When a job should be ready, worked out from the shop's own records: press time for the quantity, the
 * jobs ahead of it, ink washes, accepted extras and anything holding it. An estimate, never a promise.
 */
import { lay } from '../analytics/schedule.ts';
import { productOf, quote } from './catalog.ts';
import { isDone, pressPlan } from './plan.ts';
import { AUTO, EXTRAS_ANSWERED, openRevision } from './revise.ts';
import { liveStart, stageOf } from './run.ts';
import type { Db, Order } from './types.ts';

/** Extra minutes an accepted add-on takes, and how much longer it is said to take per 100 pieces. */
const EXTRA: Readonly<Record<string, number>> = { 'lamination': 15, 'matte finish': 5, 'gloss finish': 5, 'print on both sides': 10, folding: 8, eyelets: 10, 'rounded corners': 8, packaging: 6 };
export interface Step { readonly label: string; readonly minutes: number }
export interface Eta {
  /** When it should be ready. Absent while something has to happen first. */
  readonly at?: number;
  readonly headline: string;
  readonly steps: readonly Step[];
  readonly notes: readonly string[];
}

const runMinutes = (o: Order, quantity = o.quantity) => quote(productOf(o.product), quantity).minutes;
const extrasFor = (db: Db, o: Order): readonly Step[] => {
  const accepted = db.messages.filter((m) => m.thread === o.id && m.text.startsWith(AUTO) && m.text.includes(EXTRAS_ANSWERED) && m.text.includes('accepted'));
  return Object.entries(EXTRA).filter(([name]) => accepted.some((m) => m.text.includes(name))).map(([label, minutes]) => ({ label, minutes }));
};
const startedAt = (o: Order, now: number) => o.notes.findLast((n) => n.text.startsWith('Press started'))?.at ?? (o.live ? liveStart(o, now) : undefined);
/** Minutes still to go on the job that is on the press. Never below one: it is not done until checked. */
const remaining = (o: Order, now: number) => {
  const since = startedAt(o, now);
  return Math.max(1, Math.ceil(runMinutes(o) - (since === undefined ? 0 : (now - since) / 60_000)));
};

export function etaOf(db: Db, order: Order, now: number): Eta | null {
  const stage = stageOf(order, now);
  if (stage === 'cancelled' || stage === 'collected') return null;
  if (stage === 'ready') {
    const done = order.notes.findLast((n) => isDone(n.text))?.at;
    return { ...(done ? { at: done } : {}), headline: 'Printed and ready to collect', steps: [], notes: [] };
  }
  const extras = extrasFor(db, order);
  const extra = extras.reduce((sum, s) => sum + s.minutes, 0);
  const own: Step = { label: `Printing ${order.quantity}`, minutes: runMinutes(order) };
  if (stage === 'live') return { headline: `About ${own.minutes + extra} minutes of press work`, steps: [own, ...extras], notes: ['The clock starts once the press confirms the order.'] };
  if (stage === 'printing') {
    const since = startedAt(order, now);
    const steps = [{ label: 'Still to print and check', minutes: remaining(order, now) }, ...extras];
    if (since === undefined) return ready(order, now, steps, []);
    // Counted from when the press started, so the finish stays put while the clock moves towards it.
    const due = since + (own.minutes + extra) * 60_000;
    if (now >= due) return { headline: 'Taking longer than planned', steps, notes: ['This run is past its planned time.'] };
    return ready(order, now, steps, [], due);
  }
  const printing = db.orders.find((o) => o.id !== order.id && stageOf(o, now) === 'printing');
  const plan = pressPlan(db, { id: '', role: 'shop' }, now).smart;
  const mine = plan.slots.find((s) => s.id === order.id);
  const asked = openRevision(order, db.messages);
  const notes: string[] = [];
  const total = asked?.quantity ?? (asked?.more ? order.quantity + asked.more : undefined);
  if (total) notes.push(`If you say yes to ${total}, printing takes ${runMinutes(order, total)} minutes instead of ${own.minutes}.`);
  if (!mine) {
    const why = order.hold === 'question' ? 'It is waiting for an answer.' : order.hold ? 'It is paused.' : 'It is waiting for material to arrive.';
    return { headline: `Not scheduled yet. About ${own.minutes + extra} minutes once it starts.`, steps: [own, ...extras], notes: [why, ...notes] };
  }
  // The plan counts from a free press, so what is still on it comes first.
  const busy = printing ? remaining(printing, now) : 0;
  const ahead = plan.slots.slice(0, plan.slots.indexOf(mine));
  const wash = mine.wash || (ahead.length ? 0 : lay([mine], printing?.ink).wash);
  const queue = busy + mine.start - mine.wash;
  const steps: Step[] = [
    ...(queue ? [{ label: `${ahead.length + (printing ? 1 : 0)} job${ahead.length + (printing ? 1 : 0) === 1 ? '' : 's'} ahead`, minutes: queue }] : []),
    ...(wash ? [{ label: 'Washing the press for this ink', minutes: wash }] : []),
    own, ...extras,
  ];
  return ready(order, now, steps, notes);
}
function ready(order: Order, now: number, steps: readonly Step[], notes: readonly string[], finish?: number): Eta {
  const at = finish ?? now + steps.reduce((sum, s) => sum + s.minutes, 0) * 60_000;
  const minutes = Math.max(1, Math.ceil((at - now) / 60_000));
  const late = Math.ceil((at - order.due) / 60_000);
  return { at, steps, headline: `Ready in about ${minutes < 90 ? `${minutes} minutes` : `${(minutes / 60).toFixed(1)} hours`}`,
    notes: [late > 0 ? `That is about ${late < 90 ? `${late} minutes` : `${Math.round(late / 60)} hours`} after the time it was needed.` : 'On time for when it is needed.', ...notes] };
}
