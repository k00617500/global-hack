// The Recovery Agent. Hard limits come first, then the producer's latest wish.
//   1. A new order is sent only when every earlier one is definitely dead,
//      so at most one order can ever be able to print.
//   2. Once any press has started, nothing new is ever ordered.
//   3. A switch cancel is sent only while there is still time to reorder.
import { formatClock } from './clock.ts';
import type { Mandate } from './interpret.ts';
import { currentMandate, latestInstruction } from './mandate.ts';
import { isDead, viewOrders, type OrderView } from './orders.ts';
import type { Action, Agent, Colour, LogEntry, Timing } from './types.ts';

export type Stance =
  | 'waiting'
  | 'cancelling'
  | 'ordering'
  | 'printing'
  | 'asking'
  | 'stopping'
  | 'stopped'
  | 'too_late'
  | 'unresolved'
  | 'done';

export interface Decision {
  readonly stance: Stance;
  readonly actions: readonly Action[];
  readonly headline: string;
  readonly promise: string;
  readonly risk: string;
  readonly mandate: Mandate;
}

type Plan = Omit<Decision, 'mandate'>;

const NO_RISK = 'Nothing further can create a second run.';

function plan(stance: Stance, headline: string, promise: string, risk: string, actions: readonly Action[] = []): Plan {
  return { stance, headline, promise, risk, actions };
}

const cancel = (order: OrderView): Action => ({ kind: 'cancel', ref: order.ref });
const colourName = (colour: Colour) => (colour === 'red' ? 'Red' : 'Navy');
const noNewOrder = (isReplacement: boolean) => (isReplacement ? 'No further order yet.' : 'No second order yet.');

function onPress(started: OrderView, live: readonly OrderView[], goal: Mandate['goal']): Plan {
  // If another order could still print, try to stop that one: the run is already spent.
  const extra = live.filter((o) => !o.everStarted && o.cancelSentAt === null);
  if (live.length > 1) {
    return plan(
      'printing',
      'The press is running. Stopping the other order.',
      `${started.ref} is printing. I am cancelling every other order, and that is not yet confirmed.`,
      'A second run is possible until the shop confirms the cancellation. Call the shop now.',
      extra.map(cancel),
    );
  }
  const printing = `${colourName(started.colour)} is printing.`;
  if (goal === 'stop') {
    return plan(
      'printing',
      `Too late to stop: ${started.colour} is already printing.`,
      `${printing} Your stop came too late for this run. I will order nothing else.`,
      NO_RISK,
    );
  }
  return plan(
    'printing',
    `The press has started. Keeping ${started.colour}.`,
    `${printing} I will not order anything else: that would be a second run.`,
    NO_RISK,
  );
}

function onStop(live: readonly OrderView[]): Plan {
  if (live.length === 0) {
    return plan('stopped', 'Stopped. Nothing will print.', 'The shop confirmed the order is dead.', 'No posters for the doors.');
  }
  return plan(
    'stopping',
    'Stop requested, not confirmed.',
    'I asked the shop to cancel. It may still print until the shop confirms. I will order nothing new.',
    'The press may already be running, and nobody can stop a run.',
    live.filter((o) => o.cancelSentAt === null).map(cancel),
  );
}

function unclearRisk(live: readonly OrderView[], now: number, timing: Timing): string {
  if (live.length > 0) return 'While I wait, the order already sent may start printing.';
  return now >= timing.closeAt
    ? 'The queue closed with no order alive. There will be no posters.'
    : `Every order sent so far is confirmed dead. Unless you answer before ${formatClock(timing.closeAt)} there will be no posters.`;
}

function onUnclear(log: readonly LogEntry[], live: readonly OrderView[], now: number, timing: Timing): Plan {
  const since = latestInstruction(log)?.at ?? 0;
  const asked = log.some((e) => e.kind === 'question_sent' && e.at >= since);
  const question = 'Should I keep red, switch to navy if red has not started, or stop?';
  return plan(
    'asking',
    'One question before I touch anything.',
    'I have not cancelled or ordered anything because of your last message.',
    unclearRisk(live, now, timing),
    asked ? [] : [{ kind: 'ask', question }],
  );
}

function reorder(orders: readonly OrderView[], wanted: Colour, now: number, timing: Timing): Plan {
  if (now >= timing.closeAt) {
    return plan('done', 'The queue is closed.', 'Nothing will print and no new order can be placed.', 'No posters.');
  }
  const ref = `R${17 + orders.length}`;
  return plan(
    'ordering',
    `${orders[orders.length - 1]?.ref ?? 'R17'} is dead. Sending ${wanted} once.`,
    `I am sending one ${wanted} order as ${ref}. I will not send it again, even if no reply comes.`,
    `${ref} is not confirmed until the shop replies.`,
    [{ kind: 'submit', ref, colour: wanted }],
  );
}

function onLiveOrder(order: OrderView, isReplacement: boolean, wanted: Colour, now: number, timing: Timing): Plan {
  const closed = now >= timing.closeAt;
  if (closed && order.state === 'queued' && order.cancelSentAt === null) {
    return plan(
      'done',
      `${order.ref} (${order.colour}) is in the queue. Nothing more to send.`,
      `${colourName(order.colour)} is queued and I will send nothing else. I have not yet seen it start.`,
      'The shop has not confirmed that it is printing.',
    );
  }
  if (closed && (order.state === 'unknown' || order.state === 'queued')) {
    return plan(
      'unresolved',
      `Unresolved: ${order.colour} may or may not print.`,
      isReplacement
        ? `I sent ${order.ref} once, after the shop confirmed the earlier order was dead. Please confirm it with the shop.`
        : 'I sent no second order. Please confirm directly with the shop.',
      'If the order never arrived, or a cancel got through, there are no posters.',
    );
  }
  if (order.state === 'conflict') {
    const needsCancel = order.colour !== wanted && order.cancelSentAt === null;
    return plan(
      'waiting',
      'The shop’s replies contradict each other. No new order.',
      'I will not send another order while one might still print.',
      'Only the shop can settle this. Call them.',
      needsCancel ? [cancel(order)] : [],
    );
  }
  if (order.colour === wanted) {
    const detail = order.cancelSentAt === null ? 'Nothing to change.' : 'A cancel is already on its way, so it may not print.';
    return plan(
      'waiting',
      `Waiting on ${order.ref} (${order.colour}).`,
      `${order.ref} was sent once. I will not resend it. ${detail}`,
      'The shop has not confirmed that it is printing.',
    );
  }
  if (order.cancelSentAt !== null) {
    return plan(
      'waiting',
      `Cancel requested, not confirmed. ${noNewOrder(isReplacement)}`,
      `${colourName(order.colour)} may still print. I will order ${wanted} only if the shop confirms ${order.ref} is dead.`,
      'If the cancel got through but the reply arrives too late, there will be no posters.',
    );
  }
  if (now + timing.cancelReplyAllowance + timing.submitAllowance > timing.closeAt) {
    return plan(
      'too_late',
      `Too late to switch safely. Keeping ${order.colour}.`,
      `I am leaving ${order.ref} alone. A cancel now could leave you with no posters at all.`,
      `If ${order.ref} never reached the shop, there will be no posters.`,
    );
  }
  return plan(
    'cancelling',
    `Asking the shop to cancel ${order.ref}. ${noNewOrder(isReplacement)}`,
    `I will order ${wanted} only if the shop confirms ${order.ref} is dead.`,
    'The cancel can lose the race with the press.',
    [cancel(order)],
  );
}

export function decide(log: readonly LogEntry[], now: number, timing: Timing): Decision {
  const mandate = currentMandate(log);
  const orders = viewOrders(log);
  const live = orders.filter((o) => !isDead(o));
  const started = orders.find((o) => o.everStarted);

  const choose = (): Plan => {
    if (orders.length === 0) return plan('waiting', 'No order yet.', 'Nothing has been sent.', NO_RISK);
    if (started) return onPress(started, live, mandate.goal);
    if (mandate.goal === 'stop') return onStop(live);
    if (mandate.goal === 'unclear') return onUnclear(log, live, now, timing);

    const wanted: Colour = mandate.goal === 'switch' ? 'navy' : 'red';
    const current = live[live.length - 1];
    return current
      ? onLiveOrder(current, orders.length > 1, wanted, now, timing)
      : reorder(orders, wanted, now, timing);
  };

  return { ...choose(), mandate };
}

export const recoveryAgent: Agent = (log, now, timing) => decide(log, now, timing).actions;
