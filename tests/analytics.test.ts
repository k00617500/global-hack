import { describe, expect, it } from 'vitest';
import { forecast } from '../src/analytics/forecast.ts';
import { resolution, separate } from '../src/analytics/inks.ts';
import { insight, sum } from '../src/analytics/insight.ts';
import { lay, plan, WASH, type Job } from '../src/analytics/schedule.ts';
import { stockPlan } from '../src/analytics/stock.ts';
import { chanceStarted, survival } from '../src/analytics/survival.ts';
import { random } from '../src/shop/seed.ts';

const NOW = new Date(2027, 0, 1, 12).getTime();

describe('sales forecast', () => {
  const week = [50, 90, 100, 110, 130, 150, 70];
  it('beats copying last week when there is noise on a weekly pattern', () => {
    const r = random(7);
    const f = forecast(Array.from({ length: 120 }, (_, i) => week[i % 7]! * (0.8 + r() * 0.4)))!;
    expect(f.model).toBe('Holt–Winters');
    expect(f.error).toBeLessThan(f.naiveError);
    expect(f.tested).toBe(28);
    f.next.forEach((d) => { expect(d.low).toBeLessThanOrEqual(d.mean); expect(d.high).toBeGreaterThanOrEqual(d.mean); });
  });
  it('continues a clean weekly pattern exactly', () => {
    const f = forecast(Array.from({ length: 84 }, (_, i) => week[i % 7]!))!;
    f.next.slice(0, 7).forEach((d, i) => expect(d.mean).toBeCloseTo(week[i]!, 5));
  });
  it('says nothing when there is too little history', () => expect(forecast([1, 2, 3])).toBeUndefined());
});

describe('press wait', () => {
  it('matches a Kaplan–Meier table worked out by hand', () => {
    const c = survival([{ wait: 1, started: true }, { wait: 2, started: false }, { wait: 3, started: true }, { wait: 4, started: true }]);
    expect(c.points).toEqual([{ at: 0, waiting: 1 }, { at: 1, waiting: 0.75 }, { at: 3, waiting: 0.375 }, { at: 4, waiting: 0 }]);
    expect(c.median).toBe(3);
    expect(chanceStarted(c, 2)).toBeCloseTo(0.25);
  });
});

describe('press plan', () => {
  const best = (jobs: readonly Job[], ink: string): number => {
    const all = (left: readonly Job[], done: readonly Job[]): number =>
      left.length ? Math.min(...left.map((j) => all(left.filter((x) => x !== j), [...done, j]))) : lay(done, ink).late * 10 + lay(done, ink).wash;
    return all(jobs, []);
  };
  it('is never worse than arrival order and stays close to the best possible', () => {
    const r = random(3);
    let found = 0;
    let ideal = 0;
    for (let round = 0; round < 40; round++) {
      const jobs = Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, minutes: 5 + Math.floor(r() * 40), due: 20 + Math.floor(r() * 260), ink: ['Teal', 'Red', 'Navy'][Math.floor(r() * 3)]! }));
      const { smart, fifo } = plan(jobs, 'Teal');
      const cost = (p: typeof smart) => p.late * 10 + p.wash;
      expect(cost(smart)).toBeLessThanOrEqual(cost(fifo));
      expect(smart.slots.map((s) => s.id).sort()).toEqual(jobs.map((j) => j.id));
      found += cost(smart);
      ideal += best(jobs, 'Teal');
    }
    expect(found / ideal).toBeLessThan(1.05);
  });
  it('charges one wash for each change of ink', () => {
    const job = (id: string, ink: string) => ({ id, ink, minutes: 10, due: 999 });
    expect(lay([job('a', 'Red'), job('b', 'Red'), job('c', 'Navy')], 'Navy').wash).toBe(2 * WASH);
  });
});

describe('stock', () => {
  it('reorders at expected use plus safety', () => {
    expect(stockPlan(100, Array<number>(30).fill(10), 4, 2)).toMatchObject({ perDay: 10, safety: 0, reorderAt: 40, daysLeft: 10, status: 'fine' });
    expect(stockPlan(40, Array<number>(30).fill(10), 4, 2).status).toBe('low');
  });
  it('copes with a material nobody used', () => expect(stockPlan(5, [], 4, 2)).toMatchObject({ daysLeft: Infinity, status: 'fine' }));
});

describe('ink separation', () => {
  const art = (colours: readonly (readonly number[])[]) => colours.flatMap((c) => Array.from({ length: 50 }, () => c).flat());
  it('finds the inks and ignores bare stock', () => {
    const s = separate(art([[255, 0, 0, 255], [0, 0, 255, 255], [255, 255, 255, 255], [0, 0, 0, 0]]));
    expect(s.inks.map((i) => i.hex).sort()).toEqual(['#0000ff', '#ff0000']);
    expect(s.coverage).toBe(0.5);
  });
  it('handles empty art', () => expect(separate([])).toEqual({ inks: [], coverage: 0 }));
  it('judges resolution by printed size', () => expect(resolution(3000, 10)).toEqual({ dpi: 300, verdict: 'sharp' }));
});

it('builds dashboards whose parts agree', () => {
  const data = insight(NOW);
  expect(data.days).toHaveLength(120);
  expect(sum(data.heat.flat())).toBe(data.sample);
  expect(sum(data.days.map((d) => d.orders))).toBe(data.sample);
  expect(sum(data.mix.map((m) => m.revenue))).toBeCloseTo(sum(data.days.slice(-30).map((d) => d.revenue)), 2);
  expect(data.forecast!.error).toBeLessThan(data.forecast!.naiveError);
});
