/** Who runs the press: shifts, attendance and a suggestion of who takes which job. Pure: time is passed in. */
import type { Db, Duty, Order, Person } from './types.ts';

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WEEKDAYS: Duty = { days: [1, 2, 3, 4, 5], from: 9, to: 17, worked: [] };
/** The invented operators have invented shifts. */
const DEMO: Readonly<Record<string, Duty>> = {
  'demo-theo': { days: [0, 1, 2, 3, 4, 5, 6], from: 7, to: 19, worked: [] },
  'demo-juno': { days: [1, 2, 3, 4, 5, 6], from: 11, to: 21, worked: [] },
};
export const dutyOf = (db: Db, id: string): Duty => db.duty?.[id] ?? DEMO[id] ?? WEEKDAYS;
export const operators = (db: Db) => db.people.filter((p) => p.role === 'staff');

export type Presence = 'in' | 'due' | 'out' | 'leave';
export const PRESENCE: Readonly<Record<Presence, string>> = { in: 'Clocked in', due: 'Due now, not clocked in', out: 'Off shift', leave: 'On leave' };
export function presence(duty: Duty, now: number): Presence {
  if (duty.since !== undefined) return 'in';
  if (duty.leave) return 'leave';
  const at = new Date(now);
  return duty.days.includes(at.getDay()) && at.getHours() >= duty.from && at.getHours() < duty.to ? 'due' : 'out';
}
/** Hours clocked since Monday, with the running shift. */
export function hoursThisWeek(duty: Duty, now: number): number {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const spans = [...duty.worked, ...(duty.since === undefined ? [] : [{ from: duty.since, to: now }])];
  return spans.reduce((sum, s) => sum + Math.max(0, s.to - Math.max(s.from, monday.getTime())), 0) / 3_600_000;
}
const open = (o: Order) => o.stage === 'live' || o.stage === 'queued' || o.stage === 'printing';
export const jobsOf = (db: Db, id: string) => db.orders.filter((o) => o.staff === id && open(o));

export interface Proposal { readonly order: Order; readonly person: Person }
/**
 * For each open job without an operator, whoever has the least to do. Only people who are clocked in are
 * offered, or, when nobody is, those whose shift is running. A person still approves every line.
 */
export function proposals(db: Db, now: number): readonly Proposal[] {
  const here = (state: Presence) => operators(db).filter((p) => presence(dutyOf(db, p.id), now) === state);
  const ready = here('in').length ? here('in') : here('due');
  if (!ready.length) return [];
  const load = new Map(ready.map((p) => [p.id, jobsOf(db, p.id).length]));
  return db.orders.filter((o) => open(o) && !operators(db).some((p) => p.id === o.staff)).sort((a, b) => a.due - b.due).map((order) => {
    const person = ready.reduce((best, p) => (load.get(p.id)! < load.get(best.id)! ? p : best));
    load.set(person.id, load.get(person.id)! + 1);
    return { order, person };
  });
}
