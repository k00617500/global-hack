import { openRevision } from './revise.ts';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { cleanContact } from './contact.ts';
import { dutyOf } from './team.ts';
import { validate, type Edit, type Envelope, type Input } from '../engine/operation.ts';
import { productOf, quote, products, setProducts, SHOP, fit } from './catalog.ts';
import { DONE, gateOf, nextAuto, RESUMED } from './plan.ts';
import { frameOf, inkNow, liveConfig, runOf, stageOf, type Press } from './run.ts';
import { DAY, seed } from './seed.ts';
import type { Contact, Db, Design, Duty, Move, Order, Person, Product, ShopInfo, Stage, Stock } from './types.ts';

const KEY = 'latch.shop.v2';
const ME = 'latch.me';
const LISTS = ['people', 'orders', 'designs', 'stock', 'messages'] as const;
const LATER = ['products', 'purchases', 'moves'] as const;

const isDb = (v: unknown): v is Db => {
  const d = v as Db | null;
  return !!d && d.version === 1 && Number.isFinite(d.next) && LISTS.every((k) => Array.isArray(d[k])) && LATER.every((k) => d[k] === undefined || Array.isArray(d[k]))
    && d.people.every((p) => typeof p?.id === 'string' && typeof p.name === 'string' && typeof p.role === 'string' && !!p.prefs);
};
function load(): Db {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (isDb(saved)) return slim(saved);
  } catch { /* Blocked or damaged storage: start from the demo shop. */ }
  return seed(Date.now());
}
/** The studio kept its layers with each picture. Nothing reads them now, and they take up room. */
const slim = (d: Db): Db => (d.designs.some((x) => 'scene' in x) ? { ...d, designs: d.designs.map((x) => { const { scene: _, ...rest } = x as Design & { scene?: unknown }; return rest; }) } : d);
let db: Db | undefined;
let trouble = '';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
/** Prices and names come from the shop that is open, so both change together. */
const adopt = (next: Db): Db => { setProducts(next.products); return next; };
export const current = (): Db => (db ??= adopt(load()));

const FULL = 'This browser is out of space, so that was not saved. Reset the demo in Settings, or delete a profile, then try again.';
/**
 * Every change starts from what is on disk, because another tab may have written since. A change that
 * does not fit is dropped whole and said so: keeping it aside could later apply it to someone else's order.
 */
function mutate(change: (db: Db) => Db): boolean {
  let base = current();
  let disk = true;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (isDb(saved)) base = slim(saved);
  } catch (e) { disk = e instanceof SyntaxError; /* Damaged: write a good copy. Blocked: this tab only. */ }
  adopt(base);
  const next = change(base);
  try {
    if (disk) localStorage.setItem(KEY, JSON.stringify(next));
    trouble = disk ? '' : 'This browser blocks storage, so everything here ends when the tab closes.';
    db = next;
  } catch {
    trouble = FULL;
    db = base;
  }
  adopt(db);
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
  if (RESERVED.includes(name.toLowerCase()) || current().people.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new Error('That name is taken on this device.');
  const contact = cleanContact(p.contact);
  const made: Person = { name, role: p.role, prefs: p.prefs, ...(contact ? { contact } : {}), id: crypto.randomUUID(), tint: current().people.length % 12 };
  mustSave((d) => ({ ...d, people: [...d.people, made] }));
  return made;
}
/** A new press operator. The staff ID is theirs alone; a shared name carries it so nobody is mistaken. */
export function addOperator(raw: string, wanted = ''): Person {
  const taken = new Set(current().people.map((p) => p.code).filter(Boolean));
  let code = wanted.trim().toUpperCase().slice(0, 12);
  if (code && taken.has(code)) throw new Error(`${code} is already someone’s staff ID.`);
  for (let n = 1; !code; n++) if (!taken.has(`OP-${n}`)) code = `OP-${n}`;
  const name = raw.trim().slice(0, 32);
  if (!name) throw new Error('Enter a name.');
  const shared = current().people.some((p) => p.name.toLowerCase() === name.toLowerCase());
  const made = addPerson({ name: shared ? `${name.slice(0, 32 - code.length - 3)} (${code})` : name, role: 'staff', prefs: { focus: 'press', pace: 'ask', ai: false } });
  mustSave((d) => ({ ...d, people: d.people.map((p) => (p.id === made.id ? { ...p, code } : p)) }));
  return { ...made, code };
}
export const updatePerson = (id: string, change: Partial<Person['prefs']>) =>
  mutate((d) => ({ ...d, people: d.people.map((p) => (p.id === id ? { ...p, prefs: { ...p.prefs, ...change } } : p)) }));
export const saveContact = (id: string, value: Contact) =>
  mutate((d) => ({ ...d, people: d.people.map((p) => (p.id === id ? { ...p, contact: cleanContact(value) ?? {} } : p)) }));
const RESERVED = ['latch', 'klərvoians', 'klervoians', 'walk-in', 'someone'];
export function renamePerson(id: string, raw: string, tint: number) {
  const name = raw.trim().slice(0, 32);
  if (!name) throw new Error('Enter a name.');
  mustSave((d) => {
    if (RESERVED.includes(name.toLowerCase()) || d.people.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) throw new Error('That name is taken on this device.');
    return { ...d, people: d.people.map((p) => (p.id === id ? { ...p, name, tint } : p)) };
  });
}
/** Removes a profile. Orders stay in the shop's books without a name. */
export const removePerson = (id: string) => mutate((d) => ({ ...d, people: d.people.filter((p) => p.id !== id || p.demo), duty: Object.fromEntries(Object.entries(d.duty ?? {}).filter(([k]) => k !== id || d.people.some((p) => p.id === id && p.demo))), designs: d.designs.filter((x) => x.owner !== id || d.orders.some((o) => o.design === x.id)) }));

export interface Draft {
  readonly customer: string; readonly product: string; readonly label: string; readonly quantity: number; readonly ink: string;
  readonly alt: string; readonly due: number; readonly design?: string; readonly press: Press; readonly cancel: boolean; readonly review: boolean;
  /** Only the explicit “Print both” action may bypass the duplicate check. */
  readonly allowTwin?: boolean;
}
/** An open order that matches this one. Sending the same job twice is a double print too. */
/** "Lanyard" and "lanyards" are one item when looking for a second order of it. */
const itemKey = (product: string) => product.toLowerCase().replace(/s$/, '');
export const twinOf = (orders: readonly Order[], d: Pick<Draft, 'customer' | 'product' | 'quantity' | 'ink' | 'design'>, now: number) => orders.find((o) => o.customer === d.customer && itemKey(o.product) === itemKey(d.product)
  && o.quantity === d.quantity && inkNow(o, now) === d.ink && o.design === d.design && now - o.created < DAY && ['live', 'queued', 'printing'].includes(stageOf(o, now)));
export function placeOrder(d: Draft): string {
  const now = Date.now();
  let id = '';
  mustSave((base) => {
    const twin = twinOf(base.orders, d, now);
    if (twin && !d.allowTwin) throw new Error(`${twin.id} is already open with the same product, amount, ink and artwork. Open it instead of sending a second run.`);
    id = `LT-${base.next}`;
    const { total, unit, setup, off } = quote(productOf(d.product), d.quantity);
    const config = liveConfig({ label: d.label, ref: id, quantity: d.quantity, total, ink: d.ink, alt: d.alt, press: d.press, cancel: d.cancel, review: d.review, seed: id + now });
    const problem = validate(config);
    if (problem) throw new Error(problem);
    const order: Order = {
      id, customer: d.customer, product: d.product, label: d.label, quantity: d.quantity, ink: d.ink, total, terms: { unit, setup, off }, paid: true, created: now, due: d.due,
      stage: 'live', ...(d.design ? { design: d.design } : {}), live: { config, sentAt: now, inputs: [] }, notes: [{ at: now, text: 'Order sent to the shop' }],
    };
    return { ...base, next: base.next + 1, orders: [order, ...base.orders] };
  });
  return id;
}
type SaleLine = { readonly quantity: number; readonly ink: string } & ({ readonly product: string; readonly shape?: string } | { readonly shape: string; readonly product?: string });
/** A counter sale is handed over in person, so there is no lost reply for Klərvoians to recover. Every line is saved, or none. */
export function sell(lines: readonly SaleLine[], cashier: string): readonly string[] {
  const now = Date.now();
  let ids: readonly string[] = [];
  mustSave((base) => {
    const sold = lines.map((line, i): Order => {
      const product = line.product ?? line.shape;
      if (!product) throw new Error('Choose a product.');
      const { quantity, ink } = line;
      const p = productOf(product);
      const { total, unit, setup, off } = quote(p, quantity);
      return { id: `LT-${base.next + i}`, customer: 'walk-in', product, label: `Counter · ${p.name}`, quantity, ink, total, terms: { unit, setup, off }, paid: true, created: now,
        due: now + 6 * 3_600_000, stage: 'queued', notes: [{ at: now, text: `Sold at the counter by ${cashier}` }] };
    });
    ids = sold.map((o) => o.id);
    return { ...base, next: base.next + sold.length, orders: [...[...sold].reverse(), ...base.orders] };
  });
  return ids;
}
const TEST_LABEL = 'Test poster run';
export const isTest = (o: Order) => o.label === TEST_LABEL && o.customer === 'demo-mara' && !o.live;
/** The landing page's walk-through order. It is an ordinary waiting job: no lost reply is simulated, so a person starts the press. */
export function sendTestOrder() {
  const now = Date.now();
  mustSave((base) => {
    if (base.orders.some((o) => isTest(o) && ['queued', 'printing', 'ready'].includes(o.stage))) return base;
    const { total, unit, setup, off } = quote(productOf('poster'), 20);
    const order: Order = { id: `LT-${base.next}`, customer: 'demo-mara', product: 'poster', label: TEST_LABEL, quantity: 20, ink: 'Coral', total, terms: { unit, setup, off }, paid: true, created: now,
      due: now + 6 * 3_600_000, stage: 'queued', notes: [{ at: now, text: 'Order sent to the shop' }] };
    return { ...base, next: base.next + 1, orders: [order, ...base.orders] };
  });
}
function input(id: string, data: Omit<Input, 'at'>): boolean {
  const now = Date.now();
  return patch(id, (o) => (o.live && o.stage === 'live' ? { ...o, live: { ...o.live, inputs: [...o.live.inputs, { at: at(o, now), ...data }] } } : o));
}
export const instruct = (id: string, edit: Edit) => input(id, { edit: { ...edit, text: edit.text.slice(0, 280) } });
export const approve = (id: string) => input(id, { approve: true });
/** What the press really did. `drop` means the shop did it but the reply never reached Klərvoians. */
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

export const saveDuty = (id: string, change: Partial<Duty>) => mutate((d) => {
  const next = { ...dutyOf(d, id), ...change };
  // Going on leave ends a running shift, so nobody on leave is offered a job.
  const { since, ...out } = next;
  return { ...d, duty: { ...d.duty, [id]: change.leave && since !== undefined ? { ...out, worked: [...next.worked, { from: since, to: Date.now() }].slice(-60) } : next } };
});
export const clockIn = (id: string) => mutate((d) => (dutyOf(d, id).since !== undefined || dutyOf(d, id).leave ? d : { ...d, duty: { ...d.duty, [id]: { ...dutyOf(d, id), since: Date.now() } } }));
export const clockOut = (id: string) => mutate((d) => {
  const { since, ...duty } = dutyOf(d, id);
  return since === undefined ? d : { ...d, duty: { ...d.duty, [id]: { ...duty, worked: [...duty.worked, { from: since, to: Date.now() }].slice(-60) } } };
});
/** Takes an operator off the team. Their open jobs go back to nobody, so they can be given to someone else. */
export const removeOperator = (id: string) => mutate((d) => {
  if (!d.people.some((p) => p.id === id && p.role === 'staff' && !p.demo)) return d;
  const { [id]: _, ...duty } = d.duty ?? {};
  return {
    ...d, duty, people: d.people.filter((p) => p.id !== id),
    orders: d.orders.map((o) => { if (o.staff !== id || !['live', 'queued', 'printing'].includes(o.stage)) return o; const { staff: __, ...rest } = o; return note(rest, 'Operator left the team'); }),
  };
});

/** Artwork can change until the press takes the job. After that the paper is already moving. */
export const swapDesign = (id: string, design: string | undefined): boolean => {
  // The copy on disk decides: another tab may have started the press since this one last looked.
  let changed = false;
  const saved = current().orders.some((o) => o.id === id) && patch(id, (o) => {
    if (o.stage !== 'queued') return o;
    changed = true;
    // A countdown that was running for the old picture stops.
    const { design: _, ...rest } = unarm(o);
    return note(design ? { ...rest, design } : rest, 'Artwork changed');
  });
  return saved && changed;
};

const STEP: Partial<Record<Stage, readonly [Stage, string]>> = {
  queued: ['printing', 'Press started'], printing: ['ready', DONE], ready: ['collected', 'Collected'],
};
export const nextStep = (stage: Stage) => STEP[stage]?.[0];
/** Moves a job along once, from the stage the person was looking at. Material leaves the shelf when it has really been used. */
/** What the counter found in the box. Kept on the order, right or wrong, so the history shows it. */
export function countCheck(id: string, counted: number, by: string) {
  mustSave((d) => ({ ...d, orders: d.orders.map((o) => (o.id === id ? note({ ...o, counted }, `Quantity check: ${counted} of ${o.quantity} by ${by}`) : o)) }));
}
export function advance(id: string, from: Stage, by = '') {
  const now = Date.now();
  mutate((d) => stepped(d, id, from, by, now));
}
function stepped(d: Db, id: string, from: Stage, by: string, now: number): Db {
    const order = d.orders.find((o) => o.id === id);
    if (!order) return d;
    const stage = stageOf(order, now);
    const step = STEP[stage];
    if (!step || stage !== from) return d;
    // Only a clear gate can start the press. Paused, busy and uncertain states are all no-ops.
    if (stage === 'queued' && gateOf(d, order, now).verdict !== 'start') return d;
    const uses = step[0] === 'printing' || (order.live && step[0] === 'ready');
    const run = runOf(order, now);
    const ink = run ? frameOf(run).jobs.find((j) => j.state === 'started')?.artwork ?? order.ink : order.ink;
    const product = productOf(order.product);
    const used = Math.ceil(order.quantity / product.yield);
    // A finished job sends its invoice into the order's chat, once. A counter sale is paid in person.
    const bill = step[1] === DONE && order.customer !== 'walk-in' && !d.messages.some((m) => m.invoice === id);
    return {
      ...d,
      ...(bill ? { messages: [...d.messages, { id: crypto.randomUUID(), thread: id, from: 'latch', text: `Printed and checked. Your invoice INV-${id.slice(3)} is attached.`, at: now, invoice: id }].slice(-400) } : {}),
      orders: d.orders.map((o) => (o.id === id ? note({ ...unarm(o), stage: step[0], ink }, by ? `${step[1]} by ${by}` : step[1]) : o)),
      ...(uses ? shelve(d, product.stock, -used, `${order.label}, ${id}`) : {}),
    };
}
/** Klərvoians starts the next clear job by itself once the press has been free for a moment. Returns what it started. */
export function autoStart(): Order | undefined {
  const now = Date.now();
  let started: Order | undefined;
  mutate((d) => {
    // Decided again from what is saved at this moment: a message in another tab may have paused it.
    const due = nextAuto(d, now);
    if (!due || due.inSeconds > 0) return d;
    const next = stepped(d, due.order.id, 'queued', due.by ?? 'Klərvoians', now);
    started = next === d ? undefined : due.order;
    return next;
  });
  return started;
}
/** Someone pressed Start. Nothing moves for a few seconds, so a message that is already on its way can still stop it. */
export function arm(id: string, by: string): boolean {
  const now = Date.now();
  let done = false;
  const saved = mutate((d) => {
    const o = d.orders.find((x) => x.id === id);
    done = !!o && stageOf(o, now) === 'queued' && gateOf(d, o, now).verdict === 'start';
    return done ? { ...d, orders: d.orders.map((x) => (x.id === id ? note({ ...x, armed: { at: now, by } }, `Start pressed by ${by}`) : x)) } : d;
  });
  return saved && done;
}
export const disarm = (id: string, by: string) => patch(id, (o) => (o.armed && o.stage === 'queued' ? note(unarm(o), `Start called off by ${by}`) : o));
const unarm = ({ armed: _, ...rest }: Order): Order => rest;
/** Keeps what the customer asked once the press had the job, so a person at the press has to answer it. */
export const askPress = (id: string, late: Omit<NonNullable<Order['late']>, 'at' | 'answer'>) => patch(id, (o) => (stageOf(o, Date.now()) === 'printing' ? { ...o, late: { ...late, at: Date.now() } } : o));
/**
 * The press answers a late request. "Running" settles it. "Recalled" means a person looked and no paper has moved:
 * the same record goes back to the queue, paused, and its material goes back on the shelf. It is never a second order.
 */
export function answerLate(id: string, moved: boolean, by: string): boolean {
  let done = false;
  const saved = mutate((d) => {
    done = false;
    const o = d.orders.find((x) => x.id === id);
    if (!o?.late || o.late.answer || stageOf(o, Date.now()) !== 'printing') return d;
    // A live order starts on the press's own report, which stays true whatever anyone says later.
    if (!moved && o.stage !== 'printing') return d;
    done = true;
    const late = { ...o.late, answer: moved ? 'running' as const : 'recalled' as const };
    if (moved) return { ...d, orders: d.orders.map((x) => (x === o ? note({ ...o, late }, `${by} confirmed the run has started`) : x)) };
    const product = productOf(o.product);
    return { ...d, orders: d.orders.map((x) => (x === o ? note({ ...o, late, stage: 'queued', hold: 'question' }, `${by} confirmed no paper moved, so it went back to the queue`) : x)),
      ...shelve(d, product.stock, Math.ceil(o.quantity / product.yield), `${o.label} recalled, ${id}`) };
  });
  return saved && done;
}

export type Change = { readonly kind: 'ink'; readonly ink: string } | { readonly kind: 'quantity'; readonly quantity: number; readonly from: number } | { readonly kind: 'settled' } | { readonly kind: 'pause'; readonly why: 'question' | 'person' } | { readonly kind: 'resume' } | { readonly kind: 'cancel' };
/** Lifts a question or the person's own pause. A pause somebody else set comes back once the question is settled. */
const release = ({ hold, heldBy, also: _, ...rest }: Order, by: string): Order => (hold === 'question' && heldBy && heldBy !== by ? { ...rest, hold: 'person', heldBy } : rest);
const mayLift = (o: Order, by: string) => (o.hold === 'question' ? by === o.customer : by === o.customer ? !o.heldBy || o.heldBy === by || !!o.also : o.heldBy !== o.customer);
/** Records who has paused it, without letting one side's pause replace the other's. */
const heldAlso = (o: Order, who: string): Order => (!o.heldBy || o.heldBy === who ? { ...o, heldBy: who }
  : who === o.customer ? { ...o, also: true } : o.heldBy === o.customer ? { ...o, heldBy: who, also: true } : o);
function lifted(o: Order, by: string): Order {
  if (!o.also || o.hold !== 'person') return note(release(o, by), RESUMED);
  // Both had paused it: lifting one side leaves the other's in place.
  if (by === o.customer) { const { also: _, ...shops } = o; return shops; }
  return note({ ...release(o, by), hold: 'person', heldBy: o.customer }, 'The shop lifted its pause');
}
/**
 * Changes a job that is still waiting. It is one record with one batch, so changing it can never add a
 * second print. The stage is checked against what is saved at that moment: once the press has it, nothing happens.
 */
export function change(id: string, c: Change, by?: string): boolean {
  let done = false;
  const saved = mutate((d) => {
    done = false;
    return { ...d, orders: d.orders.map((o) => {
      if (o.id !== id || o.stage !== 'queued') return o;
      const who = by ?? (c.kind === 'resume' ? '' : o.customer);
      // Only the customer decides what is printed. Only they can answer a question that was put to them.
      if ((c.kind === 'ink' || c.kind === 'cancel' || c.kind === 'quantity') && who !== o.customer) return o;
      if (c.kind === 'resume' && o.hold && !mayLift(o, who)) return o;
      // A paid order keeps its size, and the figure must be one the shop sells and still the one that was shown.
      if (c.kind === 'quantity' && (o.paid || o.quantity !== c.from || fit(productOf(o.product), c.quantity) !== c.quantity)) return o;
      // Answers a question only: a pause somebody set by hand stays theirs.
      if (c.kind === 'settled') {
        if (o.hold !== 'question' || who !== o.customer || openRevision(o, d.messages)) return o;
        done = true;
        const { hold: _h, ...free } = o;
        return o.heldBy ? { ...o, hold: 'person' as const } : free;
      }
      // While a follow-up is unanswered, nothing else may let the job go.
      const unanswered = openRevision(o, d.messages) !== null;
      if (c.kind === 'resume' && o.hold === 'question' && unanswered) return o;
      done = true;
      o = unarm(o);
      if (c.kind === 'quantity') {
        // The same single order at a new size: price and terms are quoted again, and any hold stays.
        const terms = quote(productOf(o.product), c.quantity);
        return note({ ...o, quantity: c.quantity, total: terms.total, terms }, `Quantity changed from ${o.quantity} to ${c.quantity}`);
      }
      // A new ink answers a question or the customer's own pause, never one the shop set.
      const { also: _, ...shops } = o;
      if (c.kind === 'ink') return note({ ...(o.hold === 'person' && o.heldBy && o.heldBy !== who ? shops : unanswered && o.hold === 'question' ? o : release(o, who)), ink: c.ink }, `Ink changed from ${o.ink} to ${c.ink}`);
      // An open question outlasts an ordinary pause: resuming must still answer it.
      if (c.kind === 'pause' && c.why === 'question') return o.hold === 'question' ? o : note({ ...o, hold: 'question' }, 'Paused by Klərvoians until the customer answers');
      if (c.kind === 'pause') return o.hold ? heldAlso(o, who) : note({ ...o, hold: 'person', heldBy: who }, 'Paused');
      if (c.kind === 'resume') return o.hold ? lifted(o, who) : o;
      return note({ ...release(o, o.heldBy ?? who), stage: 'cancelled' }, 'Cancelled before printing');
    }) };
  });
  return saved && done;
}

/** Puts material on a shelf or takes it off, and writes the line in the stock book. */
function shelve(d: Db, id: string, change: number, why: string): Pick<Db, 'stock' | 'moves'> {
  const item = d.stock.find((s) => s.id === id);
  if (!item) return { stock: d.stock, moves: d.moves ?? [] };
  const left = Math.max(0, item.on + change);
  const line: Move = { at: Date.now(), stock: id, change: left - item.on, left, why };
  return { stock: d.stock.map((s) => (s === item ? { ...s, on: left } : s)), moves: [line, ...(d.moves ?? [])].slice(0, 300) };
}
const whole = (n: number, what: string, max = 99_999) => { if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(`${what} must be a whole number from 1 to ${max}.`); return n; };
/** One open order per material, for the same reason Klərvoians prints once: the first may still arrive. */
export function buy(id: string, amount: number, by: string): string {
  whole(amount, 'The amount');
  let made = '';
  mustSave((d) => {
    const item = d.stock.find((s) => s.id === id);
    if (!item) throw new Error('That material is gone.');
    const open = d.purchases?.find((p) => p.stock === id && p.state === 'sent');
    if (open) throw new Error(`${open.id} for ${item.name.toLowerCase()} is still on its way. Receive or cancel it first.`);
    made = `PO-${101 + (d.purchases?.length ?? 0)}`;
    const now = Date.now();
    return { ...d, purchases: [{ id: made, stock: id, amount, cost: Math.round(amount * item.cost * 100) / 100, at: now, eta: now + item.lead * DAY, by, state: 'sent' as const }, ...(d.purchases ?? [])] };
  });
  return made;
}
/** Closes an order to a supplier once. What arrived may differ from what was ordered. */
export const settle = (id: string, arrived: number) => mustSave((d) => {
  const p = d.purchases?.find((x) => x.id === id);
  if (!p || p.state !== 'sent') throw new Error('That order is already closed.');
  const purchases = d.purchases!.map((x) => (x === p ? { ...x, state: arrived > 0 ? 'received' as const : 'cancelled' as const } : x));
  return { ...d, purchases, ...(arrived > 0 ? shelve(d, p.stock, whole(arrived, 'The amount'), `Delivery ${id}`) : {}) };
});
export const count = (id: string, on: number, why: string) => mustSave((d) => {
  if (!Number.isInteger(on) || on < 0 || on > 99_999) throw new Error('Enter a whole number up to 99999.');
  return { ...d, ...shelve(d, id, on - (d.stock.find((s) => s.id === id)?.on ?? 0), why) };
});
/** Compatibility with the deployed counter UI: add stock without creating a supplier order. */
export const restock = (id: string, amount: number) => mutate((d) => ({ ...d, ...shelve(d, id, amount, `Restocked ${id}`) }));
export function saveStock(item: Omit<Stock, 'on' | 'id'> & { readonly id?: string | undefined }) {
  const name = item.name.trim().slice(0, 32);
  const unit = item.unit.trim().slice(0, 12);
  if (!name || !unit) throw new Error('Enter a name and a unit.');
  if (!(item.cost > 0 && item.cost <= 10_000)) throw new Error('Enter a cost above zero.');
  whole(item.lead, 'Delivery days', 120);
  const { id, ...rest } = item;
  const clean = { ...rest, name, unit, supplier: (item.supplier ?? '').trim().slice(0, 40) };
  mustSave((d) => ({ ...d, stock: id ? d.stock.map((s) => (s.id === id ? { ...s, ...clean } : s)) : [...d.stock, { ...clean, id: `m-${crypto.randomUUID().slice(0, 8)}`, on: 0 }] }));
}

/** Checks a product and saves it. New ones get their own number; the rest keep theirs. */
export function saveProduct(p: Omit<Product, 'id'> & { readonly id?: string | undefined }): string {
  const name = p.name.trim().slice(0, 24);
  if (!name) throw new Error('Enter a name.');
  const between = (v: number, low: number, high: number, what: string) => { if (!(v >= low && v <= high)) throw new Error(`${what} must be between ${low} and ${high}.`); };
  between(p.price, 0.05, 5000, 'The price'); between(p.setup, 0, 1000, 'The setup fee'); between(p.pace, 1, 2000, 'Press minutes');
  between(p.inches, 1, 200, 'Print width'); between(p.yield, 1, 100, 'Pieces per unit');
  whole(p.min, 'The smallest order', 1000); whole(p.step, 'The step', 500);
  if (p.min % p.step) throw new Error('The smallest order has to be a multiple of the step.');
  const id = p.id ?? `p-${crypto.randomUUID().slice(0, 8)}`;
  const clean: Product = { ...p, id, name, note: p.note.trim().slice(0, 60), price: Math.round(p.price * 100) / 100, setup: Math.round(p.setup * 100) / 100 };
  mustSave((d) => {
    const list = d.products ?? products();
    if (list.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) throw new Error('Another product has that name.');
    if (clean.hidden && !list.some((x) => x.id !== id && !x.hidden)) throw new Error('Keep at least one product on sale.');
    if (!d.stock.some((s) => s.id === clean.stock)) throw new Error('Choose the material it is made from.');
    return { ...d, products: list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? clean : x)) : [...list, clean] };
  });
  return id;
}
export const saveShop = (next: Partial<ShopInfo>) => mutate((d) => ({ ...d, shop: { ...(d.shop ?? SHOP), ...next } }));
export function say(thread: string, from: string, text: string) {
  const clean = text.trim().slice(0, 500);
  if (clean) mutate((d) => ({ ...d, messages: [...d.messages, { id: crypto.randomUUID(), thread, from, text: clean, at: Date.now() }].slice(-400) }));
}
/** Keeps every picture an order or a message still shows, and each person's newest few. Used only when storage is full. */
function tidy(d: Db, designs: readonly Design[]): readonly Design[] {
  const used = new Set([...d.orders.map((o) => o.design), ...d.messages.map((m) => m.image)]);
  const seen = new Map<string, number>();
  return designs.filter((x) => { const n = (seen.get(x.owner) ?? 0) + 1; seen.set(x.owner, n); return used.has(x.id) || n <= 6; });
}
/** Saves with everything kept. Only if that does not fit are unused old pictures let go. */
function keepPicture(change: (d: Db, spare: typeof tidy) => Db) {
  if (!mutate((d) => change(d, (_, all) => all))) mustSave((d) => change(d, tidy));
}
export function saveDesign(design: Omit<Design, 'id' | 'at'>): string {
  const id = crypto.randomUUID();
  keepPicture((d, spare) => ({ ...d, designs: spare(d, [{ ...design, id, at: Date.now() }, ...d.designs]) }));
  return id;
}
/** A picture in a thread is only a message. It changes no order until someone chooses it. */
export function sendPicture(thread: string, from: string, picture: Omit<Design, 'id' | 'at' | 'owner'>): string {
  const id = crypto.randomUUID();
  const at = Date.now();
  keepPicture((d, spare) => {
    const next = { ...d, messages: [...d.messages, { id: crypto.randomUUID(), thread, from, text: 'Sent a picture', image: id, at }].slice(-400) };
    return { ...next, designs: spare(next, [{ ...picture, owner: from, id, at }, ...d.designs]) };
  });
  return id;
}
/** Resets what the invented people did. Orders, designs and order messages of real customer profiles are kept, unless `all` is asked for. */
export const resetShop = (all = false) => mutate((d) => {
  const fresh = seed(Date.now());
  const own = d.people.filter((p) => p && !p.demo);
  const people = [...fresh.people, ...own];
  // Real operators keep their shifts and hours.
  const duty = Object.fromEntries(Object.entries(d.duty ?? {}).filter(([id]) => own.some((p) => p.id === id)));
  // What the owner set up is theirs: products, shop details and materials they added stay.
  const shop = { ...(d.products ? { products: d.products } : {}), ...(d.shop ? { shop: d.shop } : {}), stock: [...fresh.stock, ...d.stock.filter((s) => !fresh.stock.some((f) => f.id === s.id))] };
  if (all) return { ...fresh, people, duty };
  const real = new Set(own.map((p) => p.id));
  const orders = d.orders.filter((o) => real.has(o.customer));
  const kept = new Set(orders.map((o) => o.id));
  const messages = d.messages.filter((m) => kept.has(m.thread));
  const shown = new Set([...orders.map((o) => o.design), ...messages.map((m) => m.image)]);
  return { ...fresh, ...shop, people, duty, next: Math.max(fresh.next, d.next), orders: [...orders, ...fresh.orders],
    designs: d.designs.filter((x) => real.has(x.owner) || shown.has(x.id)), messages: [...fresh.messages, ...messages] };
});
