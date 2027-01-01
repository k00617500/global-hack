import { isDone } from '../src/shop/plan.ts';
import { topicOf } from '../src/shop/answer.ts';
import { describe, expect, it } from 'vitest';
import { PROBE } from '../src/data/reader.ts';
import { inksNamed, meaning } from '../src/shop/reader.ts';
import { learn } from '../src/analytics/learn.ts';
import { defaults, SLACK, type Config, type Intent } from '../src/engine/operation.ts';
import { hear } from '../src/shop/chat.ts';

describe('trained reader', () => {
  it('reads in the browser what Python read while training', () => {
    for (const { text, p } of PROBE) meaning(text).forEach((v, i) => expect(Math.abs(v - p[i]!), text).toBeLessThan(0.02));
  });
  it('names inks in other languages', () => expect(inksNamed('palitan ng navy')).toContain('Navy'));
});
describe('timing agent', () => {
  it('never prints twice behind the shield, and agrees with the engine’s cut-off', () => {
    const l = learn(7);
    expect(l.practice.shielded).toBe(0);
    expect(l.shielded.twice).toBe(0);
    expect(l.practice.open).toBeGreaterThan(0);
    expect(l.threshold).toBe(SLACK);
  });
});

describe('chat', () => {
  const config: Config = { ...defaults, goal: 'keep', initial: 'Navy' };
  const last: Intent = { goal: 'keep', preferred: 'Navy', cancel: true, revision: 1, text: '' };
  it('takes a request for the ink it is already in as keeping it', () => expect(hear('Navy please', config, last)).toMatchObject({ goal: 'keep', sure: true }));
  it('does not pause for an address', () => expect(hear('My address is 4 Hill Road', config, last)).toBeNull());
  it('asks, never switches, on an opinion', () => expect(hear('Would you go with red?', config, last)?.goal ?? 'talk').not.toBe('switch'));
});

describe('press handover', () => {
  it('knows a finished job whoever checked it', () => {
    expect(isDone('Printed and checked by Theo Park')).toBe(true);
    expect(isDone('Printed and checkedness')).toBe(false);
  });
  it('does not take a thank-you for a question', () => {
    expect(topicOf('Anyway, thanks!')).toBeUndefined();
  });
});
