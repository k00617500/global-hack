import { describe, expect, it, vi } from 'vitest';

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
const { current, sendTestOrder, change, isTest } = await import('../src/shop/store.ts');
const { send } = await import('../src/shop/chat.ts');
const { openRevision } = await import('../src/shop/revise.ts');

describe('a job with an unanswered follow-up', () => {
  sendTestOrder();
  const order = () => current().orders.find(isTest)!;
  it('stays held through an ink change and a plain resume', () => {
    send(order().id, 'demo-mara', 'add 10 more please');
    expect(order().hold).toBe('question');
    send(order().id, 'demo-mara', 'make it navy please');
    change(order().id, { kind: 'resume' }, 'demo-mara');
    expect(order().ink).toBe('Navy');
    expect(order().hold).toBe('question');
  });
  it('keeps both the quantity and the add-on open', () => {
    send(order().id, 'demo-mara', 'add matte lamination please');
    expect(openRevision(order(), current().messages)).toMatchObject({ more: 10, extras: ['matte finish', 'lamination'] });
  });
  it('names a change of layout back instead of asking which ink', () => {
    send(order().id, 'demo-mara', 'can you make it landscape and use my new logo?');
    const last = current().messages.filter((m) => m.thread === order().id && m.from === 'latch').at(-1)!;
    expect(last.text).toContain('a landscape layout');
    expect(last.text).toContain('a new design');
    expect(order().hold).toBe('question');
  });
  it('is not released by the shop', () => {
    expect(change(order().id, { kind: 'settled' }, 'demo-ines')).toBe(false);
    expect(order().hold).toBe('question');
  });
  it('refuses a quantity that was worked out from an old figure', () => {
    expect(change(order().id, { kind: 'quantity', quantity: 30, from: 5 }, 'demo-mara')).toBe(false);
  });
});
