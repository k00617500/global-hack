import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Envelope } from '../src/engine/operation.ts';
import { send } from '../src/shop/chat.ts';
import { random } from '../src/shop/seed.ts';
import { frameOf, replay } from '../src/shop/run.ts';
import * as store from '../src/shop/store.ts';

const NOW = new Date(2027, 0, 1, 12).getTime();
beforeEach(() => {
  const disk: Record<string, string> = {};
  let tail: Promise<unknown> = Promise.resolve();
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk[k] ?? null, setItem: (k: string, v: string) => { disk[k] = v; } });
  vi.stubGlobal('navigator', { locks: { request: (_: string, f: () => Promise<unknown>) => { const next = tail.then(f); tail = next.catch(() => {}); return next; } } });
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const draft = { customer: 'demo-mara', product: 'poster', label: 'Chat run', quantity: 80, ink: 'Red', alt: 'Navy', due: NOW + 9e7, press: 'staff', cancel: true, review: false, allowTwin: true } as const;
const wait = (s = 5) => vi.setSystemTime(Date.now() + s * 1000);
const jobs = (id: string) => frameOf(replay(store.current().orders.find((o) => o.id === id)!.live!, Date.now())).jobs;
const names = (id: string) => jobs(id).map((j) => `${j.artwork} ${j.state}`);
const replies = (thread: string) => store.current().messages.filter((m) => m.thread === thread && m.from === 'latch').map((m) => m.text);
const press = (id: string, target: number, status: Envelope['status']) => { wait(); store.pressEvent(id, target, status); wait(); };
const chat = (id: string, text: string, from = 'demo-mara') => { wait(); const r = send(id, from, text); wait(); return r; };

describe('a change asked for in the chat', () => {
  it('acts on a clear request and orders the new ink only after the old one is confirmed dead', () => {
    const id = store.placeOrder(draft);
    press(id, 0, 'queued');
    expect(chat(id, 'Switch to navy please')).toBeNull();
    expect(jobs(id)).toHaveLength(1);
    expect(jobs(id)[0]!.cancelAt).toBeDefined();
    expect(replies(id).at(-1)).toContain('only after the press confirms Red will not print');
    chat(id, 'Switch to navy');
    chat(id, 'switch to teal');
    expect(jobs(id)).toHaveLength(1);
    press(id, 0, 'cancelled');
    expect(names(id)).toEqual(['Red cancelled', 'Teal unknown']);
    chat(id, 'Switch to navy');
    expect(jobs(id)).toHaveLength(2);
    expect(replies(id).at(-1)).toContain('can no longer change');
  });
  it('says so, and orders nothing, when the press has already started', () => {
    const id = store.placeOrder(draft);
    press(id, 0, 'started');
    chat(id, 'Switch to navy');
    expect(names(id)).toEqual(['Red started']);
    expect(replies(id).at(-1)).toContain('already on the press');
  });
  it('acts on a whole request for one ink in everyday words, and still orders it only after the old one is dead', () => {
    for (const text of ['Could you make it navy instead?', 'please switch it to navy', 'i want it in navy', 'can we change the colour to navy please']) {
      const id = store.placeOrder(draft);
      press(id, 0, 'queued');
      expect(chat(id, text), text).toBeNull();
      expect(jobs(id), text).toHaveLength(1);
      expect(jobs(id)[0]!.cancelAt, text).toBeDefined();
      press(id, 0, 'cancelled');
      expect(names(id), text).toEqual(['Red cancelled', 'Navy unknown']);
    }
  });
  it('asks before acting on a looser wording, and never acts on a "not"', () => {
    const id = store.placeOrder(draft);
    press(id, 0, 'queued');
    expect(chat(id, 'I was thinking, could it be navy? make it nice')).toMatchObject({ goal: 'switch', artwork: 'Navy', cancel: false });
    expect(chat(id, 'Please cancel my order')).toMatchObject({ goal: 'stop', cancel: false });
    for (const text of ['Do not switch to navy, thanks', 'make it navy or teal']) expect(chat(id, text)).toBeNull();
    expect(chat(id, 'Could the red lean a bit warmer?')).toBeNull();
    expect(chat(id, 'We open at six tomorrow')).toBeNull();
    expect(jobs(id)[0]!.cancelAt).toBeUndefined();
    expect(jobs(id)).toHaveLength(1);
  });
  it('does not promise silence after "keep", and nobody can be named Klərvoians', () => {
    const id = store.placeOrder(draft);
    press(id, 0, 'queued');
    chat(id, 'Switch to navy');
    chat(id, 'keep the original');
    expect(replies(id).at(-1)).toContain('I will send it again only if');
    press(id, 0, 'cancelled');
    expect(names(id)).toEqual(['Red cancelled', 'Red unknown']);
    expect(() => store.addPerson({ name: ' Klərvoians ', role: 'staff', prefs: store.current().people[0]!.prefs })).toThrow('taken');
  });
  it('takes a return to the first ink as keeping it, so the withdrawn ink is never ordered', () => {
    for (const text of ['actually, switch to red', 'switch back to red']) {
      const id = store.placeOrder(draft);
      press(id, 0, 'queued');
      chat(id, 'switch to navy');
      chat(id, text);
      press(id, 0, 'rejected');
      expect(names(id)).not.toContain('Navy unknown');
    }
    const id = store.placeOrder(draft);
    expect(chat(id, 'i want red again')).toMatchObject({ goal: 'keep' });
    expect(chat(id, 'change it from navy to red')).toBeNull();
  });
  it('asks before cancelling on anything but a plain stop', () => {
    const id = store.placeOrder(draft);
    press(id, 0, 'queued');
    expect(chat(id, 'stop any new submission')).toMatchObject({ goal: 'stop', cancel: false });
    expect(jobs(id)[0]!.cancelAt).toBeUndefined();
  });
  it('tells the truth after a refused cancel, a sent replacement and a dead job', () => {
    const refused = store.placeOrder(draft);
    press(refused, 0, 'queued');
    chat(refused, 'switch to navy');
    press(refused, 0, 'refused');
    chat(refused, 'stop');
    expect(replies(refused).at(-1)).toContain('refused to cancel Red');
    const sent = store.placeOrder(draft);
    press(sent, 0, 'queued');
    chat(sent, 'switch to navy');
    press(sent, 0, 'cancelled');
    chat(sent, 'keep the original');
    expect(replies(sent).at(-1)).toContain('Navy is what may print');
    const over = store.placeOrder({ ...draft, review: true });
    press(over, 0, 'rejected');
    chat(over, 'stop');
    expect(replies(over).at(-1)).toBe('Stopped. Nothing will print.');
  });
  it('says what it has when asked for an ink it does not', () => {
    const id = store.placeOrder(draft);
    chat(id, 'switch to green');
    expect(replies(id).at(-1)).toContain('an ink we have');
  });
  it('orders nothing while its own question is unanswered, however a change is taken back', () => {
    const lines = ['Please cancel my order', 'Do not switch to navy, thanks', 'make it red', 'go back to the original', 'keep it red', 'leave it red',
      "don't switch", 'do not change it', 'never mind, red is fine', 'forget the navy', 'no navy', 'hold on', 'wait', 'I no longer need this', 'red is fine',
      'I changed my mind', "don't bother", 'abort', 'scrap that', 'ignore my last message', 'not anymore', 'please revert that', 'nvm'];
    for (const text of lines) {
      const id = store.placeOrder(draft);
      press(id, 0, 'queued');
      chat(id, 'switch to navy');
      chat(id, text);
      press(id, 0, 'cancelled');
      expect(jobs(id), text).toHaveLength(1);
    }
    const id = store.placeOrder(draft);
    chat(id, 'do not print it');
    press(id, 0, 'rejected');
    expect(jobs(id)).toHaveLength(1);
    chat(id, 'keep the original');
    wait();
    expect(names(id)).toEqual(['Red rejected', 'Red unknown']);
  });
  it('still treats thanks and small talk as talk while a switch waits', () => {
    const id = store.placeOrder(draft);
    press(id, 0, 'queued');
    chat(id, 'switch to navy');
    for (const text of ['thanks', 'ok, thank you so much!', 'any update?', "Can't wait to see it!", "I'll stop by tomorrow"]) expect(chat(id, text)).toBeNull();
    press(id, 0, 'cancelled');
    expect(names(id)).toEqual(['Red cancelled', 'Navy unknown']);
  });
  it('sends nothing again once the order is taken back, after "keep" or on a fresh order', () => {
    for (const text of ['abort', 'scrap that', 'nvm', "don't bother", 'I changed my mind', 'not anymore', 'hold on', 'please stop it',
      "I don't need it", "don't send it", "please don't", 'do not proceed', 'no thanks', 'not needed', 'cancelled', 'canceling this', 'withdraw my order', 'delete my order', 'call it off']) {
      const kept = store.placeOrder(draft);
      press(kept, 0, 'queued');
      chat(kept, 'switch to navy');
      chat(kept, 'keep the original');
      chat(kept, text);
      press(kept, 0, 'cancelled');
      expect(jobs(kept), text).toHaveLength(1);
      const fresh = store.placeOrder(draft);
      chat(fresh, text);
      press(fresh, 0, 'rejected');
      expect(jobs(fresh), text).toHaveLength(1);
    }
  });
  it('reads a long, awkward message without hanging', () => {
    const id = store.placeOrder(draft);
    chat(id, 'switch to navy');
    const from = performance.now();
    chat(id, `${'ill stop by okokokokok'.repeat(12)} &`);
    expect(performance.now() - from).toBeLessThan(1000);
  });
  it('lets nobody but the customer change an order', () => {
    const id = store.placeOrder(draft);
    press(id, 0, 'queued');
    chat(id, 'Switch to navy', 'demo-theo');
    chat('floor', `${id} switch to navy`, 'demo-ines');
    expect(jobs(id)[0]!.cancelAt).toBeUndefined();
    expect(replies(id).at(-1)).toContain('Only the customer');
    expect(replies('floor').at(-1)).toContain('Only the customer');
  });
  it('never prints twice, whatever is typed and whatever the press does', { timeout: 30_000 }, () => {
    const r = random(7);
    const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;
    const lines = ['switch to navy', 'switch to teal', 'stop', 'keep the original', 'do not cancel red', 'use gold', 'cancel it', 'make it navy'];
    for (let n = 0; n < 30; n++) {
      const id = store.placeOrder(draft);
      for (let i = 0; i < 12; i++) {
        if (r() < 0.5) chat(id, pick(lines));
        else { wait(); store.pressEvent(id, Math.floor(r() * jobs(id).length), pick(['queued', 'started', 'rejected', 'cancelled', 'ack', 'refused'] as const), r() < 0.3); wait(); }
        const all = jobs(id);
        expect(all.length).toBeLessThanOrEqual(2);
        expect(all.filter((j) => j.state !== 'cancelled' && j.state !== 'rejected').length).toBeLessThanOrEqual(1);
        expect(all.filter((j) => j.state === 'started').length).toBeLessThanOrEqual(1);
      }
    }
  });
});
