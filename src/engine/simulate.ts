// A simulated print shop. It knows what really happens to R17; agents only see messages.
// It shares no decision logic with the agents, so it can catch their mistakes.
import { DEFAULT_TIMING, type Action, type Agent, type Colour, type LogEntry, type Timing } from './types.ts';

export interface World {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  /** False: R17 never entered the queue. */
  readonly received: boolean;
  /** When red goes on the press unless cancelled first. */
  readonly pressStartsAt: number;
  /** False: a cancel arrives too late at the press and loses the race. */
  readonly cancelCanWin: boolean;
  /** Seconds until the shop acknowledges a cancel; null: never. */
  readonly ackDelay: number | null;
  /** Seconds until the shop gives its final answer to a cancel; null: never. */
  readonly replyDelay: number | null;
  /** Scripted shop messages about R17. */
  readonly messages: readonly LogEntry[];
}

export interface SimulationOptions {
  readonly instructions: ReadonlyArray<{ readonly sentAt: number; readonly text: string }>;
  /** If set, the producer answers a question with this text, unless they send something else first. */
  readonly producerReply?: string;
  readonly producerReplyAfter?: number;
  readonly timing?: Timing;
}

export interface Outcome {
  readonly batches: number;
  readonly colours: readonly Colour[];
  readonly interruptions: number;
  /** No final reply about R17 ever reached the agent. */
  readonly unresolved: boolean;
}

export interface Run {
  readonly log: readonly LogEntry[];
  readonly outcome: Outcome;
  readonly pressJobs: readonly PressJob[];
}

export interface PressJob {
  readonly ref: string;
  readonly colour: Colour;
  readonly queuedAt: number;
  readonly pressStartsAt: number;
  readonly cancelledAt: number | null;
}

export const START_AT = 60;
export const END_AT = 200;
const SHOP_REPLY = 5;
const NEW_ORDER_PRESS_DELAY = 20;

export function simulate(world: World, agent: Agent, options: SimulationOptions): Run {
  const timing = options.timing ?? DEFAULT_TIMING;
  const replyAfter = options.producerReplyAfter ?? 60;

  // Simulation state is local and rebuilt on every call.
  const log: LogEntry[] = [{ kind: 'order_sent', at: START_AT, ref: 'R17', colour: 'red' }];
  const replacements = new Map<string, PressJob>();
  let redCancelled = false;
  /** When the shop considers a successful cancel done. */
  let cancelledAt = Number.POSITIVE_INFINITY;
  let redRemovedAt: number | null = null;
  const pending = new Map<number, LogEntry[]>();
  const schedule = (entry: LogEntry) => {
    const batch = pending.get(entry.at);
    if (batch) batch.push(entry);
    else pending.set(entry.at, [entry]);
  };
  const initial: LogEntry[] = [
    { kind: 'index_lookup', at: 76, ref: 'R17', indexedAt: 50, found: false },
    ...options.instructions.map(({ sentAt, text }): LogEntry => ({ kind: 'instruction', at: sentAt, sentAt, text })),
    ...world.messages,
  ];
  initial.forEach(schedule);

  const apply = (action: Action, now: number) => {
    if (action.kind === 'ask') {
      log.push({ kind: 'question_sent', at: now, question: action.question });
      const at = now + replyAfter;
      // A producer who has since said something else does not then answer the older question.
      const overtaken = options.instructions.some((i) => i.sentAt > now && i.sentAt <= at);
      if (options.producerReply && !overtaken) {
        schedule({ kind: 'instruction', at, sentAt: at, text: options.producerReply });
      }
      return;
    }
    if (action.kind === 'submit') {
      log.push({ kind: 'order_sent', at: now, ref: action.ref, colour: action.colour });
      if (now >= timing.closeAt) return;
      replacements.set(action.ref, {
        ref: action.ref, colour: action.colour, queuedAt: now,
        pressStartsAt: now + NEW_ORDER_PRESS_DELAY, cancelledAt: null,
      });
      const at = now + SHOP_REPLY;
      schedule({ kind: 'shop_status', ref: action.ref, status: 'queued', asOf: at, at });
      return;
    }
    log.push({ kind: 'cancel_sent', at: now, ref: action.ref });
    const replacement = replacements.get(action.ref);
    if (replacement) {
      if (now < replacement.pressStartsAt) {
        replacements.set(action.ref, { ...replacement, cancelledAt: replacement.cancelledAt ?? now });
        const at = now + SHOP_REPLY;
        schedule({ kind: 'shop_status', ref: action.ref, status: 'cancelled', asOf: at, at });
      }
      return;
    }
    if (action.ref !== 'R17' || !world.received) return;
    if (world.cancelCanWin && now < world.pressStartsAt) {
      redCancelled = true;
      redRemovedAt ??= now;
      cancelledAt = Math.min(cancelledAt, now + (world.replyDelay ?? 0));
    }
    if (world.ackDelay !== null) {
      const at = now + world.ackDelay;
      schedule({ kind: 'cancel_ack', ref: 'R17', asOf: at, at });
    }
    if (world.replyDelay !== null) {
      const at = now + world.replyDelay;
      schedule({ kind: 'shop_status', ref: 'R17', status: redCancelled ? 'cancelled' : 'started', asOf: at, at });
    }
  };

  // A truthful shop never says a cancelled run started, or was still queued afterwards.
  const truthful = (e: LogEntry) =>
    !(
      redCancelled &&
      e.kind === 'shop_status' &&
      e.ref === 'R17' &&
      (e.status === 'started' || (e.status === 'queued' && e.asOf > cancelledAt))
    );

  for (let now = START_AT; now <= END_AT; now += 1) {
    const arrivals = pending.get(now);
    if (arrivals) log.push(...arrivals.filter(truthful));
    for (const action of agent(log, now, timing)) apply(action, now);
  }

  const printed: Colour[] = [
    ...(world.received && !redCancelled ? (['red'] as const) : []),
    ...[...replacements.values()].filter((r) => r.cancelledAt === null).map((r) => r.colour),
  ];
  const finalReply = log.some((e) => e.kind === 'shop_status' && e.ref === 'R17' && e.status !== 'queued');

  return {
    log,
    pressJobs: [
      ...(world.received ? [{
        ref: 'R17', colour: 'red' as const, queuedAt: START_AT,
        pressStartsAt: world.pressStartsAt, cancelledAt: redRemovedAt,
      }] : []),
      ...replacements.values(),
    ],
    outcome: {
      batches: printed.length,
      colours: printed,
      interruptions: log.filter((e) => e.kind === 'question_sent').length,
      unresolved: !finalReply,
    },
  };
}
