import { describe, expect, it } from 'vitest';
import { inkOf } from '../src/shop/catalog.ts';
import { beforeLine, parseGuide } from '../src/shop/guide.ts';
import { inkSaid } from '../src/shop/reply.ts';

const presses = ['queued', 'started'];
describe('what the chat model read', () => {
  it('takes several details from one message', () => {
    const read = parseGuide('```json\n{"reply":"Got it.","product":"t-shirts","ink":"navy","change":"make it teal","seconds":20,"press":"queued"}\n```', presses);
    expect(read).toEqual({ reply: 'Got it.', told: { product: 'tee', ink: 'Navy', revision: 'make it teal', at: 20, press: 'queued' } });
  });
  it('keeps a sensible quantity', () => {
    expect(parseGuide('{"quantity":50}', presses)?.told).toEqual({ quantity: 50 });
    expect(parseGuide('{"reply":"ok","quantity":-3}', presses)?.told).toEqual({});
  });
  it('drops anything it cannot check', () => {
    expect(parseGuide('{"reply":"ok","ink":"sparkly","press":"cancel everything","seconds":"soon"}', presses)).toEqual({ reply: 'ok', told: {} });
    expect(parseGuide('{"seconds":9000}', presses)?.told.at).toBe(100);
  });
  it('gives nothing for an answer that is not one', () => {
    expect(parseGuide('Sure thing!', presses)).toBeUndefined();
    expect(parseGuide('{}', presses)).toBeUndefined();
  });
});
describe('editing a sent line', () => {
  it('goes back within the current chat, not into the one before Start over', () => {
    expect(beforeLine([1, 4, 6, 8, 1, 4, 6], 6, 4)).toBe(5);
    expect(beforeLine([1, 4, 6], 2, 1)).toBe(0);
  });
});
describe('any colour', () => {
  it('reads a hex code and prints it between a darker and a lighter blend', () => {
    expect(inkSaid('#FF8800 please')).toBe('#ff8800');
    expect(inkSaid('not #ff8800')).toBeUndefined();
    const [deep, mid, light] = inkOf('#ff8800');
    expect(mid).toBe('#ff8800');
    expect(deep).not.toBe(mid);
    expect(light).not.toBe(mid);
  });
});
