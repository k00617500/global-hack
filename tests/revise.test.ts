import { describe as group, expect, it } from 'vitest';
import { ANSWERED, describe, notice, openRevision, readRevision } from '../src/shop/revise.ts';
import type { Message, Order } from '../src/shop/types.ts';

group('follow-up changes', () => {
  it.each([
    ['make it 50 posters instead', { quantity: 50, extras: [] }],
    ['change the quantity to 30', { quantity: 30, extras: [] }],
    ['can you add 10 more', { more: 10, extras: [] }],
    ['change the quantity from 20 to 30', { quantity: 30, extras: [] }],
    ['is it possible to make it 50 posters?', { quantity: 50, extras: [] }],
    ['make it 50 with matte lamination', { quantity: 50, extras: ['matte finish', 'lamination'] }],
    ['make it navy and 100 copies', { quantity: 100, extras: [] }],
    ['make it 50 in red', { quantity: 50, extras: [] }],
    ['100 copies please', { quantity: 100, extras: [] }],
    ['make it 1,000 copies', { quantity: 1000, extras: [] }],
    ['change it from 50 to 100', { quantity: 100, extras: [] }],
    ['change to 50', { quantity: 50, extras: [] }],
    ['can I have 50', { quantity: 50, extras: [] }],
    ['reduce to 20', { quantity: 20, extras: [] }],
    ['when you print, make it 50 copies', { quantity: 50, extras: [] }],
    ['double it', { extras: ['more copies (say how many)'] }],
    ['size XL please', { size: 'XL', extras: [] }],
    ['can it be A2 with matte lamination', { size: 'A2', extras: ['matte finish', 'lamination'] }],
  ])('reads "%s"', (text, want) => expect(readRevision(text)).toEqual(want));
  it.each(['no lamination please', 'do you deliver?', 'thanks, see you in 2 days', 'switch to navy', 'give me 10 more minutes', 'thanks, the packaging looks great', 'can I pick up my order close to 5?'])('leaves "%s" alone', (text) => expect(readRevision(text)).toBeNull());
  it('stays open until answered', () => {
    const order = { id: 'LT-1', customer: 'c', quantity: 20 } as Order;
    const say = (from: string, text: string): Message => ({ id: text, thread: 'LT-1', from, text, at: 1 });
    const asked = openRevision(order, [say('c', 'add 5 more')])!;
    expect(describe(asked)).toBe('5 more');
    expect(openRevision(order, [say('c', 'add 5 more'), say('s', notice(ANSWERED, 'noted.', 'test'))])).toBeNull();
    expect(openRevision(order, [say('c', 'add 5 more'), say('c', 'never mind')])).toBeNull();
  });
});
