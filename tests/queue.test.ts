import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guarded, margin, planEfficiency, punctual, replyTime } from '../src/analytics/kpis.ts';
import { benchReading, benchSchedule, benchStrategies } from '../src/analytics/bench.ts';
import { gate } from '../src/engine/gate.ts';
import { act, send } from '../src/shop/chat.ts';
import { productOf, quote } from '../src/shop/catalog.ts';
import { DONE, gateOf, nextAuto } from '../src/shop/plan.ts';
import { stageOf } from '../src/shop/run.ts';
import * as store from '../src/shop/store.ts';
import type { Db, Order } from '../src/shop/types.ts';

const NOW = new Date(2027, 0, 1, 12).getTime();
beforeEach(() => {
  const disk: Record<string, string> = {};
  let tail: Promise<unknown> = Promise.resolve();
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk[k] ?? null, setItem: (k: string, v: string) => { disk[k] = v; } });
  vi.stubGlobal('navigator', { locks: { request: (_: string, f: () => Promise<unknown>) => { const next = tail.then(f); tail = next.catch(() => {}); return next; } } });
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  store.resetShop(true);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const db = (): Db => store.current();
const order = (id: string) => db().orders.find((o) => o.id === id)!;
const queued = () => db().orders.find((o) => o.customer === 'demo-mara' && o.stage === 'queued')!;
const ask = (text: string, id = queued().id) => send(id, 'demo-mara', text);
const replies = (id: string) => db().messages.filter((m) => m.thread === id && m.from === 'latch').map((m) => m.text);
/** Empties the press, so the queue can move. */
const clearPress = () => { for (const o of db().orders) if (stageOf(o, Date.now()) === 'printing') store.advance(o.id, 'printing', 'test'); };

describe('may it print', () => {
  const facts = { short: 0, material: 'sheets' };
  it('puts an open question before everything, then a pause, stock and a busy press', () => {
    expect(gate({ ...facts, hold: 'question', short: 4, busy: 'X' }).code).toBe('QUESTION');
    expect(gate({ ...facts, hold: 'person', short: 4 }).code).toBe('HELD');
    expect(gate({ ...facts, short: 4, busy: 'X' })).toMatchObject({ verdict: 'pause', code: 'SHORT' });
    expect(gate({ ...facts, busy: 'X' })).toMatchObject({ verdict: 'wait', code: 'BUSY' });
    expect(gate(facts)).toMatchObject({ verdict: 'start', code: 'CLEAR' });
  });
});

describe('talking about a job that is still waiting', () => {
  it('changes the same record, so there is never a second order', () => {
    const { id } = queued();
    const before = db().orders.length;
    for (const [text, ink] of [['please switch it to navy', 'Navy'], ['Could we make it teal?', 'Teal'], ['change the colour to rose, thanks', 'Rose'], ['i’d like it in gold', 'Gold']] as const) {
      expect(ask(text, id), text).toBeNull();
      expect(order(id), text).toMatchObject({ ink, stage: 'queued' });
    }
    expect(db().orders).toHaveLength(before);
    expect(order(id).live).toBeUndefined();
  });
  it('pauses and asks when it is unsure, and does not take "go ahead" as the answer', () => {
    const { id, ink } = queued();
    for (const text of ['hmm navy or teal, switch it', 'do not switch to navy', 'switch to green']) {
      ask(text, id);
      expect(order(id), text).toMatchObject({ hold: 'question', ink });
    }
    ask('hold it', id);
    ask('ok go ahead', id);
    expect(order(id).hold).toBe('question');
    ask('keep the original', id);
    expect(order(id)).toMatchObject({ ink, stage: 'queued' });
    expect(order(id).hold).toBeUndefined();
  });
  it('pauses and goes on when told to', () => {
    const { id, ink } = queued();
    for (const text of ['hold it please', 'pause', 'don’t print it yet', 'hold on a second']) {
      ask(text, id);
      expect(order(id).hold, text).toBe('person');
      ask('ok go ahead', id);
      expect(order(id).hold, text).toBeUndefined();
    }
    expect(order(id).ink).toBe(ink);
    expect(replies(id).at(-1)).toContain('keeps its place');
  });
  it('asks before cancelling, and leaves ordinary talk and other people alone', () => {
    const { id } = queued();
    expect(ask('I want to cancel this order', id)).toMatchObject({ goal: 'stop' });
    expect(order(id)).toMatchObject({ stage: 'queued', hold: 'question' });
    expect(act(id, 'demo-mara', { text: 'yes', goal: 'stop' })).toBe(true);
    expect(order(id).stage).toBe('cancelled');
    const other = db().orders.find((o) => o.customer === 'demo-oskar' && o.stage === 'queued')!;
    send(other.id, 'demo-mara', 'switch to navy');
    expect(order(other.id)).toEqual(other);
  });
  it('changes nothing once the press has it', () => {
    clearPress();
    const { id, ink } = queued();
    store.advance(id, 'queued', 'Theo');
    expect(order(id).stage).toBe('printing');
    ask('switch to navy', id);
    expect(order(id).ink).toBe(ink);
    expect(store.change(id, { kind: 'ink', ink: 'Navy' })).toBe(false);
    expect(replies(id).at(-1)).toContain('print the job twice');
  });
});

describe('starting by itself', () => {
  const settled = () => { clearPress(); vi.setSystemTime(Date.now() + 120_000); };
  it('starts one clear job when the press is free, and no second one while it runs', () => {
    expect(store.autoStart()).toBeUndefined();
    settled();
    const first = store.autoStart()!;
    expect(order(first.id).stage).toBe('printing');
    vi.setSystemTime(Date.now() + 120_000);
    expect(store.autoStart()).toBeUndefined();
    expect(db().orders.filter((o) => stageOf(o, Date.now()) === 'printing')).toHaveLength(1);
  });
  it('blocks a direct start while another job is on the press', () => {
    settled();
    const first = store.autoStart()!;
    const next = db().orders.find((o) => o.id !== first.id && o.stage === 'queued')!;
    store.advance(next.id, 'queued', 'Theo');
    expect(order(next.id).stage).toBe('queued');
  });
  it('fails closed when a started reply is lost', () => {
    const id = store.placeOrder({ customer: 'demo-mara', product: 'poster', label: 'Lost start', quantity: 80, ink: 'Red', alt: 'Navy', due: NOW + 9e7, press: 'staff', cancel: true, review: false, allowTwin: true });
    store.pressEvent(id, 0, 'started', true);
    const next = db().orders.find((o) => o.id !== id && o.stage === 'queued')!;
    expect(gateOf(db(), next, Date.now()).code).toBe('BUSY');
    expect(store.autoStart()).toBeUndefined();
    expect(order(next.id).stage).toBe('queued');
  });
  it('passes over paused jobs, and nobody can start one', () => {
    settled();
    const next = nextAuto(db(), Date.now())!.order;
    store.change(next.id, { kind: 'pause', why: 'question' });
    expect(nextAuto(db(), Date.now())?.order.id).not.toBe(next.id);
    store.advance(next.id, 'queued', 'Theo');
    expect(order(next.id).stage).toBe('queued');
  });
  it('does not start anything it lacks material for', () => {
    settled();
    for (const s of db().stock) store.count(s.id, 0, 'Counted');
    expect(store.autoStart()).toBeUndefined();
  });
});

describe('stock', () => {
  it('has one open order per material, and adds what really arrived once', () => {
    const item = db().stock[0]!;
    const po = store.buy(item.id, 100, 'Ines');
    expect(() => store.buy(item.id, 50, 'Ines')).toThrow('still on its way');
    store.settle(po, 90);
    expect(db().stock[0]!.on).toBe(item.on + 90);
    expect(() => store.settle(po, 90)).toThrow('already closed');
    store.settle(store.buy(item.id, 50, 'Ines'), 0);
    expect(db().stock[0]!.on).toBe(item.on + 90);
  });
  it('writes a count in the book and refuses nonsense', () => {
    const { id } = db().stock[0]!;
    store.count(id, 12, 'Counted');
    expect(db().moves?.[0]).toMatchObject({ stock: id, left: 12, why: 'Counted' });
    for (const n of [-1, 1.5, Number.NaN, 100_000]) expect(() => store.count(id, n, 'x')).toThrow();
    for (const n of [0, -5, 2.5]) expect(() => store.buy(id, n, 'x')).toThrow('whole number');
  });
});

describe('products', () => {
  it('changes the price of new orders only', () => {
    const poster = productOf('poster');
    const old = db().orders.find((o) => o.product === 'poster')!;
    store.saveProduct({ ...poster, price: poster.price * 2 });
    expect(quote(productOf('poster'), 50).unit).toBeGreaterThan(quote(poster, 50).unit);
    expect(order(old.id)).toEqual(old);
  });
  it('refuses a bad product, a taken name and hiding the last one', () => {
    const p = productOf('mug');
    for (const bad of [{ name: ' ' }, { price: 0 }, { price: Number.NaN }, { min: 5, step: 2 }, { stock: 'nope' }, { name: 'POSTER' }]) expect(() => store.saveProduct({ ...p, ...bad }), JSON.stringify(bad)).toThrow();
    const { id: _, ...rest } = p;
    const id = store.saveProduct({ ...rest, name: 'Big mug' });
    expect(productOf(id).name).toBe('Big mug');
    const all = db().products!;
    for (const x of all.slice(1)) store.saveProduct({ ...x, hidden: true });
    expect(() => store.saveProduct({ ...all[0]!, hidden: true })).toThrow('at least one');
  });
  it('notices the same job sent twice', () => {
    const draft = { customer: 'demo-mara', product: 'poster', label: 'Twin', quantity: 80, ink: 'Red', alt: 'Navy', due: NOW + 9e7, press: 'staff', cancel: true, review: false, allowTwin: true } as const;
    expect(store.twinOf(db().orders, draft, NOW)).toBeUndefined();
    const id = store.placeOrder(draft);
    expect(() => store.placeOrder({ ...draft, allowTwin: false })).toThrow(/already open/);
    expect(store.twinOf(db().orders, draft, NOW)?.id).toBe(id);
    for (const other of [{ ink: 'Navy' }, { quantity: 90 }, { customer: 'demo-oskar' }]) expect(store.twinOf(db().orders, { ...draft, ...other }, NOW)).toBeUndefined();
    expect(store.twinOf(db().orders, draft, NOW + 2 * 86_400_000)).toBeUndefined();
  });
});

describe('figures', () => {
  it('measures efficiency, margin and punctuality from what was recorded', () => {
    expect(planEfficiency({ slots: [{ minutes: 30 }, { minutes: 60 }] as never, wash: 10 })).toBeCloseTo(0.9);
    expect(margin(10, 8, 2)).toBeCloseTo(0.6);
    expect(margin(0, 8, 2)).toBe(0);
    const done = (at: number, due: number) => ({ due, notes: [{ at, text: DONE }] }) as unknown as Order;
    expect(punctual([done(1, 2), done(3, 2), { due: 1, notes: [] } as unknown as Order])).toEqual({ done: 2, share: 0.5 });
    expect(punctual([]).share).toBeUndefined();
  });
  it('times the answer, and tells people from Klərvoians', () => {
    const o = queued();
    const m = (from: string, min: number) => ({ id: `${min}`, thread: o.id, from, text: 'x', at: NOW + min * 60_000 });
    expect(replyTime([m('demo-mara', 0), m('demo-ines', 10), m('demo-mara', 20), m('latch', 21)], db().orders)).toEqual({ people: 10, latch: 1, byLatch: 1, answered: 2 });
  });
  it('counts no double print for live orders with nothing printed', () => {
    store.placeOrder({ customer: 'demo-mara', product: 'poster', label: 'x', quantity: 80, ink: 'Red', alt: 'Navy', due: NOW + 9e7, press: 'staff', cancel: true, review: false, allowTwin: true });
    expect(guarded(db().orders.filter((o) => o.live), Date.now())).toMatchObject({ orders: 1, batches: 0, twice: 0 });
  });
});

describe('benchmarks', () => {
  it('never prints twice or misses a change that could be made, on shops it has not seen', () => {
    for (const seed of [7, 99, 2027]) {
      const [latch, blind] = ['Klərvoians', 'Blind retry'].map((n) => benchStrategies(60, seed).find((s) => s.strategy === n)!);
      expect(latch).toMatchObject({ twice: 0, missed: 0 });
      expect(blind!.twice).toBeGreaterThan(0);
    }
  });
  it('reads every test phrase as meant and never acts alone on a wrong reading', () => {
    const b = benchReading();
    expect(b.rows.filter((r) => !r.right)).toEqual([]);
    expect(b.wrong).toBe(0);
    expect(b.alone).toBeGreaterThan(13);
  });
  it('washes less than arrival order', () => {
    const b = benchSchedule(40, 7);
    expect(b.washSmart).toBeLessThan(b.washFifo);
    expect(b.lateSmart).toBeLessThan(b.lateFifo);
  });
});

describe('a pause the shop set', () => {
  it('survives the customer changing the ink or pressing resume', () => {
    const id = db().orders.find((o) => o.customer === 'demo-mara' && o.stage === 'queued' && !o.hold)!.id;
    store.change(id, { kind: 'pause', why: 'person' }, 'demo-theo');
    store.change(id, { kind: 'ink', ink: 'Navy' });
    expect(db().orders.find((o) => o.id === id)).toMatchObject({ ink: 'Navy', hold: 'person', heldBy: 'demo-theo' });
    expect(store.change(id, { kind: 'resume' }, 'demo-mara')).toBe(false);
    expect(store.change(id, { kind: 'resume' }, 'demo-juno')).toBe(true);
  });
});

describe('both sides pause', () => {
  it('each lifts only its own, with or without an open question', () => {
    for (const asked of [false, true]) {
      const id = db().orders.find((o) => o.customer === 'demo-mara' && o.stage === 'queued' && !o.hold)!.id;
      const order = () => db().orders.find((o) => o.id === id)!;
      store.change(id, { kind: 'pause', why: 'person' }, 'demo-theo');
      if (asked) store.change(id, { kind: 'pause', why: 'question' });
      store.change(id, { kind: 'pause', why: 'person' }, 'demo-mara');
      store.change(id, { kind: 'resume' }, 'demo-mara');
      expect(order()).toMatchObject({ hold: 'person', heldBy: 'demo-theo' });
      store.change(id, { kind: 'pause', why: 'person' }, 'demo-mara');
      store.change(id, { kind: 'resume' }, 'demo-theo');
      expect(order()).toMatchObject({ hold: 'person', heldBy: 'demo-mara' });
      expect(store.change(id, { kind: 'resume' }, 'demo-juno')).toBe(false);
      expect(store.change(id, { kind: 'resume' }, 'demo-mara')).toBe(true);
      expect(order().hold).toBeUndefined();
    }
  });
});
