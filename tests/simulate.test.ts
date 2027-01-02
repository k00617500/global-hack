import { describe, expect, it } from 'vitest';
import { WORLDS, BRIEF_MESSAGE } from '../src/data/worlds.ts';
import { askFirst, reorderAtOnce } from '../src/engine/baselines.ts';
import { recoveryAgent } from '../src/engine/policy.ts';
import { simulate, type World } from '../src/engine/simulate.ts';
import { DEFAULT_TIMING, type LogEntry } from '../src/engine/types.ts';

const byId = (id: string): World => {
  const world = WORLDS.find((w) => w.id === id);
  if (!world) throw new Error(`no world ${id}`);
  return world;
};
const brief = { instructions: [{ sentAt: 78, text: BRIEF_MESSAGE }], producerReply: 'Yes, go ahead with navy.' };
const run = (id: string, agent = recoveryAgent) => simulate(byId(id), agent, brief).outcome;

describe('the scripted cases', () => {
  it.each([
    ['started', ['red']],
    ['queued', ['navy']],
    ['lost-race', ['red']],
    ['rejected', ['navy']],
  ])('%s prints exactly %j', (id, colours) => {
    expect(run(id).colours).toEqual(colours);
  });

  it('is honest about a silent shop: one cancel, no second order, outcome unknown', () => {
    const outcome = run('silent');
    expect(outcome.batches).toBe(0);
    expect(outcome.unresolved).toBe(true);
    expect(run('silent', askFirst).batches).toBe(1);
  });

  it('shows why reordering at once is unsafe', () => {
    expect(run('started', reorderAtOnce).batches).toBe(2);
    expect(run('lost-race', reorderAtOnce).batches).toBe(2);
  });

  it('shows the cost of asking again with 40 seconds left', () => {
    const outcome = run('rejected', askFirst);
    expect(outcome.batches).toBe(0);
    expect(outcome.interruptions).toBe(1);
  });
});

// Randomised shops. The guarantee assumes the shop's final statuses are true;
// timing, order, duplication and loss of messages are all arbitrary.
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MESSAGES = [
  BRIEF_MESSAGE,
  'Make it navy.',
  'Stop, even if we miss the deadline.',
  'Keep red after all.',
  'Maybe navy?',
];

function randomCase(seed: number) {
  const next = random(seed);
  const int = (low: number, high: number) => low + Math.floor(next() * (high - low + 1));
  const received = next() < 0.75;
  const pressStartsAt = int(61, 220);
  const messages: LogEntry[] = [];
  const add = (status: 'queued' | 'started' | 'rejected', asOf: number) => {
    const copies = next() < 0.2 ? 2 : 1;
    for (let i = 0; i < copies; i += 1) {
      if (next() < 0.8) messages.push({ kind: 'shop_status', ref: 'R17', status, asOf, at: asOf + int(0, 110) });
    }
  };
  if (received) {
    add('queued', int(61, pressStartsAt));
    add('started', pressStartsAt);
  } else {
    add('rejected', int(61, 185));
  }
  const world: World = {
    id: `random-${seed}`,
    label: 'random',
    summary: 'random',
    received,
    pressStartsAt,
    cancelCanWin: next() < 0.65,
    ackDelay: next() < 0.3 ? null : int(1, 40),
    replyDelay: next() < 0.25 ? null : int(1, 130),
    messages,
  };
  const instructions = [{ sentAt: int(61, 185), text: MESSAGES[int(0, MESSAGES.length - 1)] ?? BRIEF_MESSAGE }];
  if (next() < 0.5) {
    instructions.push({ sentAt: int(61, 185), text: MESSAGES[int(0, MESSAGES.length - 1)] ?? BRIEF_MESSAGE });
  }
  return { world, instructions };
}

describe('randomised shops', () => {
  const seeds = Array.from({ length: 5000 }, (_, i) => i + 1);
  // Thousands of simulated mornings take a few seconds each; the default 5 s limit is too tight on CI.
  const slow = 60_000;

  it('never prints two batches in 5,000 runs', () => {
    const doubled = seeds.filter((seed) => {
      const { world, instructions } = randomCase(seed);
      return simulate(world, recoveryAgent, { instructions }).outcome.batches > 1;
    });
    expect(doubled).toEqual([]);
  }, slow);

  it('can detect two batches (the reorder-at-once agent does print twice)', () => {
    const doubled = seeds.filter((seed) => {
      const { world, instructions } = randomCase(seed);
      return simulate(world, reorderAtOnce, { instructions }).outcome.batches > 1;
    });
    expect(doubled.length).toBeGreaterThan(0);
  }, slow);

  it('is not safe by doing nothing: a confirmed dead R17 in time gets exactly one navy order', () => {
    let checked = 0;
    for (const seed of seeds) {
      const { world } = randomCase(seed);
      const { log } = simulate(world, recoveryAgent, brief);
      const deadInTime = log.some(
        (e) =>
          e.kind === 'shop_status' &&
          e.ref === 'R17' &&
          (e.status === 'rejected' || e.status === 'cancelled') &&
          e.at >= 78 &&
          e.at < DEFAULT_TIMING.closeAt,
      );
      // A red reprint sent before the producer's message is a separate case: it must be cancelled first.
      const reprinted = log.some((e) => e.kind === 'order_sent' && e.ref !== 'R17' && e.colour === 'red');
      if (!deadInTime || reprinted) continue;
      checked += 1;
      expect(log.filter((e) => e.kind === 'order_sent' && e.colour === 'navy')).toHaveLength(1);
    }
    expect(checked).toBeGreaterThan(100);
  }, slow);

  it('never submits anything after a lone stop message', () => {
    for (const seed of seeds.slice(0, 1000)) {
      const { world } = randomCase(seed);
      const { log } = simulate(world, recoveryAgent, {
        instructions: [{ sentAt: 78, text: 'Stop, even if we miss the deadline.' }],
      });
      expect(log.filter((e) => e.kind === 'order_sent' && e.at >= 78)).toEqual([]);
    }
  }, slow);
});
