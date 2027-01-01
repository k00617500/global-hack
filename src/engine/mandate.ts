import { interpret, ORIGINAL_MANDATE, ORIGINAL_ORDER, type Mandate, type OrderInHand } from './interpret.ts';
import { isDead, viewOrders } from './orders.ts';
import type { LogEntry } from './types.ts';

export interface SentMessage {
  readonly sentAt: number;
  readonly text: string;
}

export interface Standing {
  readonly mandate: Mandate;
  /** When the message that last changed anything was seen; null if none has. */
  readonly changedAt: number | null;
  /** When navy was first asked for in the request that still stands; null if navy is not wanted. */
  readonly navyAskedAt: number | null;
}

type Seen = SentMessage & { readonly at?: number };

const NOTHING_AGREED: Standing = { mandate: ORIGINAL_MANDATE, changedAt: null, navyAskedAt: null };

function after(before: Standing, message: Seen, order: OrderInHand | null): Standing {
  const mandate = interpret(message.text, before.mandate, order);
  if (mandate === before.mandate) return before;
  const navyAskedAt =
    mandate.goal === 'switch'
      ? (before.navyAskedAt ?? message.sentAt)
      : mandate.goal === 'unclear'
        ? before.navyAskedAt
        : null;
  return { mandate, changedAt: message.at ?? message.sentAt, navyAskedAt };
}

/**
 * Each message with what stood once it had been read. Messages take effect in the order the
 * producer sent them, not the order they arrived.
 */
export function history<M extends Seen>(
  messages: readonly M[],
  orderFor: (message: M) => OrderInHand | null = () => ORIGINAL_ORDER,
): ReadonlyArray<{ readonly message: M; readonly standing: Standing; readonly changed: boolean }> {
  return [...messages]
    .sort((a, b) => a.sentAt - b.sentAt)
    .reduce<Array<{ message: M; standing: Standing; changed: boolean }>>((seen, message) => {
      const before = seen[seen.length - 1]?.standing ?? NOTHING_AGREED;
      const standing = after(before, message, orderFor(message));
      return [...seen, { message, standing, changed: standing !== before }];
    }, []);
}

export const standing = (messages: readonly Seen[]): Standing =>
  history(messages).at(-1)?.standing ?? NOTHING_AGREED;

export type InstructionEntry = Extract<LogEntry, { kind: 'instruction' }>;

export const instructionsIn = (log: readonly LogEntry[]): InstructionEntry[] =>
  log.filter((entry): entry is InstructionEntry => entry.kind === 'instruction');

/** The newest order that might still print at the moment the agent saw a message. */
function orderInHand(log: readonly LogEntry[], seen: InstructionEntry): OrderInHand | null {
  const live = viewOrders(log.slice(0, log.indexOf(seen))).filter((order) => !isDead(order));
  const newest = live[live.length - 1];
  return newest ? { ref: newest.ref, colour: newest.colour } : null;
}

export const historyFromLog = (log: readonly LogEntry[]) =>
  history(instructionsIn(log), (entry) => orderInHand(log, entry));

export const standingFromLog = (log: readonly LogEntry[]): Standing =>
  historyFromLog(log).at(-1)?.standing ?? NOTHING_AGREED;

export const currentMandate = (log: readonly LogEntry[]): Mandate => standingFromLog(log).mandate;
