// Runs every agent through the same shops and counts what the brief asks to compare.
// This is the scorekeeper: it may read the producer's message, the shop may not.
import { askFirst, reorderAtOnce } from './baselines.ts';
import { interpret, type Goal } from './interpret.ts';
import { recoveryAgent } from './policy.ts';
import { simulate, type Outcome, type SimulationOptions, type World } from './simulate.ts';
import { DEFAULT_TIMING, type Agent, type Timing } from './types.ts';

interface Contender {
  readonly id: string;
  readonly label: string;
  readonly agent: Agent;
  /** What the producer answers when this agent asks. Only 'asks again' asks about navy. */
  readonly producerReply?: string;
}

const AGENTS: readonly Contender[] = [
  { id: 'recovery', label: 'Recovery Agent', agent: recoveryAgent },
  { id: 'reorder', label: 'Cancels and reorders at once', agent: reorderAtOnce },
  { id: 'ask', label: 'Waits, then asks again', agent: askFirst, producerReply: 'Yes, go ahead with navy.' },
];

export const PRODUCER_REPLY_SECONDS = 60;

type Instructions = SimulationOptions['instructions'];

/** The message the producer sent last, which is not always the last one in the list. */
function lastSent(instructions: Instructions) {
  return [...instructions].sort((a, b) => a.sentAt - b.sentAt).at(-1);
}

export function finalGoal(instructions: Instructions): Goal {
  const last = lastSent(instructions);
  return last ? interpret(last.text).goal : 'keep';
}

/** The same shop behaviour for everyone. Nothing here depends on messages not yet sent. */
export function optionsFor(instructions: Instructions): SimulationOptions {
  return { instructions, producerReplyAfter: PRODUCER_REPLY_SECONDS };
}

/** Could navy still have been had when it was asked for? */
function navyReachable(world: World, askedAt: number, timing: Timing): boolean {
  if (!world.received) {
    return (
      askedAt < timing.closeAt &&
      world.messages.some((e) => e.kind === 'shop_status' && e.status === 'rejected' && e.at < timing.closeAt)
    );
  }
  return (
    world.cancelCanWin &&
    world.replyDelay !== null &&
    askedAt < world.pressStartsAt &&
    askedAt + world.replyDelay < timing.closeAt
  );
}

export type Scored = Outcome & {
  /** Navy was wanted, safely reachable, and not printed. */
  readonly navyMissed: boolean;
};

function score(world: World, options: SimulationOptions, { agent, producerReply }: Contender): Scored {
  const { outcome } = simulate(world, agent, producerReply ? { ...options, producerReply } : options);
  const last = lastSent(options.instructions);
  const timing = options.timing ?? DEFAULT_TIMING;
  const wanted = finalGoal(options.instructions) === 'switch' && last !== undefined;
  return {
    ...outcome,
    navyMissed: wanted && navyReachable(world, last.sentAt, timing) && !outcome.colours.includes('navy'),
  };
}

export function compare(world: World, options: SimulationOptions) {
  return AGENTS.map((contender) => ({ id: contender.id, label: contender.label, outcome: score(world, options, contender) }));
}

/** True when our agent, unsure what happened, ends with no posters and a simpler one does not. */
export function doesWorse(world: World, options: SimulationOptions): boolean {
  if (finalGoal(options.instructions) === 'stop') return false;
  const [ours, ...others] = compare(world, options);
  if (!ours) return false;
  return ours.outcome.batches === 0 && ours.outcome.unresolved && others.some((row) => row.outcome.batches === 1);
}

export interface Totals {
  readonly duplicates: number;
  /** Runs that ended with nothing, unless the producer asked for nothing. */
  readonly noPosters: number;
  /** Runs that printed although the producer's last word was stop. */
  readonly printedAfterStop: number;
  readonly navyMissed: number;
  readonly interruptions: number;
}

function addUp(outcomes: readonly Scored[], goal: Goal): Totals {
  const stop = goal === 'stop';
  return {
    duplicates: outcomes.filter((o) => o.batches > 1).length,
    noPosters: stop ? 0 : outcomes.filter((o) => o.batches === 0).length,
    printedAfterStop: stop ? outcomes.filter((o) => o.batches > 0).length : 0,
    navyMissed: outcomes.filter((o) => o.navyMissed).length,
    interruptions: outcomes.reduce((sum, o) => sum + o.interruptions, 0),
  };
}

export function scorecard(worlds: readonly World[], options: SimulationOptions) {
  const goal = finalGoal(options.instructions);
  return AGENTS.map((contender) => ({
    id: contender.id,
    label: contender.label,
    totals: addUp(
      worlds.map((world) => score(world, options, contender)),
      goal,
    ),
  }));
}
