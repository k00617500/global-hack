/** One press, one wash between different inks. Order the jobs to cut lateness first, then washing. */
export interface Job { readonly id: string; readonly minutes: number; readonly due: number; readonly ink: string }
export interface Slot extends Job { readonly start: number; readonly end: number; readonly wash: number }
export const WASH = 12;

export function lay(jobs: readonly Job[], inkOn = ''): { readonly slots: readonly Slot[]; readonly late: number; readonly wash: number } {
  let at = 0;
  let ink = inkOn;
  let late = 0;
  let washed = 0;
  const slots = jobs.map((job) => {
    const wash = ink && ink !== job.ink ? WASH : 0;
    const start = at + wash;
    at = start + job.minutes;
    ink = job.ink;
    washed += wash;
    late += Math.max(0, at - job.due);
    return { ...job, start, end: at, wash };
  });
  return { slots, late, wash: washed };
}
const cost = (jobs: readonly Job[], ink: string) => {
  const plan = lay(jobs, ink);
  return plan.late * 10 + plan.wash;
};
export function plan(jobs: readonly Job[], inkOn = '') {
  const meanTime = jobs.reduce((s, j) => s + j.minutes, 0) / Math.max(1, jobs.length);
  const left = [...jobs];
  const order: Job[] = [];
  let at = 0;
  let ink = inkOn;
  // Apparent tardiness cost: short jobs close to their deadline that need no wash go first.
  while (left.length) {
    const score = (j: Job) => {
      const wash = ink && ink !== j.ink ? WASH : 0;
      return Math.exp(-Math.max(0, j.due - j.minutes - at) / (2 * meanTime) - wash / WASH / 2) / j.minutes;
    };
    const best = left.reduce((a, b) => (score(b) > score(a) ? b : a));
    left.splice(left.indexOf(best), 1);
    order.push(best);
    at += best.minutes + (ink && ink !== best.ink ? WASH : 0);
    ink = best.ink;
  }
  // Then try moving every job everywhere until nothing helps. Never worse than first come, first served.
  let current: Job[] = cost(jobs, inkOn) < cost(order, inkOn) ? [...jobs] : order;
  for (let pass = 0, better = true; better && pass < 20; pass++) {
    better = false;
    for (let i = 0; i < current.length; i++) for (let j = 0; j < current.length; j++) {
      if (i === j) continue;
      const trial = [...current];
      trial.splice(j, 0, trial.splice(i, 1)[0]!);
      if (cost(trial, inkOn) < cost(current, inkOn) - 1e-9) {
        current = trial;
        better = true;
      }
    }
  }
  return { smart: lay(current, inkOn), fifo: lay(jobs, inkOn) };
}
