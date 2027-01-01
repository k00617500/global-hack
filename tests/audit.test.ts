// Cases found by the adversarial audit against the brief.
import { describe, expect, it } from 'vitest';
import { BRIEF_MESSAGE, INSTRUCTION_AT, WORLDS } from '../src/data/worlds.ts';
import { interpret } from '../src/engine/interpret.ts';
import { currentMandate } from '../src/engine/mandate.ts';
import { decide, recoveryAgent } from '../src/engine/policy.ts';
import { compare, optionsFor } from '../src/engine/score.ts';
import { simulate } from '../src/engine/simulate.ts';
import { DEFAULT_TIMING, type LogEntry, type ShopStatus } from '../src/engine/types.ts';

const r17: LogEntry = { kind: 'order_sent', at: 60, ref: 'R17', colour: 'red' };
const r18: LogEntry = { kind: 'order_sent', at: 140, ref: 'R18', colour: 'navy' };
const say = (text: string, at = INSTRUCTION_AT): LogEntry => ({ kind: 'instruction', at, sentAt: at, text });
const status = (value: ShopStatus, at: number, ref = 'R17'): LogEntry => ({
  kind: 'shop_status',
  ref,
  status: value,
  asOf: at,
  at,
});
const cancelSent = (ref = 'R17', at = 78): LogEntry => ({ kind: 'cancel_sent', at, ref });
const decideAt = (log: LogEntry[], now: number) => decide(log, now, DEFAULT_TIMING);
const afterNavy = [r17, say(BRIEF_MESSAGE), cancelSent(), status('rejected', 140), r18];
const world = (id: string) => {
  const found = WORLDS.find((w) => w.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};
const printed = (id: string, ...followUps: ReadonlyArray<readonly [number, string]>) =>
  simulate(
    world(id),
    recoveryAgent,
    optionsFor([
      { sentAt: INSTRUCTION_AT, text: BRIEF_MESSAGE },
      ...followUps.map(([sentAt, text]) => ({ sentAt, text })),
    ]),
  ).outcome.colours;

describe('"leave it as it is" after a switch', () => {
  it.each(['Keep it as is.', 'Keep it as it is.', "Don't change it.", "Don't change.", "Don't switch.", 'Do not switch.'])(
    '%j does not cancel the navy order',
    (text) => {
      const decision = decideAt([...afterNavy, say(text, 143)], 143);
      expect(decision.actions.filter((a) => a.kind !== 'ask')).toEqual([]);
    },
  );

  it('still means red when navy was never asked for', () => {
    expect(interpret("Don't switch.").goal).toBe('keep');
    expect(interpret('Keep it as is.').goal).toBe('keep');
  });

  it('answers the question it prompts', () => {
    const log = [...afterNavy, say('Keep it as is.', 143)];
    expect(decideAt(log, 143).actions[0]).toMatchObject({ kind: 'ask', question: expect.stringContaining('navy order') });
    expect(currentMandate([...log, say('Leave it as it is.', 150)]).goal).toBe('switch');
  });
});

describe('thanks and status questions', () => {
  it.each(['Great, thank you!', 'ok', 'Yes', 'Any news?', "I'm waiting."])('%j leaves the switch in place', (text) => {
    expect(currentMandate([say(BRIEF_MESSAGE), say(text, 100)]).goal).toBe('switch');
    expect(printed('rejected', [100, text])).toEqual(['navy']);
  });

  it.each(['No.', 'Wait.', 'Actually'])('%j is still a reason to ask', (text) => {
    expect(currentMandate([say(BRIEF_MESSAGE), say(text, 100)]).goal).toBe('unclear');
  });
});

describe('clear stops and switches', () => {
  it.each([
    'Cancel R17.',
    "Stop. Don't print red.",
    "Stop, I don't care about the deadline.",
    'Stop the printing.',
    'Stop immediately.',
    'Call the whole thing off.',
  ])('%j stops', (text) => {
    expect(interpret(text).goal).toBe('stop');
  });

  it.each([
    'Print navy, please.',
    'Order navy.',
    'Change the colour to navy.',
    'I want the navy one.',
    'Make it navy instead of red.',
    'Cancel the red. Make it navy.',
    "Switch to navy if it's not too late.",
    'Navy na lang.',
    'Yes, switch.',
  ])('%j switches', (text) => {
    expect(interpret(text).goal).toBe('switch');
  });

  it('asks when "cancel R17" arrives after R17 has been replaced', () => {
    expect(currentMandate([say(BRIEF_MESSAGE), say('Cancel R17.', 143)]).goal).toBe('unclear');
  });
});

describe('questions never cancel', () => {
  it.each([
    'Will you cancel it?',
    'Would you cancel it?',
    'Could you cancel?',
    'Can you stop?',
    'Would you go with navy?',
    'Would you use navy?',
    'Will you go navy?',
    'Navy? Would you go navy?',
  ])('%j leads to a question', (text) => {
    expect(interpret(text).goal).toBe('unclear');
  });
});

describe('a producer who accepts having no posters', () => {
  it('is honoured after the safe window', () => {
    const decision = decideAt([r17, say('Switch to navy even if we miss the deadline.', 165)], 165);
    expect(decision.actions).toEqual([{ kind: 'cancel', ref: 'R17' }]);
    expect(decision.mandate.conditions.join(' ')).toMatch(/no posters/);
  });

  it('is not given a cancel after the queue closes', () => {
    expect(decideAt([r17, say('Switch to navy even if we miss the deadline.', 185)], 185).actions).toEqual([]);
  });
});

describe('contradictory replies', () => {
  it('warns of two possible runs and cancels the order that should be dead', () => {
    const decision = decideAt([...afterNavy, status('queued', 150)], 150);
    expect(decision.headline).toContain('Two runs are possible');
    expect(decision.actions).toEqual([{ kind: 'cancel', ref: 'R17' }]);
  });

  it.each([170, 190])('does not cancel at %i, with no time left', (at) => {
    const log = [r17, status('rejected', 140), status('queued', 150), say('Switch to navy.', at)];
    expect(decideAt(log, at).actions).toEqual([]);
  });

  it('does not state "printing" as fact when another reply says rejected', () => {
    const decision = decideAt([r17, say(BRIEF_MESSAGE), status('started', 100), status('rejected', 110)], 110);
    expect(decision.headline).toContain('contradict');
    expect(decision.actions).toEqual([]);
  });
});

describe('the panel matches the evidence', () => {
  it('does not suggest a queued order never arrived', () => {
    const decision = decideAt([r17, status('queued', 100), say('Switch to navy.', 165)], 165);
    expect(decision.risk).not.toMatch(/never reached/);
  });

  it('says the shop refused the cancel', () => {
    const refused: LogEntry = { kind: 'cancel_refused', at: 90, asOf: 90, ref: 'R17' };
    for (const text of [BRIEF_MESSAGE, 'Stop.']) {
      const decision = decideAt([r17, say(text), cancelSent(), refused], 90);
      expect(`${decision.headline} ${decision.promise}`).toMatch(/refused/);
    }
  });

  it('says the replacement needed no new approval', () => {
    expect(decideAt(afterNavy, 141).promise).toContain('instruction you already gave');
  });
});

describe('a fair comparison', () => {
  it('lets the simpler agents obey stop', () => {
    const rows = compare(world('queued'), optionsFor([{ sentAt: INSTRUCTION_AT, text: 'Stop.' }]));
    expect(rows.map((row) => row.outcome.batches)).toEqual([0, 0, 0]);
  });

  it('does not let the asking agent cancel with no time to reorder', () => {
    const rows = compare(world('queued'), optionsFor([{ sentAt: INSTRUCTION_AT, text: BRIEF_MESSAGE }]));
    expect(rows.find((row) => row.id === 'ask')?.outcome.colours).toEqual(['red']);
  });

  it('times a missed navy from when it was first asked for', () => {
    const rows = compare(
      world('queued'),
      optionsFor([
        { sentAt: INSTRUCTION_AT, text: BRIEF_MESSAGE },
        { sentAt: 150, text: 'Make it navy.' },
      ]),
    );
    expect(rows.find((row) => row.id === 'ask')?.outcome.navyMissed).toBe(true);
  });
});
