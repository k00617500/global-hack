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
  it.each([
    ['change it to landscape', 'a landscape layout'],
    ['can you use my new logo', 'a new design'],
    ['fix the spelling on the text', 'a new design'],
    ['print it on thicker paper', 'a different material'],
    ['make them tote bags', 'a tote bag instead'],
    ['can you change the back', 'another change (check the message)'],
  ])('reads a change to the piece itself: "%s"', (text, want) => expect(readRevision(text, 'Poster')?.extras).toContain(want));
  it('reads measurements as a size', () => expect(readRevision('make it 20 x 30 cm')?.size).toBe('20 x 30 cm'));
  it.each(['change the pickup date', 'change it to navy', 'can I change my mind', 'nice design, thank you'])('does not take "%s" for a new piece', (text) => expect(readRevision(text, 'Poster')).toBeNull());
  it.each([
    'thanks, the new design looks great', 'did you get my new file?', 'would a new design cost more?', 'can you text me when ready, my new number is 555',
    'my brother will collect it instead, he has a photo of the receipt', 'can you put it in a paper bag', 'I will come round at 5 instead', 'is it landscape or portrait?',
    'love the new logo, thank you!', 'is this the correct design?', 'I sent the new file, thanks', 'is the landscape one ready?',
    'can we make the pickup a bit later, I have a heart appointment', 'thicker lines look great', 'any change?', 'can I send a different person to get it', 'different question: when do you close?',
  ])('finds no change to the piece in "%s"', (text) => expect(readRevision(text, 'Poster')).toBeNull());
  it.each([['add lamination to the photo please', ['lamination']], ['can you add gloss finish to the paper', ['gloss finish']], ['please fold the paper and add packaging', ['folding', 'packaging']]])(
    'keeps finishing as finishing: "%s"', (text, extras) => expect(readRevision(text, 'Poster')?.extras).toEqual(extras));
  it.each([['make it 8.5 x 11 inches', '8.5 x 11 inches'], ['make it 12 in', '12 in'], ['make it 12 x 18 in', '12 x 18 in'], ['make it 20x30', '20x30'], ['make it 10"', '10"']])(
    'reads "%s" as a size and no count', (text, size) => { const r = readRevision(text, 'Poster'); expect(r?.size).toBe(size); expect(r?.quantity).toBeUndefined(); });
  it('stays open until answered', () => {
    const order = { id: 'LT-1', customer: 'c', quantity: 20 } as Order;
    const say = (from: string, text: string): Message => ({ id: text, thread: 'LT-1', from, text, at: 1 });
    const asked = openRevision(order, [say('c', 'add 5 more')])!;
    expect(describe(asked)).toBe('5 more');
    expect(openRevision(order, [say('c', 'add 5 more'), say('s', notice(ANSWERED, 'noted.', 'test'))])).toBeNull();
    expect(openRevision(order, [say('c', 'add 5 more'), say('c', 'never mind')])).toBeNull();
  });
});
