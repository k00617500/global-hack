import { readFrame, simulateLive, type Result } from '../engine/live.ts';
import { defaults, type Config, type Input, type Strategy } from '../engine/operation.ts';
import { random } from './seed.ts';
import type { Live, Order, Stage } from './types.ts';

/**
 * Nothing about a live order is stored except what people did and when. Every open tab replays those
 * facts through the same engine, so the customer, the shop and the press always see one version.
 */
export function replay(live: Live, now: number, strategy?: Strategy): Result {
  const end = live.config.duration + 130;
  const elapsed = Math.max(0, Math.floor((now - live.sentAt) / 1000));
  const last = live.inputs.at(-1)?.at ?? 0;
  const at = Math.max(elapsed, last);
  // A hand-run press only changes when someone acts, so a few wake-ups are enough.
  const ticks = live.config.provider === 'manual'
    ? [16, live.config.duration, at].filter((t) => t <= at)
    : [...Array.from({ length: Math.min(at, end) }, (_, i) => i + 1), at];
  const inputs: Input[] = [...live.inputs, ...ticks.map((t) => ({ at: t }))];
  return simulateLive(live.config, inputs.sort((a, b) => a.at - b.at), strategy);
}
const memo = new WeakMap<NonNullable<Order['live']>, Map<string, Result>>();
/** One replay per immutable live-order record per second, shared by every panel that asks. */
export function runOf(order: Order, now: number): Result | undefined {
  const live = order.live;
  if (!live) return undefined;
  const key = String(Math.floor((now - live.sentAt) / 1000));
  let byTime = memo.get(live);
  const hit = byTime?.get(key);
  if (hit) return hit;
  const run = replay(live, now);
  if (!byTime) { byTime = new Map(); memo.set(live, byTime); }
  byTime.set(key, run);
  return run;
}
export const frameOf = (run: Result) => readFrame(run, run.now);
export type FrameNow = ReturnType<typeof frameOf>;

/** What the record can prove. An unanswered order is never shown as queued or printing. */
export function stageOf(order: Order, now: number): Stage {
  if (order.stage !== 'live') return order.stage;
  const run = runOf(order, now);
  if (!run) return 'queued';
  const frame = frameOf(run);
  if (frame.jobs.some((j) => j.state === 'started')) return 'printing';
  const ended = frame.jobs.every((j) => j.state === 'cancelled' || j.state === 'rejected');
  return ended && (frame.intent.goal === 'stop' || run.now >= run.config.duration) ? 'cancelled' : 'live';
}
/** The artwork that is really on the press once it starts; until then, what was last ordered. */
export function inkNow(order: Order, now: number): string {
  const run = runOf(order, now);
  if (!run) return order.ink;
  const { jobs } = frameOf(run);
  return (jobs.find((j) => j.state === 'started') ?? jobs.at(-1))?.artwork ?? order.ink;
}

export type Press = 'auto' | 'staff';
export function liveConfig(o: { label: string; ref: string; quantity: number; total: number; ink: string; alt: string; press: Press; cancel: boolean; review: boolean; seed: string }): Config {
  const r = random([...o.seed].reduce((h, c) => (h * 33 + c.charCodeAt(0)) | 0, 5381));
  const roll = r();
  return {
    ...defaults, label: o.label.slice(0, 48), ref: o.ref, quantity: o.quantity, cost: o.total, initial: o.ink, alternative: o.alt,
    goal: 'keep', cancel: o.cancel, review: o.review, seed: o.seed, duration: o.press === 'staff' ? 600 : 240,
    start: new Date().toTimeString().slice(0, 5),
    provider: o.press === 'staff' ? 'manual' : roll < 0.6 ? 'queued' : roll < 0.8 ? 'started' : 'rejected',
    occurrence: 45 + Math.floor(r() * 40), delay: Math.floor(r() * 6), ack: 5, final: 16 + Math.floor(r() * 12),
    outcome: r() < 0.72 ? 'cancelled' : r() < 0.6 ? 'started' : 'refused', stale: r() < 0.4,
  };
}
/** When a live order's press reported the start, on this computer's clock. */
export function liveStart(order: Order, now: number) {
  const run = runOf(order, now);
  const job = run && frameOf(run).jobs.find((j) => j.state === 'started');
  return job ? order.live!.sentAt + (job.asOf ?? 0) * 1000 : undefined;
}
