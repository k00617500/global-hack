// What the log proves about each order. Built from the whole set of messages,
// so the order they arrived in cannot change the answer.
import type { Colour, LogEntry, OrderRef } from './types.ts';

export type OrderState = 'unknown' | 'queued' | 'started' | 'cancelled' | 'rejected' | 'conflict';

export interface OrderView {
  readonly ref: OrderRef;
  readonly colour: Colour;
  readonly sentAt: number;
  readonly state: OrderState;
  /** True once any reply said the press started: the run is spent, whatever else arrives. */
  readonly everStarted: boolean;
  readonly cancelSentAt: number | null;
  /** The shop said no to a cancel. That never proves the order dead. */
  readonly cancelRefused: boolean;
  /** The shop listed the order as queued again after our last cancel for it. */
  readonly revivedSinceCancel: boolean;
}

type StatusEntry = Extract<LogEntry, { kind: 'shop_status' }>;

function stateFrom(statuses: readonly StatusEntry[]): OrderState {
  const dead = statuses.filter((s) => s.status === 'cancelled' || s.status === 'rejected');
  if (statuses.some((s) => s.status === 'started')) return dead.length > 0 ? 'conflict' : 'started';

  const [first, ...others] = dead;
  if (first) {
    const latest = others.reduce((a, b) => (b.asOf > a.asOf ? b : a), first);
    const earliest = Math.min(...dead.map((s) => s.asOf));
    const revived = statuses.some((s) => s.status === 'queued' && s.asOf > earliest);
    return revived ? 'conflict' : latest.status;
  }
  return statuses.length > 0 ? 'queued' : 'unknown';
}

export function viewOrders(log: readonly LogEntry[]): readonly OrderView[] {
  return log.flatMap((sent) => {
    if (sent.kind !== 'order_sent') return [];
    const statuses = log.filter((e): e is StatusEntry => e.kind === 'shop_status' && e.ref === sent.ref);
    const cancels = log.filter((e) => e.kind === 'cancel_sent' && e.ref === sent.ref);
    const lastCancelAt = cancels.at(-1)?.at;
    return [
      {
        ref: sent.ref,
        colour: sent.colour,
        sentAt: sent.at,
        state: stateFrom(statuses),
        everStarted: statuses.some((s) => s.status === 'started'),
        cancelSentAt: cancels[0]?.at ?? null,
        cancelRefused: log.some((e) => e.kind === 'cancel_refused' && e.ref === sent.ref),
        revivedSinceCancel:
          lastCancelAt !== undefined && statuses.some((s) => s.status === 'queued' && s.asOf > lastCancelAt),
      },
    ];
  });
}

/** Definitely will not print. Only a final reply for this exact reference counts. */
export function isDead(order: OrderView): boolean {
  return order.state === 'cancelled' || order.state === 'rejected';
}
