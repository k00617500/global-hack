import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Envelope } from '../src/engine/operation.ts';
import { fallback, facts, lookup, starters } from '../src/shop/assist.ts';
import { ordersFor } from '../src/shop/access.ts';
import { productOf, quote } from '../src/shop/catalog.ts';
import { todays } from '../src/analytics/insight.ts';
import { invoiceLines, invoicePdf } from '../src/shop/invoice.ts';
import { readLocally, readMessage } from '../src/shop/ask.ts';
import { checkPin, setPin } from '../src/shop/pins.ts';
import { frameOf, inkNow, liveConfig, replay, stageOf } from '../src/shop/run.ts';
import { random, seed } from '../src/shop/seed.ts';
import * as store from '../src/shop/store.ts';
import { decodeTicket, encodeTicket, logoBox, qrMatrix, type Ticket } from '../src/shop/ticket.ts';

const NOW = new Date(2027, 0, 1, 12).getTime();
let disk: Record<string, string>;
beforeEach(() => {
  disk = {};
  let tail: Promise<unknown> = Promise.resolve();
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk[k] ?? null, setItem: (k: string, v: string) => { disk[k] = v; } });
  vi.stubGlobal('navigator', { locks: { request: (_: string, f: () => Promise<unknown>) => { const next = tail.then(f); tail = next.catch(() => {}); return next; } } });
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  store.resetShop(true);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const draft = { customer: 'demo-mara', product: 'poster', label: 'Test run', quantity: 80, ink: 'Red', alt: 'Navy', due: NOW + 9e7, press: 'staff', cancel: true, review: false, allowTwin: true } as const;
const order = (id: string) => store.current().orders.find((o) => o.id === id)!;
const wait = (s: number) => vi.setSystemTime(Date.now() + s * 1000);
const clearPress = () => {
  for (const o of store.current().orders) {
    if (o.stage === 'live' && stageOf(o, Date.now()) !== 'printing') store.resend(o.id, 0);
    if (stageOf(o, Date.now()) === 'printing') store.advance(o.id, 'printing');
  }
};

describe('an order between three people', () => {
  it('sends the replacement only after the press confirms the cancel', () => {
    const id = store.placeOrder(draft);
    const jobs = () => frameOf(replay(order(id).live!, Date.now())).jobs.map((j) => `${j.artwork} ${j.state}`);
    wait(5); store.instruct(id, { text: 'Navy please', goal: 'switch', artwork: 'Navy' });
    wait(5); store.pressEvent(id, 0, 'queued');
    wait(5); store.pressEvent(id, 0, 'ack');
    wait(5); expect(jobs()).toHaveLength(1);
    store.pressEvent(id, 0, 'cancelled');
    wait(3); expect(jobs()[0]).toBe('Red cancelled');
    expect(jobs()).toHaveLength(2);
    wait(3); store.pressEvent(id, 1, 'started');
    wait(3); expect(stageOf(order(id), Date.now())).toBe('printing');
    expect(inkNow(order(id), Date.now())).toBe('Navy');
  });
  it('changes nothing when a message is confirmed as unclear, even if the words sound clear', () => {
    for (const text of ['Switch to black', 'Switch to Teal', 'Stop']) {
      const id = store.placeOrder(draft);
      wait(5); store.pressEvent(id, 0, 'queued');
      wait(5); store.instruct(id, { text, goal: 'clarify' });
      wait(60);
      const frame = frameOf(replay(order(id).live!, Date.now()));
      expect(frame.decision.action).toBe('ask');
      expect(frame.jobs).toMatchObject([{ state: 'queued' }]);
      expect(frame.jobs[0]!.cancelAt).toBeUndefined();
    }
  });
  it('reads fixed phrases on the device, and only for inks the shop has', () => {
    const live = order(store.placeOrder(draft)).live!;
    const read = (text: string) => readLocally(text, live.config, frameOf(replay(live, Date.now())).intent);
    expect(read('Switch to teal')).toMatchObject({ goal: 'switch', artwork: 'Teal' });
    expect(read('Switch to black').goal).toBe('clarify');
    expect(read('Stop').goal).toBe('stop');
  });
  it('never claims anything when the press starts but the reply is lost', () => {
    const id = store.placeOrder(draft);
    wait(5); store.pressEvent(id, 0, 'started', true);
    wait(5); store.instruct(id, { text: 'Navy please', goal: 'switch', artwork: 'Navy' });
    for (const s of [30, 300, 600]) { wait(s); expect(stageOf(order(id), Date.now())).toBe('live'); expect(frameOf(replay(order(id).live!, Date.now())).jobs).toHaveLength(1); }
  });
  it('never prints twice, whatever people press and whatever gets lost', () => {
    const r = random(11);
    const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;
    const config = (i: number) => liveConfig({ label: 'Fuzz', ref: `F${i}`, quantity: 50, total: 200, ink: 'Red', alt: 'Navy', press: i % 3 ? 'staff' : 'auto', cancel: true, review: i % 5 === 0, seed: `f${i}` });
    for (let i = 0; i < 300; i++) {
      let at = 0;
      const inputs = Array.from({ length: 14 }, () => {
        at += 1 + Math.floor(r() * 40);
        const roll = r();
        if (roll < 0.3) return { at, edit: { text: 'x', goal: pick(['switch', 'keep', 'stop', 'hold'] as const), artwork: pick(['Navy', 'Teal', 'Gold']) } };
        if (roll < 0.4) return { at, approve: true };
        return { at, inject: { target: pick([0, 0, 1]), status: pick(['queued', 'started', 'ack', 'cancelled', 'rejected', 'refused'] as Envelope['status'][]), occurred: at, delivery: at + Math.floor(r() * 30), drop: r() < 0.3 } };
      });
      const run = replay({ config: config(i), sentAt: 0, inputs }, 900_000);
      expect(run.metrics.duplicates, `run ${i}`).toBe(0);
    }
  });
  it('takes material off the shelf once', () => {
    clearPress();
    const id = store.sell([{ product: 'tee', quantity: 12, ink: 'Teal' }], 'Ines')[0]!;
    const shirts = () => store.current().stock.find((s) => s.id === productOf('tee').stock)!.on;
    const before = shirts();
    for (const from of ['queued', 'printing', 'ready', 'collected'] as const) { store.advance(id, from); store.advance(id, from); }
    expect(before - shirts()).toBe(12);
    expect(order(id).stage).toBe('collected');
  });
  it('never cancels the original when the customer said not to', async () => {
    const jobs = (id: string) => frameOf(replay(order(id).live!, Date.now())).jobs;
    for (const text of ['Only switch if the original cannot run and we still have time', 'Do not cancel red; navy if red was rejected', 'Do not cancel Red']) {
      const id = store.placeOrder(draft);
      wait(5); store.pressEvent(id, 0, 'queued');
      const live = order(id).live!;
      const edit = readLocally(text, live.config, frameOf(replay(live, Date.now())).intent);
      expect(edit, text).toMatchObject({ cancel: false });
      wait(5); store.instruct(id, edit);
      wait(60); expect(jobs(id), text).toMatchObject([{ artwork: 'Red', state: 'queued' }]);
      expect(jobs(id)[0]!.cancelAt, text).toBeUndefined();
    }
    // A model may read "switch". It may not decide that the original can be cancelled.
    vi.stubGlobal('fetch', async () => Response.json({ text: '{"goal":"switch","artwork":"Navy"}', model: 'm' }));
    for (const text of ['Navy, but avoid cancelling red', 'Navy in case red fails', 'Navy please']) expect(await readMessage(text, 'Red'), text).toMatchObject({ goal: 'switch', artwork: 'Navy', cancel: false });
    vi.stubGlobal('fetch', async () => Response.json({ text: '{"goal":"stop"}', model: 'm' }));
    expect(await readMessage('Scrap it', 'Red')).toMatchObject({ goal: 'stop', cancel: false });
    // "Only if it cannot run" is not final. A later yes to cancelling still counts.
    const id = store.placeOrder(draft);
    wait(5); store.pressEvent(id, 0, 'queued');
    wait(5); expect(store.instruct(id, { text: 'Navy', goal: 'switch', artwork: 'Navy', cancel: false })).toBe(true);
    wait(5); expect(jobs(id)[0]!.cancelAt).toBeUndefined();
    store.instruct(id, { text: 'Navy', goal: 'switch', artwork: 'Navy', cancel: true });
    wait(5); expect(jobs(id)[0]!.cancelAt).toBeDefined();
  });
  it('lets the press send a lost reply again, so the job can finish', () => {
    const id = store.placeOrder(draft);
    wait(5); store.pressEvent(id, 0, 'queued');
    wait(5); store.pressEvent(id, 0, 'started', true);
    wait(900); expect(stageOf(order(id), Date.now())).toBe('live');
    store.resend(id, 0);
    expect(stageOf(order(id), Date.now())).toBe('printing');
    store.advance(id, 'printing');
    expect(order(id).stage).toBe('ready');
  });
  it('refuses a change that does not fit, whole, so it can never reach another order later', () => {
    const first = store.placeOrder(draft);
    const before = disk['latch.shop.v2'];
    const setItem = localStorage.setItem;
    localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    expect(() => store.placeOrder(draft)).toThrow(/out of space/);
    expect(() => store.sell([{ product: 'tee', quantity: 12, ink: 'Teal' }, { product: 'mug', quantity: 6, ink: 'Teal' }], 'Ines')).toThrow(/out of space/);
    expect(store.instruct(first, { text: 'Stop', goal: 'stop' })).toBe(false);
    expect(order(first).live!.inputs).toHaveLength(0);
    localStorage.setItem = setItem;
    expect(disk['latch.shop.v2']).toBe(before);
    const next = store.placeOrder(draft);
    expect(order(next).live!.inputs).toHaveLength(0);
    expect(store.current().orders.filter((o) => o.id === next)).toHaveLength(1);
  });
  it('works for this visit when the browser blocks storage', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('SecurityError'); } });
    const id = store.placeOrder(draft);
    store.instruct(id, { text: 'Stop', goal: 'stop' });
    expect(order(id).live!.inputs).toHaveLength(1);
  });
  it('lets a later plain stop end an earlier "do not cancel", within what the order allows', () => {
    for (const cancel of [true, false]) {
      const id = store.placeOrder({ ...draft, cancel });
      const say = (text: string) => { const live = order(id).live!; store.instruct(id, readLocally(text, live.config, frameOf(replay(live, Date.now())).intent)); };
      wait(5); store.pressEvent(id, 0, 'queued');
      wait(5); say('Do not cancel Red');
      wait(5); expect(frameOf(replay(order(id).live!, Date.now())).jobs[0]!.cancelAt).toBeUndefined();
      say('Stop.');
      wait(5); expect(frameOf(replay(order(id).live!, Date.now())).jobs[0]!.cancelAt !== undefined).toBe(cancel);
    }
  });
  it('does not count a cancelled order as a sale', () => {
    const before = todays(store.current().orders, NOW).count;
    const id = store.placeOrder(draft);
    expect(todays(store.current().orders, Date.now()).count).toBe(before + 1);
    wait(5); store.pressEvent(id, 0, 'queued');
    wait(5); store.instruct(id, { text: 'Stop', goal: 'stop' });
    wait(5); store.pressEvent(id, 0, 'cancelled');
    wait(5); expect(stageOf(order(id), Date.now())).toBe('cancelled');
    expect(todays(store.current().orders, Date.now()).count).toBe(before);
  });
  it('ignores a step taken from a stage that has passed', () => {
    clearPress();
    const id = store.sell([{ product: 'tee', quantity: 12, ink: 'Teal' }], 'Ines')[0]!;
    store.advance(id, 'queued'); store.advance(id, 'queued');
    expect(order(id).stage).toBe('printing');
  });
  it('lets a waiting job take a picture, and sending one changes no order', () => {
    const art = { name: 'A', image: 'data:,a', width: 9, height: 9, inks: [], coverage: 0.1 };
    const waiting = store.sell([{ product: 'tee', quantity: 12, ink: 'Teal' }], 'Ines')[0]!;
    const sent = store.sendPicture(waiting, 'demo-mara', art);
    expect(store.current().messages.at(-1)).toMatchObject({ thread: waiting, image: sent });
    expect(order(waiting).design).toBeUndefined();
    store.swapDesign(waiting, sent);
    expect(order(waiting).design).toBe(sent);
    // With room to spare nothing is thrown away.
    for (let i = 0; i < 9; i++) store.saveDesign({ ...art, owner: 'demo-mara' });
    expect(store.current().designs.filter((d) => d.owner === 'demo-mara')).toHaveLength(10);
    // When storage is full, strays go, but never one an order or a message still shows.
    const write = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((k, v) => { if ((JSON.parse(v) as { designs: unknown[] }).designs.length > 8) throw new Error('full'); write(k, v); });
    store.saveDesign({ ...art, owner: 'demo-mara' });
    expect(store.current().designs.some((d) => d.id === sent)).toBe(true);
    expect(store.current().designs.filter((d) => d.owner === 'demo-mara').length).toBeLessThanOrEqual(7);
  });
  it('resets the invented people and keeps what real profiles made', () => {
    const me = store.addPerson({ name: 'Real Person', role: 'customer', prefs: { focus: 'track', pace: 'ask', ai: false } });
    const mine = store.placeOrder({ ...draft, customer: me.id });
    const demo = store.placeOrder(draft);
    store.say(mine, me.id, 'Mine');
    store.resetShop();
    expect(order(mine)).toBeDefined();
    expect(order(demo)).toBeUndefined();
    expect(store.current().messages.some((m) => m.text === 'Mine')).toBe(true);
    expect(store.placeOrder(draft)).not.toBe(mine);
    store.resetShop(true);
    expect(order(mine)).toBeUndefined();
    expect(store.current().people.some((p) => p.id === me.id)).toBe(true);
  });
  it('survives damaged storage', () => {
    disk['latch.shop.v2'] = '{"version":1,"orders":3}';
    store.say('floor', 'demo-ines', 'Hello');
    expect(JSON.parse(disk['latch.shop.v2']!).orders.length).toBeGreaterThan(3);
  });
});

describe('PINs', () => {
  it('starts at 0000, must be replaced, and may be shared', async () => {
    await expect(checkPin('a', '1234')).rejects.toThrow(/start with 0000/);
    expect(await checkPin('a', '0000')).toBe(true);
    await expect(setPin('a', '0000')).rejects.toThrow();
    const both = await Promise.allSettled([setPin('a', '4072'), setPin('b', '4072')]);
    expect(both.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await checkPin('b', '4072')).toBe(false);
    expect(Object.values(disk).join()).not.toContain('4072');
    expect(await checkPin('a', '4072')).toBe(false);
    await expect(checkPin('a', '0000')).rejects.toThrow();
  }, 20_000);
  it('pauses after five wrong tries', async () => {
    await setPin('a', '4072');
    for (let i = 0; i < 5; i++) await expect(checkPin('a', '1111')).rejects.toThrow();
    await expect(checkPin('a', '4072')).rejects.toThrow(/Wait 30/);
    wait(31);
    expect(await checkPin('a', '4072')).toBe(false);
  }, 20_000);
});

describe('tickets', () => {
  const ticket: Ticket = { id: 'LT-10400', label: 'Café “posters” 夜市', product: 'poster', name: 'Poster', quantity: 80, ink: 'Coral', stage: 'printing', due: 1_800_000_000_000 - (1_800_000_000_000 % 60000), total: 240, at: 1_799_999_940_000 - (1_799_999_940_000 % 60000) };
  it('round-trips', () => expect(decodeTicket(encodeTicket(ticket))).toEqual(ticket));
  it.each(['', 'x', '<script>', 'a'.repeat(700), btoa('{"a":1}'), btoa(JSON.stringify(['LT-1', 'x', 'poster', -1, 'Red', 'live', 1, 1, 1])), btoa(JSON.stringify(['LT-1', 'x', 'car', 1, 'Red', 'live', 1, 1, 1])), btoa(JSON.stringify(['LT-1', 'x', 'poster', 1, 'Red', 'toString', 1, 1, 1]))])
    ('refuses a made-up code %#', (code) => expect(decodeTicket(code.replaceAll('=', ''))).toBeUndefined());
  it('gives each order its own code and leaves a centred gap', () => {
    const a = qrMatrix('https://latch.test/#track/a');
    expect(a).not.toEqual(qrMatrix('https://latch.test/#track/b'));
    const box = logoBox(a.length);
    expect(box.from * 2 + box.size).toBe(a.length);
    expect(box.size ** 2 / a.length ** 2).toBeLessThan(0.08);
  });
});

describe('invoice', () => {
  const o = seed(NOW).orders[0]!;
  it('adds up', () => {
    const { rows, total } = invoiceLines(o);
    expect(rows.reduce((s, r) => s + r.total, 0)).toBeCloseTo(total, 2);
    expect(total).toBe(quote(productOf(o.product), o.quantity).total);
  });
  it('writes a PDF whose index points at its objects', async () => {
    const pdf = await invoicePdf({ ...o, label: 'a) Tj (b' }, 'Zoë (Q) \\ 夜', 'https://latch.test/#track/a').text();
    const start = Number(pdf.match(/startxref\n(\d+)/)![1]);
    expect(pdf.slice(start, start + 4)).toBe('xref');
    [...pdf.matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => expect(pdf.slice(Number(m[1]), Number(m[1]) + 7)).toBe(`${i + 1} 0 obj`));
    expect(pdf).toContain('(Zo\\353 \\(Q\\) \\\\ ?)');
  });
});

describe('Ask Klərvoians without a model', () => {
  const db = seed(NOW);
  const who = (role: string) => db.people.find((p) => p.role === role)!;
  it('quotes a price from the catalogue', () =>
    expect(lookup('How much are 125 stickers?', db, who('customer'), NOW)?.text).toContain(String(quote(productOf('sticker'), 125).total)));
  it('leaves open questions to the model', () => expect(lookup('Why group jobs by ink?', db, who('staff'), NOW)).toBeUndefined());
  it('answers stock and plan questions for the team only', () => {
    expect(lookup('Which stock should I reorder', db, who('customer'), NOW)?.text ?? '').not.toMatch(/left/);
    expect(lookup('what stock is low', db, who('shop'), NOW)?.text).toMatch(/left|above/);
    expect(lookup('press queue', db, who('staff'), NOW)?.text).toMatch(/Start with LT-/);
  });
  it('answers its own suggestions from the records', () => {
    expect(lookup('Which stock should I reorder?', db, who('shop'), NOW)?.text).toMatch(/left|above/);
    expect(lookup('What should I print first?', db, who('staff'), NOW)?.text).toMatch(/Start with LT-/);
    expect(lookup('What needs attention today?', db, who('shop'), NOW)).toBeDefined();
    const off = { ...who('shop'), prefs: { ...who('shop').prefs, ai: false } };
    expect(fallback(db, off, NOW).text).not.toContain('can’t reach');
  });
  it('sends only the person’s own orders, and no names', () => {
    const me = who('customer');
    const text = facts(db, me, NOW);
    db.people.forEach((p) => expect(text).not.toContain(p.name));
    db.orders.filter((o) => !ordersFor(db, me).includes(o)).forEach((o) => expect(text).not.toContain(o.id));
    expect(text).not.toContain('Stock:');
  });
  it('answers every question it suggests, without a model', () => {
    for (const role of ['customer', 'shop', 'staff'] as const) {
      for (const q of starters(db, who(role), NOW)) {
        const text = (lookup(q, db, who(role), NOW) ?? fallback(db, who(role), NOW, q)).text;
        expect(text, q).not.toContain('can’t');
      }
    }
  });
  it('always has something to say', () => expect(fallback(db, who('shop'), NOW).text).toContain('can’t reach a model'));
});
