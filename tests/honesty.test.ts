import { describe, expect, it } from 'vitest';
import { WORLDS } from '../src/data/worlds.ts';
import { isDead, viewOrders } from '../src/engine/orders.ts';
import { decide, recoveryAgent } from '../src/engine/policy.ts';
import { simulate, START_AT, END_AT } from '../src/engine/simulate.ts';
import { DEFAULT_TIMING } from '../src/engine/types.ts';

const MESSAGES = [
  'Switch to navy if you still can. If red has started, keep it. We can only afford one run.',
  'Stop, even if we miss the deadline.',
  'Keep red after all.',
  'Maybe navy?',
  'Make it navy.',
];

describe('every sentence shown to the producer is backed by the log', () => {
  it('never claims no second order after sending one, or a possible print with nothing alive', () => {
    const broken: string[] = [];
    for (const world of WORLDS) {
      for (const first of MESSAGES) {
        for (const second of MESSAGES) {
          for (const secondAt of [90, 115, 141, 178]) {
            const { log } = simulate(world, recoveryAgent, {
              instructions: [
                { sentAt: 78, text: first },
                { sentAt: secondAt, text: second },
              ],
            });
            for (let now = START_AT; now <= END_AT; now += 1) {
              const seen = log.filter((e) => e.at <= now);
              const { headline, promise, risk } = decide(seen, now, DEFAULT_TIMING);
              const orders = viewOrders(seen);
              const text = `${headline} ${promise} ${risk}`;
              const claimsNoSecond = /no second order/i.test(text) && orders.length > 1;
              const claimsMayPrint = text.includes('may start printing') && orders.every(isDead);
              if (claimsNoSecond || claimsMayPrint) broken.push(`${world.id} | ${first} | ${second}@${secondAt} | ${now}: ${text}`);
            }
          }
        }
      }
    }
    expect(broken.slice(0, 5)).toEqual([]);
  }, 60_000);
});
