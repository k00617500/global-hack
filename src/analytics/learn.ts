import { random } from '../shop/seed.ts';

/**
 * Q-learning on a small model of the press, to answer one question: how late is too late to cancel the
 * first order and still get the new ink? It trains here in the browser, from a seed, in a moment.
 *
 * The learner may explore anything. The shield may not: an action that could print twice is removed before
 * the learner sees it. Both versions are trained, so what the shield is worth can be measured.
 */
export const STEP = 5;
const TIMES = 25; // 0 to 120 seconds left, in steps of five
/** queued: the press has it. asked: a cancel is out. dead: it is certain not to print. */
const PHASES = ['queued', 'asked', 'dead'] as const;
type Phase = (typeof PHASES)[number];
export const MOVES = ['wait', 'cancel', 'send'] as const;
export type Act = (typeof MOVES)[number];
/** What an ending is worth, as a share of the order's price. A second print costs a full price, and the trust with it. */
export const WORTH = { wanted: 1, first: 0.35, nothing: -1.5, twice: -10 } as const;
type Ending = keyof typeof WORTH;
export interface World { readonly start: number; readonly confirm: readonly [number, number]; readonly cancels: number; readonly accept: number }
/** Chance per step that a queued job starts, seconds until a cancel is final, how often it works, seconds a new order needs. */
export const WORLD: World = { start: 0.045, confirm: [16, 38], cancels: 0.8, accept: 5 };

const legal = (phase: Phase, shield: boolean): readonly Act[] => (shield ? { queued: ['wait', 'cancel'] as const, asked: ['wait'] as const, dead: ['wait', 'send'] as const }[phase] : phase === 'queued' ? MOVES : ['wait', 'send']);
const at = (left: number, phase: Phase, act: Act) => (Math.min(TIMES - 1, left) * PHASES.length + PHASES.indexOf(phase)) * MOVES.length + MOVES.indexOf(act);
type Table = Float64Array;
const best = (q: Table, left: number, phase: Phase, shield: boolean) => legal(phase, shield).reduce((a, b) => (q[at(left, phase, b)]! > q[at(left, phase, a)]! ? b : a));

interface Seen { readonly s: number; readonly next: number | undefined; readonly gain: number; readonly left: number; readonly phase: Phase }
/** Plays one change request from the moment it arrives until the queue closes. */
function play(w: World, r: () => number, from: number, pick: (left: number, phase: Phase) => Act, learn?: (x: Seen) => void): Ending {
  let phase: Phase = 'queued';
  let final = Infinity;
  let sent = false;
  let started = false;
  let works = false;
  for (let left = from; ; left--) {
    const act = pick(left, phase);
    const s = at(left, phase, act);
    if (act === 'cancel') { phase = 'asked'; final = left * STEP - (w.confirm[0] + r() * (w.confirm[1] - w.confirm[0])); works = r() < w.cancels; }
    if (act === 'send') sent = left * STEP >= w.accept;
    const over = act === 'send' || left === 0;
    if (phase !== 'dead' && !started && r() < w.start) started = true;
    if (!started && phase === 'asked' && works && left * STEP <= final) phase = 'dead';
    // Whatever is still queued when the book closes is printed.
    if (over || started || (phase === 'asked' && !works && left * STEP <= final)) {
      const first = phase !== 'dead';
      const end: Ending = first && sent ? 'twice' : first ? 'first' : sent ? 'wanted' : 'nothing';
      learn?.({ s, next: undefined, gain: WORTH[end], left, phase });
      return end;
    }
    learn?.({ s, next: left - 1, gain: 0, left, phase });
  }
}
function train(w: World, seed: number, shield: boolean, rounds: number) {
  const r = random(seed);
  const q: Table = new Float64Array(TIMES * PHASES.length * MOVES.length);
  const visits = new Float64Array(q.length);
  let twice = 0;
  for (let n = 0; n < rounds; n++) {
    const curious = Math.max(0.05, 1 - n / (rounds * 0.7));
    const end = play(w, r, 1 + Math.floor(r() * (TIMES - 1)), (left, phase) => {
      const open = legal(phase, shield);
      return r() < curious ? open[Math.floor(r() * open.length)]! : best(q, left, phase, shield);
    }, ({ s, next, gain, phase }) => {
      visits[s]!++;
      const ahead = next === undefined ? gain : Math.max(...legal(phase, shield).map((a) => q[at(next, phase, a)]!));
      q[s]! += (ahead - q[s]!) / Math.pow(visits[s]!, 0.7);
    });
    if (end === 'twice') twice++;
  }
  return { q, twice };
}
export interface Learned {
  /** Seconds left below which cancelling the first order is no longer worth it. */
  readonly threshold: number; readonly rounds: number;
  readonly shielded: Record<Ending, number>; readonly open: Record<Ending, number>;
  /** Double prints made while learning. With the shield there cannot be any. */
  readonly practice: { readonly shielded: number; readonly open: number };
  readonly values: readonly { readonly left: number; readonly cancel: number; readonly wait: number }[];
}
export function learn(seed = 7, rounds = 60_000, w: World = WORLD): Learned {
  const safe = train(w, seed, true, rounds);
  const free = train(w, seed, false, rounds);
  const exam = (q: Table, shield: boolean) => {
    const r = random(seed + 1);
    const all: Record<Ending, number> = { wanted: 0, first: 0, nothing: 0, twice: 0 };
    for (let n = 0; n < 2000; n++) all[play(w, r, 1 + Math.floor(r() * (TIMES - 1)), (left, phase) => best(q, left, phase, shield))]++;
    return all;
  };
  const values = Array.from({ length: TIMES }, (_, left) => ({ left: left * STEP, cancel: safe.q[at(left, 'queued', 'cancel')]!, wait: safe.q[at(left, 'queued', 'wait')]! }));
  // The latest moment from which cancelling stays the better choice all the way up.
  const late = values.findLast((v) => v.left > 0 && v.wait >= v.cancel && v.left < 90)?.left ?? 0;
  return { threshold: late + STEP, rounds, shielded: exam(safe.q, true), open: exam(free.q, false), practice: { shielded: safe.twice, open: free.twice }, values };
}
