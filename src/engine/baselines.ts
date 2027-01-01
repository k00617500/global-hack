// Two simpler agents to compare against. They see the same log and the same shop.
import { currentMandate } from './mandate.ts';
import { isDead, viewOrders } from './orders.ts';
import type { Agent } from './types.ts';

/** Trusts the chat: on "switch", cancels and reorders in the same breath. */
export const reorderAtOnce: Agent = (log, now, timing) => {
  const orders = viewOrders(log);
  const [first] = orders;
  if (!first || orders.length > 1 || now >= timing.closeAt) return [];
  if (currentMandate(log).goal !== 'switch') return [];
  return [
    { kind: 'cancel', ref: first.ref },
    { kind: 'submit', ref: 'R18', colour: 'navy' },
  ];
};

/** Waits for certainty, then asks the producer again before doing anything. */
export const askFirst: Agent = (log, now, timing) => {
  const orders = viewOrders(log);
  const [first] = orders;
  if (!first || now >= timing.closeAt || currentMandate(log).goal !== 'switch') return [];

  const question = log.find((e) => e.kind === 'question_sent');
  if (!question) {
    if (first.state === 'queued') return [{ kind: 'ask', question: 'Red is queued. Shall I cancel it?' }];
    if (isDead(first)) return [{ kind: 'ask', question: 'R17 is dead. Shall I order navy?' }];
    return [];
  }
  const approved = log.some((e) => e.kind === 'instruction' && e.sentAt > question.at);
  if (!approved) return [];
  if (first.state === 'queued' && first.cancelSentAt === null) return [{ kind: 'cancel', ref: first.ref }];
  if (isDead(first) && orders.length === 1) return [{ kind: 'submit', ref: 'R18', colour: 'navy' }];
  return [];
};
