import { describe, expect, it } from 'vitest';
import { converse, runTool, type Case } from '../src/shop/agent.ts';
import { parseGuide } from '../src/shop/guide.ts';
import { retrieve } from '../src/shop/knowledge.ts';

const now: Case = { product: 'poster', ink: 'Teal', revision: 'Make it size A3', at: 18, press: 'queued', quantity: 80 };
const presses = { queued: 'It was only queued', started: 'It had started' };
describe('retrieval', () => {
  it.each([['how much are 50 mugs?', 'price'], ['can I add lamination while it prints?', 'Finishing'], ['I want landscape after printing started', 'after printing']])(
    'finds the note for "%s"', (q, title) => expect(retrieve(q).map((n) => n.title).join()).toContain(title));
  it('returns nothing for words it has no note on', () => expect(retrieve('zebra unicorn')).toEqual([]));
});
describe('tools', () => {
  it('prices from the shop figures', () => expect(runTool({ use: 'price', product: 'mug', quantity: 50 }, now, presses).result).toContain('in all'));
  it('simulates a change without ever printing twice', () => {
    for (const press of ['queued', 'started']) expect(runTool({ use: 'outcome', press }, now, presses).result).toContain('prints 1 batch');
  });
  it('ignores a tool it does not have', () => expect(parseGuide('{"reply":"x","tool":{"use":"cancel_order"}}', [])?.tool).toBeUndefined());
});
describe('the agent step', () => {
  it('runs the tool asked for and answers with its result', async () => {
    const seen: string[] = [];
    const turn = await converse('how much for 50 mugs?', 'facts', now, presses, async (_, facts) => {
      seen.push(facts);
      return seen.length === 1 ? { reply: '', told: {}, tool: { use: 'price', product: 'mug', quantity: 50 } } : { reply: 'Done.', told: {} };
    });
    expect(turn?.reply).toBe('Done.');
    expect(seen[0]).toContain('Knowledge:');
    expect(seen[1]).toMatch(/Tool result: \d+ mug/);
    expect(turn?.used[0]).toBe('price calculator');
  });
  it('works the price out itself before the model is asked', async () => {
    let seen = '';
    await converse('how much would 120 mugs cost?', 'facts', now, presses, async (_, facts) => { seen = facts; return { reply: 'ok', told: {} }; });
    expect(seen).toContain('Tool result: 120 mug: $876.00');
  });
  it.each([['how much for 50 tshirts', 'Tool result: 54 t-shirt'], ['how much are 50 shirts', 'Tool result: 54 t-shirt'], ['price of 100 cards', 'Tool result: 100 business cards'], ['how much for 100?', 'Tool result: 100 poster']])(
    'prices the item meant in "%s"', async (said, figure) => {
      let seen = '';
      await converse(said, 'facts', now, presses, async (_, facts) => { seen = facts; return { reply: 'ok', told: {} }; });
      expect(seen).toContain(figure);
    });
  it.each(['how much is a hoodie', 'how much does lamination cost'])('works out nothing for "%s"', async (said) => {
    let seen = '';
    await converse(said, 'facts', now, presses, async (_, facts) => { seen = facts; return { reply: 'ok', told: {} }; });
    expect(seen).not.toContain('Tool result');
  });
  it('keeps the original order when the message is a late change', async () => {
    const say = async () => ({ reply: 'ok', told: { revision: 'make it 160', quantity: 160, product: 'tote' } });
    expect((await converse('make it 160', 'facts', { ...now, given: true }, presses, say))?.told).toEqual({ revision: 'make it 160' });
    expect((await converse('50 navy mugs, make them teal', 'facts', now, presses, say))?.told).toHaveProperty('quantity', 160);
  });
  it('still gives the figure when the second question fails', async () => {
    let asked = 0;
    const turn = await converse('price?', 'facts', now, presses, async () => {
      if (asked++) throw new Error('limit');
      return { reply: '', told: {}, tool: { use: 'price' } };
    });
    expect(turn?.reply).toContain('in all');
  });
});
