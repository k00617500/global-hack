import { describe, expect, it } from 'vitest';
import { decide } from '../src/engine/policy.ts';
import { DEFAULT_TIMING, type LogEntry, type ShopStatus } from '../src/engine/types.ts';

const BRIEF = 'Switch to navy if you still can. If red has started, keep it. We can only afford one run.';
const r17: LogEntry = { kind: 'order_sent', at: 60, ref: 'R17', colour: 'red' };
const say = (text: string, at = 78): LogEntry => ({ kind: 'instruction', at, sentAt: at, text });
const status = (value: ShopStatus, at: number, ref = 'R17'): LogEntry => ({
  kind: 'shop_status',
  ref,
  status: value,
  asOf: at,
  at,
});
const cancelSent: LogEntry = { kind: 'cancel_sent', at: 78, ref: 'R17' };
const navySent: LogEntry = { kind: 'order_sent', at: 140, ref: 'R18', colour: 'navy' };
const actions = (log: LogEntry[], now: number) => decide(log, now, DEFAULT_TIMING).actions;

describe('decide: the three cases in the brief', () => {
  it('asks to cancel, and orders nothing, while R17 is unknown', () => {
    expect(actions([r17, say(BRIEF)], 78)).toEqual([{ kind: 'cancel', ref: 'R17' }]);
  });

  it('keeps red once the press has started', () => {
    const decision = decide([r17, say(BRIEF), cancelSent, status('started', 100)], 100, DEFAULT_TIMING);
    expect(decision.actions).toEqual([]);
    expect(decision.stance).toBe('printing');
  });

  it('orders nothing between the acknowledgement and the final reply', () => {
    const ack: LogEntry = { kind: 'cancel_ack', at: 102, asOf: 102, ref: 'R17' };
    expect(actions([r17, say(BRIEF), cancelSent, status('queued', 100), ack], 102)).toEqual([]);
  });

  it('cancels again when a newer queued reply revives the order after a switch', () => {
    expect(actions([r17, say(BRIEF), cancelSent, status('queued', 100)], 100)).toEqual([{ kind: 'cancel', ref: 'R17' }]);
  });

  it('does not re-cancel for a stale queued reply', () => {
    const stale = { ...status('queued', 70), at: 100 };
    expect(actions([r17, say(BRIEF), cancelSent, stale], 100)).toEqual([]);
  });

  it('orders navy once when R17 is rejected with 40 seconds left, without asking again', () => {
    const log = [r17, say(BRIEF), cancelSent, status('rejected', 140)];
    expect(actions(log, 140)).toEqual([{ kind: 'submit', ref: 'R18', colour: 'navy' }]);
    expect(actions([...log, navySent], 141)).toEqual([]);
  });
});

describe('decide: limits', () => {
  it('still orders navy near the deadline once red is confirmed dead', () => {
    const log = [r17, say(BRIEF), cancelSent, status('cancelled', 175)];
    expect(actions(log, 175)).toEqual([{ kind: 'submit', ref: 'R18', colour: 'navy' }]);
  });

  it('orders nothing after the queue closes', () => {
    expect(actions([r17, say(BRIEF), cancelSent, status('cancelled', 181)], 181)).toEqual([]);
  });

  it('does not start a cancel when there is no time left to reorder', () => {
    const decision = decide([r17, say(BRIEF, 165)], 165, DEFAULT_TIMING);
    expect(decision.actions).toEqual([]);
    expect(decision.stance).toBe('too_late');
  });

  it('says the outcome is unresolved when the shop stays silent', () => {
    const decision = decide([r17, say(BRIEF), cancelSent], 180, DEFAULT_TIMING);
    expect(decision.actions).toEqual([]);
    expect(decision.stance).toBe('unresolved');
  });

  it('cancels the navy order if red turns out to be printing after all', () => {
    const log = [r17, say(BRIEF), cancelSent, status('rejected', 140), navySent, status('started', 150)];
    expect(actions(log, 150)).toEqual([{ kind: 'cancel', ref: 'R18' }]);
  });
});

describe('decide: what it tells the producer stays true', () => {
  const stop = 'Stop, even if we miss the deadline.';

  it('does not claim it sent no second order when it did', () => {
    const log = [r17, say('Keep red.'), cancelSent, status('cancelled', 177), { ...navySent, at: 177 }];
    const decision = decide(log, 180, DEFAULT_TIMING);
    expect(decision.stance).toBe('unresolved');
    expect(decision.promise).not.toContain('no second order');
    expect(decision.promise).toContain('R18');
  });

  it('says a stop came too late once the press has started', () => {
    const decision = decide([r17, say(stop), cancelSent, status('started', 100)], 100, DEFAULT_TIMING);
    expect(decision.headline).toContain('Too late to stop');
  });

  it('does not say the order may print when it is confirmed dead and the message is unclear', () => {
    const decision = decide([r17, say('Maybe navy?', 150), status('cancelled', 140)], 150, DEFAULT_TIMING);
    expect(decision.risk).not.toContain('may start printing');
    expect(decision.risk).toContain('no posters');
  });
});

describe('decide: the instruction changes', () => {
  const stop = 'Stop, even if we miss the deadline.';

  it('cancels even when there is no time to reorder, and never submits', () => {
    expect(actions([r17, say(stop, 170)], 170)).toEqual([{ kind: 'cancel', ref: 'R17' }]);
    expect(actions([r17, say(stop), cancelSent, status('cancelled', 100)], 100)).toEqual([]);
  });

  it('cancels a navy order that has had no reply yet', () => {
    const log = [r17, say(BRIEF), cancelSent, status('rejected', 140), navySent, say(stop, 145)];
    expect(actions(log, 145)).toEqual([{ kind: 'cancel', ref: 'R18' }]);
  });

  it('reprints red once if the producer reverts and the cancel then lands', () => {
    const log = [r17, say(BRIEF), cancelSent, say('Keep red after all.', 90), status('cancelled', 100)];
    expect(actions(log, 100)).toEqual([{ kind: 'submit', ref: 'R18', colour: 'red' }]);
  });

  it('follows the message sent last, even if an older one arrives after it', () => {
    const late: LogEntry = { kind: 'instruction', at: 95, sentAt: 70, text: BRIEF };
    expect(decide([r17, say(stop, 90), late], 95, DEFAULT_TIMING).mandate.goal).toBe('stop');
  });

  it('asks once, and touches nothing, when the message is unclear', () => {
    const log = [r17, say('Maybe navy?')];
    const [first] = actions(log, 78);
    expect(first?.kind).toBe('ask');
    expect(actions([...log, { kind: 'question_sent', at: 78, question: 'q' }], 79)).toEqual([]);
  });

  it('never cancels either live order for an unclear message', () => {
    const log = [r17, say(BRIEF), navySent, say('Maybe red?', 150)];
    expect(actions(log, 150).some((action) => action.kind === 'cancel' || action.kind === 'submit')).toBe(false);
  });
});
