// Cases found by the code review of the audit fixes.
import { describe, expect, it } from 'vitest';
import { BRIEF_MESSAGE, INSTRUCTION_AT, WORLDS } from '../src/data/worlds.ts';
import { interpret } from '../src/engine/interpret.ts';
import { currentMandate } from '../src/engine/mandate.ts';
import { viewOrders } from '../src/engine/orders.ts';
import { decide, recoveryAgent } from '../src/engine/policy.ts';
import { compare, optionsFor } from '../src/engine/score.ts';
import { simulate } from '../src/engine/simulate.ts';
import { DEFAULT_TIMING, type LogEntry, type ShopStatus } from '../src/engine/types.ts';

const r17: LogEntry = { kind: 'order_sent', at: 60, ref: 'R17', colour: 'red' };
const r18: LogEntry = { kind: 'order_sent', at: 140, ref: 'R18', colour: 'navy' };
const r18Red: LogEntry = { kind: 'order_sent', at: 140, ref: 'R18', colour: 'red' };
const say = (text: string, at = INSTRUCTION_AT): LogEntry => ({ kind: 'instruction', at, sentAt: at, text });
const status = (value: ShopStatus, at: number, ref = 'R17'): LogEntry => ({
  kind: 'shop_status',
  ref,
  status: value,
  asOf: at,
  at,
});
const cancelSent = (ref = 'R17', at = 78): LogEntry => ({ kind: 'cancel_sent', at, ref });
const refused = (ref = 'R17', at = 90): LogEntry => ({ kind: 'cancel_refused', at, asOf: at, ref });
const decideAt = (log: LogEntry[], now: number) => decide(log, now, DEFAULT_TIMING);
const cancels = (log: LogEntry[], now: number) => decideAt(log, now).actions.filter((a) => a.kind === 'cancel');
const afterNavy = [r17, say(BRIEF_MESSAGE), cancelSent(), status('rejected', 140), r18];
const world = (id: string) => {
  const found = WORLDS.find((w) => w.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};
const messages = (...sent: ReadonlyArray<readonly [number, string]>) =>
  optionsFor(sent.map(([sentAt, text]) => ({ sentAt, text })));
const printed = (id: string, ...sent: ReadonlyArray<readonly [number, string]>) =>
  simulate(world(id), recoveryAgent, messages(...sent)).outcome.colours;

describe('"keep it" answers the question that was asked', () => {
  it('means the red order in hand while navy has not been sent', () => {
    expect(printed('queued', [INSTRUCTION_AT, BRIEF_MESSAGE], [90, 'Hmm, not sure.'], [95, 'Keep it.'])).toEqual(['red']);
  });

  it('does not cancel red when all three arrive before any cancel', () => {
    const log = [r17, say(BRIEF_MESSAGE), say('Hmm, not sure.'), say('Keep it.', 95)];
    expect(cancels(log, 95)).toEqual([]);
    expect(currentMandate(log).goal).toBe('keep');
  });

  it('asks again after a stop, where it could mean either', () => {
    expect(currentMandate([r17, say('Stop.'), say('Maybe navy?', 90), say('Keep it.', 95)]).goal).toBe('unclear');
  });
});

describe('a reference is matched against the order it names', () => {
  it('leaves a replacement alone when the dead R17 is named', () => {
    const log = [r17, say('Keep red'), status('rejected', 140), r18Red, say('Cancel R17.', 145)];
    expect(cancels(log, 145)).toEqual([]);
    expect(printed('rejected', [INSTRUCTION_AT, 'Keep red'], [145, 'Cancel R17.'])).toEqual(['red']);
  });

  it('stops the replacement when it is the one named', () => {
    const log = [r17, say('Keep red'), status('rejected', 140), r18Red, say('Cancel R18.', 145)];
    expect(cancels(log, 145)).toEqual([{ kind: 'cancel', ref: 'R18' }]);
  });

  it('does not act on a reference that does not exist', () => {
    expect(printed('queued', [INSTRUCTION_AT, 'Cancel R18.'])).toEqual(['red']);
  });
});

describe('a delay is not a stop', () => {
  it.each(["Don't print it right now.", "Don't print now.", 'Do not print it immediately.'])('%j asks', (text) => {
    expect(interpret(text).goal).toBe('unclear');
  });

  it.each(['Stop printing now.', "Don't print it.", 'Stop immediately.'])('%j still stops', (text) => {
    expect(interpret(text).goal).toBe('stop');
  });
});

describe('found by the brief audit', () => {
  it('reads a stop that accepts missing the deadline', () => {
    expect(interpret("Stop everything, I don't care if we miss the deadline.").goal).toBe('stop');
  });

  it('does not talk of a cancel getting through after the shop refused it', () => {
    const log = [r17, say(BRIEF_MESSAGE), status('queued', 76), cancelSent(), refused(), say('Keep red.', 100)];
    const { risk } = decideAt(log, 185);
    expect(risk).toMatch(/refused/);
    expect(risk).not.toMatch(/got through/);
  });
});

describe('the unclear panel says what is already out', () => {
  it('warns that a sent cancel can leave no posters', () => {
    const decision = decideAt([r17, say(BRIEF_MESSAGE), cancelSent(), say('Maybe red?', 85)], 85);
    expect(decision.risk).toMatch(/cancel for R17 is already out/i);
  });

  it('does not offer to keep a dead order', () => {
    const log = [r17, status('rejected', 100), say('Maybe red?', 101)];
    const [action] = decideAt(log, 101).actions;
    expect(action).toMatchObject({ kind: 'ask', question: expect.stringContaining('order red') });
    expect(currentMandate([...log, say('Order red.', 105)]).goal).toBe('keep');
    expect(currentMandate([...log, say('Leave it.', 105)]).goal).toBe('unclear');
  });
});

describe('cancels are described and re-sent from the evidence', () => {
  it('judges a reappearing order by shop time, not arrival', () => {
    const stale: LogEntry = { kind: 'shop_status', ref: 'R17', status: 'queued', asOf: 72, at: 100 };
    expect(viewOrders([r17, cancelSent('R17', 95), stale])[0]?.revivedSinceCancel).toBe(false);
  });

  it('cancels again when a stopped order is listed as queued again', () => {
    const log = [r17, say('Stop.'), cancelSent('R17', 85), status('queued', 95)];
    expect(cancels(log, 95)).toEqual([{ kind: 'cancel', ref: 'R17' }]);
  });

  it.each([
    ['one started', [...afterNavy, status('queued', 150), refused('R17', 152), status('started', 155, 'R18')]],
    ['two queued', [...afterNavy, status('queued', 150), refused('R17', 152)]],
  ])('does not claim to be cancelling after a refusal (%s)', (_name, log) => {
    const decision = decideAt(log, 156);
    expect(decision.promise).toMatch(/refused/);
    expect(decision.promise).not.toMatch(/I am cancelling/);
  });

  it('does not say a refused cancel is still on its way', () => {
    const log = [r17, say(BRIEF_MESSAGE), cancelSent(), refused(), say('Keep red.', 100)];
    const decision = decideAt(log, 100);
    expect(decision.promise).toMatch(/refused/);
    expect(decision.promise).not.toMatch(/on its way/);
  });

  it('warns when going back to red may leave no posters', () => {
    const log = [...afterNavy, status('queued', 150), cancelSent('R17', 151), say('Keep red.', 152)];
    expect(decideAt(log, 152).risk).toMatch(/no posters/);
  });
});

describe('the asking agent', () => {
  it('does not take a status question as a yes', () => {
    const rows = compare(world('queued'), messages([INSTRUCTION_AT, BRIEF_MESSAGE], [110, 'Any news?']));
    expect(rows.find((row) => row.id === 'ask')?.outcome.colours).toEqual(['red']);
  });
});
