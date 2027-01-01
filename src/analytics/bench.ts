import { simulateLive } from '../engine/live.ts';
import { defaults, strategies, type Config, type Input, type Intent, type Strategy } from '../engine/operation.ts';
import { PHRASES } from '../data/phrases.ts';
import { INK_NAMES } from '../shop/catalog.ts';
import { hear } from '../shop/chat.ts';
import { random } from '../shop/seed.ts';
import { plan, type Job } from './schedule.ts';

/** Every number here is measured by running the real rules against invented shops. The same seed gives the same result. */
export interface Score { readonly strategy: Strategy; readonly runs: number; readonly twice: number; readonly missed: number; readonly asked: number; readonly wasted: number; readonly clean: number }
const REPLIES: readonly Config['provider'][] = ['queued', 'queued', 'queued', 'started', 'rejected', 'silent'];
const ENDINGS: readonly Config['outcome'][] = ['cancelled', 'cancelled', 'started', 'refused', 'silent'];

export function benchStrategies(n: number, seed: number): readonly Score[] {
  const r = random(seed);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;
  const shops = Array.from({ length: n }, (_, i) => {
    const ack = 3 + Math.floor(r() * 20);
    const config: Config = { ...defaults, goal: 'keep', duration: 180, seed: `b${seed}-${i}`, provider: pick(REPLIES), outcome: pick(ENDINGS), occurrence: 8 + Math.floor(r() * 70),
      delay: Math.floor(r() * 30), ack, final: ack + 5 + Math.floor(r() * 50), stale: r() < 0.3, duplicate: r() < 0.2, timeout: r() < 0.3 };
    const asked = 5 + Math.floor(r() * 90);
    const inputs: Input[] = [...Array.from({ length: 104 }, (_, k) => ({ at: (k + 1) * 3 })), { at: asked, edit: { text: 'Navy please', goal: 'switch' as const, artwork: 'Navy' } }].sort((a, b) => a.at - b.at);
    return { config, inputs };
  });
  return strategies.map((strategy) => {
    const all = shops.map((s) => simulateLive(s.config, s.inputs, strategy).metrics);
    return {
      strategy, runs: n, twice: all.filter((m) => m.duplicates > 0).length, missed: all.filter((m) => m.missed).length, asked: all.reduce((s, m) => s + m.questions, 0),
      wasted: all.reduce((s, m) => s + m.duplicates * defaults.cost, 0),
      clean: all.filter((m) => m.started === 1 && m.preferred && !m.duplicates && !m.missed && !m.late).length,
    };
  });
}
export interface Read { readonly text: string; readonly want: string; readonly got: string; readonly right: boolean; readonly acted: boolean }
/** How well Klərvoians reads people. `wrong` is the one that matters: acting alone on something nobody meant. */
export function benchReading() {
  const config: Config = { ...defaults, goal: 'keep' };
  const last: Intent = { goal: 'keep', preferred: 'Red', cancel: true, revision: 1, text: '' };
  const rows: readonly Read[] = PHRASES.map(([text, goal, ink]) => {
    const h = hear(text, config, last);
    const got = h ? `${h.goal}${h.artwork ? ` ${h.artwork}` : ''}` : 'talk';
    const want = `${goal}${ink ? ` ${ink}` : ''}`;
    return { text, want, got, right: got === want, acted: !!h?.sure };
  });
  return { rows, right: rows.filter((x) => x.right).length, alone: rows.filter((x) => x.acted).length, wrong: rows.filter((x) => x.acted && !x.right).length };
}
export function benchSchedule(n: number, seed: number) {
  const r = random(seed);
  const total = { washSmart: 0, washFifo: 0, lateSmart: 0, lateFifo: 0, work: 0 };
  for (let i = 0; i < n; i++) {
    const jobs: Job[] = Array.from({ length: 5 + Math.floor(r() * 5) }, (_, k) => ({ id: `${k}`, minutes: 10 + Math.floor(r() * 50), due: 40 + Math.floor(r() * 420), ink: INK_NAMES[Math.floor(r() * 5)]! }));
    const { smart, fifo } = plan(jobs);
    total.washSmart += smart.wash; total.washFifo += fifo.wash; total.lateSmart += smart.late; total.lateFifo += fifo.late;
    total.work += jobs.reduce((s, j) => s + j.minutes, 0);
  }
  return { ...total, queues: n };
}
/** Share of press time spent printing. The rest is washing. */
export const efficiency = (work: number, wash: number) => (work + wash > 0 ? work / (work + wash) : 1);
