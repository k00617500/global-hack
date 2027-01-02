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

describe('changes other than ink', () => {
  const run = (revision: string, press: 'queued' | 'started' | 'silent') => custom({ product: 'Posters', quantity: 80, ink: 'Teal', revision, at: 18, press });
  it.each(['Make it size A3', 'Change it to landscape', 'Use my new design', 'Tote bags instead'])('replaces a waiting job once and never a started one: %s', (revision) => {
    const waiting = run(revision, 'queued').lanes[0]!.run.frames.at(-1)!;
    expect(waiting.jobs).toHaveLength(2);
    expect(batches(run(revision, 'queued').lanes[0]!.run)).toBe(1);
    expect(run(revision, 'started').lanes[0]!.run.frames.at(-1)!.jobs).toHaveLength(1);
    expect(run(revision, 'silent').lanes[0]!.run.frames.at(-1)!.jobs).toHaveLength(1);
  });
});

describe('messages that mention a count or a length', () => {
  it.each([['Gift boxes', 'make it 50 gift boxes'], ['Business cards', 'make it 100 business cards'], ['Hoodies', 'make it 50 hoodies']])(
    'reads a count for %s', (item, said) => expect(readRevision(said, 'Teal', item, 30).goal).toBe('switch'));
  it.each(['double it', 'double the quantity', 'halve the order', 'double it and make it navy'])('asks about "%s"', (text) => expect(readRevision(text, 'Teal', 'Posters', 80).goal).toBe('clarify'));
  it.each(['The 80 posters look great', 'I need the 80 posters by Friday', 'Thanks, got the 80 posters', 'I love the 50 mugs', 'Add lamination to all 80 posters', 'Add packaging for 80 pieces', 'Deliver the 80 posters to the office please', 'Add eyelets every 50 cm', 'Fold them to 10 cm please', 'The logo is 5 cm from the edge', 'My shop is 20 ft from yours', 'Use vinyl lamination'])(
    'reprints nothing for "%s"', (text) => expect(readRevision(text, 'Teal', 'Posters', 80).goal).not.toBe('switch'));
  it.each([['Make it 30cm x 40cm', 'size 30cm x 40cm'], ['make it 30 cm by 40 cm', 'size 30 cm by 40 cm'], ['make it 20*30 cm', 'size 20*30 cm'], ['Make it A3 and 2 cm margin', 'size A3'], ['make it 50 posters', '50 pieces']])(
    'reads "%s"', (text, artwork) => expect(readRevision(text, 'Teal', 'Posters', 80)).toMatchObject({ goal: 'switch', artwork }));
});
