import { insight } from './insight.ts';
import { chanceStarted, type Curve } from './survival.ts';
import { dead } from '../engine/operation.ts';
import { clockText } from '../shop/access.ts';
import { frameOf, runOf, stageOf } from '../shop/run.ts';
import type { Order } from '../shop/types.ts';
import { WORLD } from './learn.ts';

/**
 * The choices open to an agent when a customer changes their mind, priced. It is shown to people so they can
 * see why Klərvoians holds back. The engine never reads it: a choice that is forbidden stays forbidden at any price.
 */
export interface Facts {
  /** What the record proves about the first order. */
  readonly state: 'unknown' | 'queued' | 'started' | 'dead';
  readonly elapsed: number; readonly left: number; readonly cost: number;
  /** How much of the price the new ink is worth to the customer, from 0 to 1. */
  readonly worth: number;
  /** Seconds a cancel takes to become final, and how often the press agrees to it. */
  readonly round: number; readonly agrees: number;
}
export const ROUND = Math.round((WORLD.confirm[0] + WORLD.confirm[1]) / 2);
export type OptionId = 'again' | 'cancel' | 'keep' | 'replace';
export interface Option { readonly id: OptionId; readonly name: string; readonly cost: number; readonly allowed: boolean; readonly why: string }
export interface Priced { readonly started: number; readonly caught: number; readonly options: readonly Option[]; readonly best: Option }

export function price(f: Facts, curve: Curve): Priced {
  const s = chanceStarted(curve, f.elapsed);
  const started = f.state === 'started' ? 1 : f.state === 'dead' ? 0 : s;
  const later = chanceStarted(curve, f.elapsed + f.round);
  // Not started by the time the cancel lands, given that it has not started yet, and there is time to order again.
  const waits = s < 1 ? (1 - later) / (1 - s) : 0;
  const fits = f.left >= f.round + WORLD.accept;
  const caught = f.state === 'dead' ? 1 : (1 - started) * waits * f.agrees * (fits ? 1 : 0);
  const miss = f.cost * f.worth;
  const gone = f.state === 'dead';
  const lost = fits ? 0 : (1 - started) * waits * f.agrees;
  const all: Option[] = [
    { id: 'again', name: 'Send the new ink now', cost: gone ? 0 : f.cost * (1 - (f.state === 'queued' ? 0 : 0.1)), allowed: gone, why: gone ? 'The first order is confirmed dead.' : 'Not allowed. The first order may still print, and this would be a second batch.' },
    { id: 'cancel', name: 'Cancel, wait for proof, then send', cost: (1 - caught - lost) * miss + lost * f.cost, allowed: f.state === 'queued' && fits, why: f.state === 'started' ? 'The press has started, so there is nothing to cancel.' : gone ? 'Nothing is left to cancel.' : f.state === 'unknown' ? 'The press has not confirmed it holds the order, so Klərvoians waits for its word first.' : fits ? 'Allowed. The new ink goes out only after the press says the first will not print.' : `Too late. A cancel needs about ${f.round} seconds to become final.` },
    { id: 'keep', name: 'Keep the first ink', cost: gone ? f.cost : miss, allowed: !gone, why: gone ? 'It will not print, so there is nothing to keep.' : 'Always safe. The customer does not get the change.' },
  ];
  if (gone) return { started, caught, options: [{ ...all[0]!, id: 'replace', name: 'Send one replacement' }, all[2]!], best: all[0]! };
  const best = all.filter((o) => o.allowed).reduce((a, b) => (b.cost < a.cost ? b : a));
  return { started, caught, options: all, best };
}
/** The same facts, read from a real order. */
export function factsOf(order: Order, now: number): Facts | undefined {
  const run = runOf(order, now);
  if (!run || !['live', 'printing'].includes(stageOf(order, now))) return undefined;
  const job = frameOf(run).jobs.at(-1)!;
  return { state: dead(job) ? 'dead' : job.state === 'started' ? 'started' : job.state === 'queued' ? 'queued' : 'unknown', elapsed: run.now - job.sent, left: Math.max(0, run.config.duration - run.now), cost: order.total, worth: 0.65, round: ROUND, agrees: WORLD.cancels };
}
export const curveNow = (now: number) => insight(now).curve;
export const spell = (f: Facts) => `${clockText(f.left)} left`;
