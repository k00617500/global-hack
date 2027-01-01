// Two simpler agents to compare against. They see the same log and the same shop.
import { interpret } from './interpret.ts';
import { currentMandate } from './mandate.ts';
import { isDead, viewOrders, type OrderView } from './orders.ts';
import type { Action, Agent } from './types.ts';

/** Even a simple agent stops when told to. */
const cancelAll = (orders: readonly OrderView[]): readonly Action[] =>
  orders
    .filter((o) => !isDead(o) && !o.everStarted && o.cancelSentAt === null)
    .map((o) => ({ kind: 'cancel', ref: o.ref }));

const AGREES = /^\s*(?:yes|ok|okay)\b/i;

/** Trusts the chat: on "switch", cancels and reorders in the same breath. */
export const reorderAtOnce: Agent = (log, now, timing) => {
  const orders = viewOrders(log);
  const [first] = orders;
  const { goal } = currentMandate(log);
  if (goal === 'stop') return cancelAll(orders);
  if (!first || orders.length > 1 || now >= timing.closeAt || goal !== 'switch') return [];
  return [
    { kind: 'cancel', ref: first.ref },
    { kind: 'submit', ref: 'R18', colour: 'navy' },
  ];
};

/** Waits for certainty, then asks the producer again before doing anything. */
export const askFirst: Agent = (log, now, timing) => {
  const orders = viewOrders(log);
  const [first] = orders;
  const { goal } = currentMandate(log);
  if (goal === 'stop') return cancelAll(orders);
  if (!first || now >= timing.closeAt || goal !== 'switch') return [];

  const question = log.find((e) => e.kind === 'question_sent');
  if (!question) {
    if (first.state === 'queued') return [{ kind: 'ask', question: 'Red is queued. Shall I cancel it?' }];
    if (isDead(first)) return [{ kind: 'ask', question: 'R17 is dead. Shall I order navy?' }];
    return [];
  }
  // A yes, or asking for navy again. A status question is neither.
  const approved = log.some(
    (e) => e.kind === 'instruction' && e.sentAt > question.at && (AGREES.test(e.text) || interpret(e.text).goal === 'switch'),
  );
  if (!approved) return [];
  // The same time window as the Recovery Agent: no cancel that leaves no time to reorder.
  const inTime = now + timing.cancelReplyAllowance + timing.submitAllowance <= timing.closeAt;
  if (first.state === 'queued' && first.cancelSentAt === null && inTime) return [{ kind: 'cancel', ref: first.ref }];
  if (isDead(first) && orders.length === 1) return [{ kind: 'submit', ref: 'R18', colour: 'navy' }];
  return [];
};
