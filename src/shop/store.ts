import { useEffect, useState, useSyncExternalStore } from 'react';
import { validate, type Edit, type Envelope, type Input } from '../engine/operation.ts';
import { productOf, quote } from './catalog.ts';
import { frameOf, liveConfig, runOf, stageOf, type Press } from './run.ts';
import { seed } from './seed.ts';
import type { Db, Design, Order, Person, Shape, Stage } from './types.ts';

const KEY = 'latch.shop.v2';
const ME = 'latch.me';
const LISTS = ['people', 'orders', 'designs', 'stock', 'messages'] as const;

const isDb = (v: unknown): v is Db => {
  const d = v as Db | null;
  return !!d && d.version === 1 && Number.isFinite(d.next) && LISTS.every((k) => Array.isArray(d[k]));
};
function load(): Db {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (isDb(saved)) return saved;
  } catch { /* Blocked or damaged storage: start from the demo shop. */ }
  return seed(Date.now());
}
let db: Db | undefined;
let trouble = '';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
export const current = (): Db => (db ??= load());

const FULL = 'This browser is out of space, so that was not saved. Delete a design to make room, then try again.';
/**
 * Every change starts from what is on disk, because another tab may have written since. A change that
 * does not fit is dropped whole and said so: keeping it aside could later apply it to someone else's order.
 */
function mutate(change: (db: Db) => Db): boolean {
  let base = current();
  let disk = true;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (isDb(saved)) base = saved;
  } catch (e) { disk = e instanceof SyntaxError; /* Damaged: write a good copy. Blocked: this tab only. */ }
  const next = change(base);
  try {
    if (disk) localStorage.setItem(KEY, JSON.stringify(next));
    trouble = disk ? '' : 'This browser blocks storage, so everything here ends when the tab closes.';
    db = next;
  } catch {
    trouble = FULL;
    db = base;
  }
  emit();
  return trouble !== FULL;
}
const mustSave = (change: (db: Db) => Db) => { if (!mutate(change)) throw new Error(FULL); };
function subscribe(listener: () => void) {
  const other = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    db = undefined;
    listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', other);
  return () => { listeners.delete(listener); window.removeEventListener('storage', other); };
}
export const useDb = () => useSyncExternalStore(subscribe, current);
export const useTrouble = () => useSyncExternalStore(subscribe, () => trouble);

let clock = Date.now();
const clockFans = new Set<() => void>();
let timer: number | undefined;
const tick = () => { clock = Date.now(); clockFans.forEach((f) => f()); };
const watchClock = (f: () => void) => {
  clockFans.add(f);
  if (timer === undefined) { timer = window.setInterval(tick, 1000); if (Date.now() - clock > 1000) tick(); }
  return () => {
    clockFans.delete(f);
    if (!clockFans.size) { window.clearInterval(timer); timer = undefined; }
  };
};
/** One shared second hand, so every panel shows the same moment. */
export const useNow = () => useSyncExternalStore(watchClock, () => clock);

/** Who this tab is. Each tab has its own person, so one screen can be the customer and another the press. */
export function useMe() {
  const { people } = useDb();
  const [id, set] = useState(() => { try { return sessionStorage.getItem(ME) ?? ''; } catch { return ''; } });
  useEffect(() => { try { if (id) sessionStorage.setItem(ME, id); else sessionStorage.removeItem(ME); } catch { /* This tab only. */ } }, [id]);
  return [people.find((p) => p.id === id), set] as const;
}

const at = (order: Order, now: number) => Math.max(Math.floor((now - order.live!.sentAt) / 1000), order.live!.inputs.at(-1)?.at ?? 0);
const patch = (id: string, change: (o: Order) => Order) => mutate((d) => ({ ...d, orders: d.orders.map((o) => (o.id === id ? change(o) : o)) }));
const note = (o: Order, text: string): Order => ({ ...o, notes: [...o.notes, { at: Date.now(), text }] });

export function addPerson(p: Omit<Person, 'id' | 'tint'>): Person {
  const name = p.name.trim().slice(0, 32);
  if (!name) throw new Error('Enter a name.');
  if (['latch', 'walk-in', 'someone'].includes(name.toLowerCase()) || current().people.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new Error('That name is taken on this device.');
  const made: Person = { ...p, name, id: crypto.randomUUID(), tint: current().people.length % 12 };
  mustSave((d) => ({ ...d, people: [...d.people, made] }));
  return made;
}
export const updatePerson = (id: string, change: Partial<Person['prefs']>) =>
  mutate((d) => ({ ...d, people: d.people.map((p) => (p.id === id ? { ...p, prefs: { ...p.prefs, ...change } } : p)) }));

export interface Draft {
  readonly customer: string; readonly product: Shape; readonly label: string; readonly quantity: number; readonly ink: string;
  readonly alt: string; readonly due: number; readonly design?: string; readonly press: Press; readonly cancel: boolean; readonly review: boolean;
}
export function placeOrder(d: Draft): string {
  const now = Date.now();
  let id = '';
  mustSave((base) => {
    id = `LT-${base.next}`;
    const { total } = quote(productOf(d.product), d.quantity);
    const config = liveConfig({ label: d.label, ref: id, quantity: d.quantity, total, ink: d.ink, alt: d.alt, press: d.press, cancel: d.cancel, review: d.review, seed: id + now });
    const problem = validate(config);
    if (problem) throw new Error(problem);
    const order: Order = {
      id, customer: d.customer, product: d.product, label: d.label, quantity: d.quantity, ink: d.ink, total, paid: true, created: now, due: d.due,
      stage: 'live', ...(d.design ? { design: d.design } : {}), live: { config, sentAt: now, inputs: [] }, notes: [{ at: now, text: 'Order sent to the shop' }],
    };
    return { ...base, next: base.next + 1, orders: [order, ...base.orders] };
  });
  return id;
}
/** A counter sale is handed over in person, so there is no lost reply for Latch to recover. Every line is saved, or none. */
export function sell(lines: readonly { readonly shape: Shape; readonly quantity: number; readonly ink: string }[], cashier: string): readonly string[] {
  const now = Date.now();
  let ids: readonly string[] = [];
  mustSave((base) => {
    const sold = lines.map(({ shape, quantity, ink }, i): Order => {
      const p = productOf(shape);
      return { id: `LT-${base.next + i}`, customer: 'walk-in', product: shape, label: `Counter · ${p.name}`, quantity, ink, total: quote(p, quantity).total, paid: true, created: now,
        due: now + 6 * 3_600_000, stage: 'queued', notes: [{ at: now, text: `Sold at the counter by ${cashier}` }] };
    });
    ids = sold.map((o) => o.id);
    return { ...base, next: base.next + sold.length, orders: [...[...sold].reverse(), ...base.orders] };
  });
  return ids;
}
function input(id: string, data: Omit<Input, 'at'>): boolean {
  const now = Date.now();
  return patch(id, (o) => (o.live && o.stage === 'live' ? { ...o, live: { ...o.live, inputs: [...o.live.inputs, { at: at(o, now), ...data }] } } : o));
}
export const instruct = (id: string, edit: Edit) => input(id, { edit: { ...edit, text: edit.text.slice(0, 280) } });
export const approve = (id: string) => input(id, { approve: true });
/** What the press really did. `drop` means the shop did it but the reply never reached Latch. */
export function pressEvent(id: string, target: number, status: Envelope['status'], drop = false) {
  const now = Date.now();
  patch(id, (o) => {
    if (!o.live || o.stage !== 'live') return o;
    // Two reports in one second still happened one after the other.
    const last = o.live.inputs.findLast((i) => i.inject?.target === target)?.inject?.occurred ?? -1;
    const t = Math.max(at(o, now), last + 1);
    return { ...o, live: { ...o.live, inputs: [...o.live.inputs, { at: t, inject: { target, status, occurred: t, delivery: t, drop } }] } };
  });
}
/** The press repeats its last word. It happened when it happened; only the delivery is new. */
export function resend(id: string, target: number) {
  const now = Date.now();
  patch(id, (o) => {
    const last = o.live?.inputs.findLast((i) => i.inject?.target === target && i.inject.drop && !['ack', 'refused'].includes(i.inject.status))?.inject;
    if (!o.live || o.stage !== 'live' || !last) return o;
    const t = at(o, now);
    return { ...o, live: { ...o.live, inputs: [...o.live.inputs, { at: t, inject: { ...last, delivery: t, drop: false } }] } };
  });
}
export const assign = (id: string, staff: string, name: string) => patch(id, (o) => note({ ...o, staff }, `Assigned to ${name}`));

/** Artwork can change until the press takes the job. After that the paper is already moving. */
export const swapDesign = (id: string, design: string | undefined) => patch(id, (o) => {
  if (o.stage !== 'queued') return o;
  const { design: _, ...rest } = o;
  return note(design ? { ...rest, design } : rest, 'Artwork changed');
});

const STEP: Partial<Record<Stage, readonly [Stage, string]>> = {
  queued: ['printing', 'Press started'], printing: ['ready', 'Printed and checked'], ready: ['collected', 'Collected'],
};
export const nextStep = (stage: Stage) => STEP[stage]?.[0];
/** Moves a job along once, from the stage the person was looking at. Material leaves the shelf when it has really been used. */
export function advance(id: string, from: Stage) {
  const now = Date.now();
  mutate((d) => {
    const order = d.orders.find((o) => o.id === id);
    if (!order) return d;
    const stage = stageOf(order, now);
    const step = STEP[stage];
    if (!step || stage !== from) return d;
    const uses = step[0] === 'printing' || (order.live && step[0] === 'ready');
    const run = runOf(order, now);
    const ink = run ? frameOf(run).jobs.find((j) => j.state === 'started')?.artwork ?? order.ink : order.ink;
    const product = productOf(order.product);
    const used = Math.ceil(order.quantity / product.yield);
    return {
      ...d,
      orders: d.orders.map((o) => (o.id === id ? note({ ...o, stage: step[0], ink }, step[1]) : o)),
      stock: uses ? d.stock.map((s) => (s.id === product.stock ? { ...s, on: Math.max(0, s.on - used) } : s)) : d.stock,
    };
  });
}
export const restock = (id: string, amount: number) => mutate((d) => ({ ...d, stock: d.stock.map((s) => (s.id === id ? { ...s, on: Math.max(0, s.on + amount) } : s)) }));
export function say(thread: string, from: string, text: string) {
  const clean = text.trim().slice(0, 500);
  if (clean) mutate((d) => ({ ...d, messages: [...d.messages, { id: crypto.randomUUID(), thread, from, text: clean, at: Date.now() }].slice(-400) }));
}
export function saveDesign(design: Omit<Design, 'id' | 'at'>, replace?: string): string {
  const id = crypto.randomUUID();
  const now = Date.now();
  mustSave((d) => {
    // A job already sent or printed keeps the artwork it was made with. Only waiting jobs get the new one.
    const orders = replace ? d.orders.map((o) => (o.design === replace && o.stage === 'queued' ? { ...o, design: id } : o)) : d.orders;
    return { ...d, orders, designs: [{ ...design, id, at: now }, ...retire(d.designs, replace, orders)] };
  });
  return id;
}
/** Takes a design out of the gallery. The picture stays only while one of these orders still shows it. */
const retire = (designs: readonly Design[], id: string | undefined, orders: readonly Order[]) => designs
  .map((x) => (x.id === id ? { ...x, retired: true } : x)).filter((x) => !x.retired || orders.some((o) => o.design === x.id));
export const openWith = (orders: readonly Order[], design: string, now: number) => orders.filter((o) => o.design === design && !['collected', 'cancelled'].includes(stageOf(o, now)));
export function removeDesign(id: string) {
  const now = Date.now();
  mutate((d) => ({ ...d, designs: retire(d.designs, id, d.orders.filter((o) => o.design !== id || openWith([o], id, now).length)) }));
}
/** Resets what the invented people did. Orders, designs and order messages of real customer profiles are kept, unless `all` is asked for. */
export const resetShop = (all = false) => mutate((d) => {
  const fresh = seed(Date.now());
  const own = d.people.filter((p) => !p.demo);
  const people = [...fresh.people, ...own];
  if (all) return { ...fresh, people };
  const real = new Set(own.map((p) => p.id));
  const orders = d.orders.filter((o) => real.has(o.customer));
  const kept = new Set(orders.map((o) => o.id));
  return { ...fresh, people, next: Math.max(fresh.next, d.next), orders: [...orders, ...fresh.orders],
    designs: d.designs.filter((x) => real.has(x.owner)), messages: [...fresh.messages, ...d.messages.filter((m) => kept.has(m.thread))] };
});
