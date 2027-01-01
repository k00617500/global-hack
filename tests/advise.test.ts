import { describe, expect, it } from 'vitest';
import { advise, noteFor, openRequest, readRequest } from '../src/shop/advise.ts';
import type { Message, Order } from '../src/shop/types.ts';

const order = { id: 'LT-1', customer: 'mara', ink: 'Coral', total: 240, stage: 'queued' } as Order;
const said = (text: string, from = 'mara', at = 1): Message => ({ id: `${at}`, thread: 'LT-1', from, text, at });
const pink = openRequest(order, [said('Make it hot pink and send me a preview please')])!;

describe('reading a request', () => {
  it('maps a shade to the closest ink and notes the preview', () => {
    expect(readRequest('Make it hot pink and send me a preview please')).toEqual({ ink: 'Rose', words: 'hot pink', preview: true });
    expect(readRequest('could you change it to navy')).toMatchObject({ ink: 'Navy', preview: false });
  });
  it('leaves ordinary talk alone', () => {
    for (const text of ['Thanks, see you soon', 'I love the coral', 'When will it be ready?']) expect(readRequest(text)).toBeNull();
  });
  it('is closed by a decision', () => {
    expect(openRequest(order, [said('make it navy'), said('Decision: keep Coral.', 'mara', 2)])).toBeNull();
  });
});

describe('advice', () => {
  it('lets only the customer approve a change to a waiting job', () => {
    expect(advise(order, 'queued', pink, true).options.map((o) => o.key)).toEqual(['approve', 'keep']);
    expect(advise(order, 'queued', pink, false).options.map((o) => o.key)).toEqual(['preview']);
  });
  it.each(['printing', 'ready', 'collected', 'cancelled'] as const)('never offers a change once the job is %s', (stage) => {
    for (const mine of [true, false]) {
      const a = advise(order, stage, pink, mine);
      expect(a.verdict).toBe('locked');
      expect(a.options.map((o) => o.key)).not.toContain('approve');
    }
  });
  it('asks instead of guessing an ink', () => {
    const vague = openRequest(order, [said('can you send me a preview of something nicer')])!;
    expect(advise(order, 'queued', vague, false).verdict).toBe('unclear');
    expect(noteFor('tell', order, undefined, 'queued')).toMatch(/Which ink/);
  });
});

describe('unsure requests', () => {
  it.each(['Please don’t make it navy', 'use teal, not black'])('offers no ink for %s', (text) => {
    expect(readRequest(text)?.ink).toBeUndefined();
  });
  it('takes an ink said by name over a shade word beside it', () => {
    expect(readRequest('make it lime green')).toEqual({ ink: 'Lime', preview: false });
  });
  it('drops a request the customer took back', () => {
    expect(openRequest(order, [said('make it hot pink'), said('keep the original', 'mara', 2)])).toBeNull();
  });
});
