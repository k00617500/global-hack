import { describe, expect, it } from 'vitest';
import { seed } from '../src/shop/seed.ts';
import { dutyOf, hoursThisWeek, operators, presence, proposals } from '../src/shop/team.ts';
import type { Db, Duty } from '../src/shop/types.ts';

const NOON = new Date(2027, 0, 5, 12, 0, 0).getTime(); // A Tuesday.
const duty: Duty = { days: [2], from: 9, to: 17, worked: [] };
const with_ = (db: Db, id: string, change: Partial<Duty>): Db => ({ ...db, duty: { ...db.duty, [id]: { ...dutyOf(db, id), ...change } } });
const unassigned = (db: Db): Db => ({ ...db, orders: db.orders.map(({ staff: _, ...o }) => o) });

describe('the press team', () => {
  it('reads presence from the shift, leave and the clock-in', () => {
    expect(presence(duty, NOON)).toBe('due');
    expect(presence({ ...duty, days: [3] }, NOON)).toBe('out');
    expect(presence({ ...duty, leave: true }, NOON)).toBe('leave');
    expect(presence({ ...duty, since: NOON - 1 }, NOON)).toBe('in');
  });
  it('counts only this week’s hours', () => {
    const lastWeek = { from: NOON - 9 * 86_400_000, to: NOON - 9 * 86_400_000 + 3_600_000 };
    expect(hoursThisWeek({ ...duty, since: NOON - 2 * 3_600_000, worked: [lastWeek] }, NOON)).toBeCloseTo(2);
  });
  it('offers open jobs to clocked-in people only, and shares them out', () => {
    const db = unassigned(seed(NOON));
    const one = operators(db)[0]!.id;
    const offered = proposals(with_(db, one, { since: NOON }), NOON);
    expect(offered.length).toBeGreaterThan(0);
    expect(offered.every((x) => x.person.id === one)).toBe(true);
    const both = operators(db).reduce((d, p) => with_(d, p.id, { since: NOON }), db);
    expect(new Set(proposals(both, NOON).map((x) => x.person.id)).size).toBe(Math.min(2, offered.length));
  });
  it('offers nothing when nobody is on shift', () => {
    const db = operators(seed(NOON)).reduce((d, p) => with_(d, p.id, { leave: true }), unassigned(seed(NOON)));
    expect(proposals(db, NOON)).toEqual([]);
  });
});

describe('operators who share a name', () => {
  it('are told apart by a staff ID that nobody else has', async () => {
    const { addOperator } = await import('../src/shop/store.ts');
    const first = addOperator('Sam Lee');
    const second = addOperator('Sam Lee');
    expect(second.code).not.toBe(first.code);
    expect(second.name).toBe(`Sam Lee (${second.code})`);
    expect(() => addOperator('Other', first.code)).toThrow('already');
  });
});

describe('the counter check', () => {
  it('keeps what was counted on the order and in its history', async () => {
    const { countCheck, current } = await import('../src/shop/store.ts');
    const order = current().orders[0]!;
    countCheck(order.id, order.quantity - 2, 'Ines');
    const after = current().orders.find((o) => o.id === order.id)!;
    expect(after.counted).toBe(order.quantity - 2);
    expect(after.notes.at(-1)!.text).toContain(`${order.quantity - 2} of ${order.quantity}`);
  });
});
