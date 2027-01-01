// The Recovery Agent. Hard limits come first, then the producer's latest wish.
//   1. A new order is sent only when every earlier one is definitely dead,
//      so at most one order can ever be able to print.
//   2. Once any press has started, nothing new is ever ordered.
//   3. A switch cancel is sent only while there is still time to reorder,
//      unless the producer said navy matters more than having posters.
import { formatClock } from './clock.ts';
import type { Mandate } from './interpret.ts';
import { standingFromLog, type Standing } from './mandate.ts';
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
const CONTRADICTION = 'The shop’s replies contradict each other.';

function plan(stance: Stance, headline: string, promise: string, risk: string, actions: readonly Action[] = []): Plan {
  return { stance, headline, promise, risk, actions };
}

const cancel = (order: OrderView): Action => ({ kind: 'cancel', ref: order.ref });
const colourName = (colour: Colour) => (colour === 'red' ? 'Red' : 'Navy');
const noNewOrder = (isReplacement: boolean) => (isReplacement ? 'No further order yet.' : 'No second order yet.');

/** No cancel has gone out, or the order reappeared after the last one. */
const needsCancel = (order: OrderView) => order.cancelSentAt === null || order.revivedSinceCancel;
const refs = (orders: readonly OrderView[]) => orders.map((o) => o.ref).join(' and ');

const timeToReorder = (now: number, timing: Timing) =>
  now + timing.cancelReplyAllowance + timing.submitAllowance <= timing.closeAt;

function onPress(started: OrderView, live: readonly OrderView[], goal: Mandate['goal']): Plan {
  // If another order could still print, try to stop that one: the run is already spent.
  const others = live.filter((o) => !o.everStarted);
  if (live.length > 1) {
    const refused = others.filter((o) => o.cancelRefused);
    return plan(
      'printing',
      refused.length > 0 ? 'The press is running. The shop refused a cancel.' : 'The press is running. Stopping the other order.',
      refused.length > 0
        ? `${started.ref} is printing. The shop refused to cancel ${refs(refused)}. I will order nothing else.`
        : `${started.ref} is printing. I am cancelling every other order, and that is not yet confirmed.`,
      'A second run is possible until the shop confirms the cancellation. Call the shop now.',
      others.filter(needsCancel).map(cancel),
    );
  }
  if (started.state === 'conflict') {
    return plan(
      'printing',
      `${CONTRADICTION} Treating the run as spent.`,
      `One reply says ${started.ref} is printing and another says it is dead. I will order nothing else.`,
      'Call the shop to find out which is true. There may be no posters.',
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

/** More than one order might print, which the shop's replies should never allow. */
function onTwoLive(live: readonly OrderView[], wanted: Colour): Plan {
  const newestFirst = [...live].reverse();
  const keep =
    newestFirst.find((o) => o.colour === wanted && o.cancelSentAt === null) ??
    newestFirst.find((o) => o.colour === wanted) ??
    newestFirst[0];
  const others = live.filter((o) => o !== keep);
  const refused = others.filter((o) => o.cancelRefused);
  const alsoOut = keep && keep.cancelSentAt !== null
    ? ` A cancel for ${keep.ref} is also out, so there may be no posters.`
    : '';
  return plan(
    'cancelling',
    `${CONTRADICTION} Two runs are possible.`,
    refused.length > 0
      ? `The shop refused to cancel ${refs(refused)}. I will order nothing else.`
      : `I am cancelling ${refs(others)} so that only ${keep?.ref ?? 'one order'} can print. That is not yet confirmed.`,
    `A second run is possible until the shop confirms.${alsoOut} Call the shop now.`,
    others.filter(needsCancel).map(cancel),
  );
}

function onStop(live: readonly OrderView[]): Plan {
  if (live.length === 0) {
    return plan('stopped', 'Stopped. Nothing will print.', 'The shop confirmed the order is dead.', 'No posters for the doors.');
  }
  const refused = live.some((o) => o.cancelRefused);
  return plan(
    'stopping',
    refused ? 'The shop refused the cancel.' : 'Stop requested, not confirmed.',
    refused
      ? 'It may still print. I will order nothing new.'
      : 'I asked the shop to cancel. It may still print until the shop confirms. I will order nothing new.',
    'The press may already be running, and nobody can stop a run.',
    live.filter(needsCancel).map(cancel),
  );
}

function onUnclear(
  log: readonly LogEntry[],
  { changedAt }: Standing,
  live: readonly OrderView[],
  now: number,
  timing: Timing,
): Plan {
  if (now >= timing.closeAt) {
    return plan(
      'done',
      'The queue is closed.',
      'Your last message was not clear, so I changed nothing. Nothing more can be ordered.',
      live.length > 0 ? 'An order already sent may still print.' : 'There will be no posters.',
    );
  }
  const asked = log.some((e) => e.kind === 'question_sent' && e.at >= (changedAt ?? 0));
  return plan(
    'asking',
    'One question before I touch anything.',
    'I have not cancelled or ordered anything because of your last message.',
    riskWhileAsking(live, timing),
    asked ? [] : [{ kind: 'ask', question: questionFor(live) }],
  );
}

/** Offers only what is still possible. "Leave it" is read as the first choice named here. */
function questionFor(live: readonly OrderView[]): string {
  const newest = live[live.length - 1];
  if (!newest) return 'Every order sent so far is dead. Should I order red, order navy, or stop?';
  return newest.colour === 'navy'
    ? 'Should I leave the navy order as it is, go back to red, or stop?'
    : 'Should I keep red, switch to navy if red has not started, or stop?';
}

function riskWhileAsking(live: readonly OrderView[], timing: Timing): string {
  const outstanding = live.find((o) => o.cancelSentAt !== null);
  if (outstanding) {
    return `A cancel for ${outstanding.ref} is already out. If it succeeds and you do not answer, there will be no posters.`;
  }
  return live.length > 0
    ? 'While I wait, the order already sent may start printing.'
    : `Every order sent so far is confirmed dead. Unless you answer before ${formatClock(timing.closeAt)} there will be no posters.`;
}

function reorder(orders: readonly OrderView[], wanted: Colour, now: number, timing: Timing): Plan {
  if (now >= timing.closeAt) {
    return plan('done', 'The queue is closed.', 'Nothing will print and no new order can be placed.', 'No posters.');
  }
  const used = new Set(orders.map((order) => order.ref));
  let number = 17 + orders.length;
  while (used.has(`R${number}`)) number++;
  const ref = `R${number}`;
  return plan(
    'ordering',
    `${orders[orders.length - 1]?.ref ?? 'R17'} is dead. Sending ${wanted} once.`,
    `I am sending one ${wanted} order as ${ref}. I will not send it again, even if no reply comes.`,
    `${ref} is not confirmed until the shop replies.`,
    [{ kind: 'submit', ref, colour: wanted }],
  );
}

const UNHEARD: Record<'queued' | 'unknown', string> = {
  queued: 'The shop queued it but has not confirmed that it started.',
  unknown: 'If the order never arrived, there will be no posters.',
};

/** What could still go wrong with an order the shop never gave a final answer about. */
function closedRisk({ state, cancelSentAt, cancelRefused }: OrderView): string {
  const queued = state === 'queued';
  if (cancelSentAt === null) return UNHEARD[queued ? 'queued' : 'unknown'];
  if (cancelRefused) return 'The shop refused the cancel, so it may still print.';
  return queued
    ? 'If the cancel got through, there are no posters.'
    : 'If the order never arrived, or a cancel got through, there are no posters.';
}

function onClosedQueue(order: OrderView, isReplacement: boolean): Plan {
  if (order.state === 'queued' && order.cancelSentAt === null) {
    return plan(
      'done',
      `${order.ref} (${order.colour}) is in the queue. Nothing more to send.`,
      `${colourName(order.colour)} is queued and I will send nothing else. I have not yet seen it start.`,
      'The shop has not confirmed that it is printing.',
    );
  }
  return plan(
    'unresolved',
    `Unresolved: ${order.colour} may or may not print.`,
    isReplacement
      ? `I sent ${order.ref} once, after the shop confirmed the earlier order was dead. Please confirm it with the shop.`
      : 'I sent no second order. Please confirm directly with the shop.',
    closedRisk(order),
  );
}

/** For an order the producer wants: what an earlier cancel of it means now. */
function pendingCancelNote({ cancelSentAt, cancelRefused }: OrderView): string {
  if (cancelSentAt === null) return 'Nothing to change.';
  return cancelRefused
    ? 'The shop refused the earlier cancel, so it may still print.'
    : 'A cancel is already on its way, so it may not print.';
}

function onLiveOrder(
  order: OrderView,
  isReplacement: boolean,
  wanted: Colour,
  acceptsMiss: boolean,
  now: number,
  timing: Timing,
): Plan {
  const closed = now >= timing.closeAt;
  if (closed && (order.state === 'unknown' || order.state === 'queued')) return onClosedQueue(order, isReplacement);
  const mayCancel = !closed && (acceptsMiss || timeToReorder(now, timing));

  if (order.state === 'conflict') {
    const shouldCancel = order.colour !== wanted && needsCancel(order) && mayCancel;
    return plan(
      'waiting',
      `${CONTRADICTION} No new order.`,
      'I will not send another order while one might still print.',
      'Only the shop can settle this. Call them.',
      shouldCancel ? [cancel(order)] : [],
    );
  }
  if (order.colour === wanted) {
    const why = isReplacement
      ? ' I sent it after the shop confirmed the earlier order was dead, on the instruction you already gave.'
      : '';
    const detail = pendingCancelNote(order);
    return plan(
      'waiting',
      `Waiting on ${order.ref} (${order.colour}).`,
      `${order.ref} was sent once. I will not resend it.${why} ${detail}`,
      'The shop has not confirmed that it is printing.',
    );
  }
  if (order.cancelRefused) {
    return plan(
      'waiting',
      `The shop refused the cancel. ${noNewOrder(isReplacement)}`,
      `${colourName(order.colour)} may still print. I will order nothing while it can.`,
      'It may print in the old colour.',
    );
  }
  if (order.cancelSentAt !== null && needsCancel(order) && mayCancel) {
    return plan(
      'cancelling',
      `Cancel requested again for ${order.ref}. ${noNewOrder(isReplacement)}`,
      `${colourName(order.colour)} is queued again after the first cancel. I will order ${wanted} only if the shop confirms ${order.ref} is dead.`,
      'The first cancel did not settle the order. A second run is still blocked until final proof.',
      [cancel(order)],
    );
  }
  if (order.cancelSentAt !== null) {
    return plan(
      'waiting',
      `Cancel requested, not confirmed. ${noNewOrder(isReplacement)}`,
      `${colourName(order.colour)} may still print. I will order ${wanted} only if the shop confirms ${order.ref} is dead.`,
      'If the cancel got through but the reply arrives too late, there will be no posters. Call the shop if you can.',
    );
  }
  if (!mayCancel) {
    return plan(
      'too_late',
      `Too late to switch safely. Keeping ${order.colour}.`,
      `I am leaving ${order.ref} alone. A cancel now could leave you with no posters at all.`,
      UNHEARD[order.state === 'queued' ? 'queued' : 'unknown'],
    );
  }
  return plan(
    'cancelling',
    `Asking the shop to cancel ${order.ref}. ${noNewOrder(isReplacement)}`,
    `I will order ${wanted} only if the shop confirms ${order.ref} is dead.`,
    timeToReorder(now, timing)
      ? 'The cancel can lose the race with the press.'
      : 'There may be no time to reorder. You said you accept having no posters.',
    [cancel(order)],
  );
}

export function decide(log: readonly LogEntry[], now: number, timing: Timing): Decision {
  const agreed = standingFromLog(log);
  const { mandate } = agreed;
  const orders = viewOrders(log);
  const live = orders.filter((o) => !isDead(o));
  const started = orders.find((o) => o.everStarted);

  const choose = (): Plan => {
    if (orders.length === 0) return plan('waiting', 'No order yet.', 'Nothing has been sent.', NO_RISK);
    if (started) return onPress(started, live, mandate.goal);
    if (mandate.goal === 'stop') return onStop(live);
    // An unclear message never authorizes a colour-based cancellation, even with two live orders.
    if (mandate.goal === 'unclear') return onUnclear(log, agreed, live, now, timing);
    const colour: Colour = mandate.goal === 'switch' ? 'navy' : 'red';
    if (live.length > 1) return onTwoLive(live, colour);

    const current = live[0];
    return current
      ? onLiveOrder(current, orders.length > 1, colour, mandate.acceptsMiss, now, timing)
      : reorder(orders, colour, now, timing);
  };

  return { ...choose(), mandate };
}

export const recoveryAgent: Agent = (log, now, timing) => decide(log, now, timing).actions;
