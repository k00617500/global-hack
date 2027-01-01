import { describe, expect, it } from 'vitest';
import { fixtures, type Fixture } from '../src/engine/operation.ts';
import { batches, custom, END, narrate, preset, readRevision } from '../src/shop/scenario.ts';

const ids = Object.keys(fixtures) as Fixture[];

describe('front page scenarios', () => {
  it.each(ids)('tells %s from the run and never prints twice', (id) => {
    const s = preset(id);
    expect(batches(s.lanes[0]!.run)).toBeLessThanOrEqual(1);
    expect(narrate(s, END).at(-1)).toMatch(/^Result/);
    expect(narrate(s, 0)).toHaveLength(1);
  });
  it.each(ids)('keeps a visitor’s own case safe when the press does: %s', (press) => {
    for (const revision of ['Make it hot pink please', 'Please cancel it', 'Can it look nicer?']) for (const at of [5, 18, 60, 100]) {
      const s = custom({ product: 'T-shirts', quantity: 30, ink: 'Teal', revision, at, press });
      expect(batches(s.lanes[0]!.run), `${revision} at ${at}`).toBeLessThanOrEqual(1);
    }
  });
  it('reads a shade and asks when unsure', () => {
    expect(readRevision('Make it hot pink please', 'Teal')).toMatchObject({ goal: 'switch', artwork: 'Rose' });
    expect(readRevision('Can it look nicer?', 'Teal').goal).toBe('clarify');
  });
});

describe('words that forbid', () => {
  it.each(['Please don’t cancel it', 'don’t stop, I want it', 'never cancel this', 'Please don’t make it navy'])('asks instead of acting on: %s', (text) => {
    expect(readRevision(text, 'Teal').goal).toBe('clarify');
  });
});
