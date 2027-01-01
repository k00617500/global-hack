import { describe, expect, it } from 'vitest';
import { interpret, type Goal } from '../src/engine/interpret.ts';

const BRIEF = 'Switch to navy if you still can. If red has started, keep it. We can only afford one run.';

const cases: ReadonlyArray<readonly [string, Goal]> = [
  [BRIEF, 'switch'],
  ['Make it navy.', 'switch'],
  ["I'd prefer navy", 'switch'],
  ['Navy please, but only if red hasn’t started.', 'switch'],
  ['Can you switch to navy?', 'switch'],
  ['Switch to navy if you can, otherwise keep red.', 'switch'],
  ['Cancel the red and switch to navy.', 'switch'],
  ["Don't print red, switch to navy.", 'switch'],
  ["Don't stop, switch to navy.", 'switch'],
  ['Stop, even if we miss the deadline.', 'stop'],
  ['Stop even if we miss the deadline. No navy either.', 'stop'],
  ['Cancel everything.', 'stop'],
  ['Call it off.', 'stop'],
  ["Don't switch to navy.", 'keep'],
  ['Actually keep red, not navy.', 'keep'],
  ['Forget the navy, stick with red.', 'keep'],
  // "Don't cancel" is not "I want red": after a switch, reading it as keep would cancel the navy order.
  ['Do not cancel anything.', 'unclear'],
  ['Keep red. Navy was a mistake.', 'unclear'],
  ['Stop. I know navy was my idea.', 'unclear'],
  ['Maybe navy?', 'unclear'],
  ['What about navy?', 'unclear'],
  ['Should we do navy', 'unclear'],
  ['Make it blue.', 'unclear'],
  ['', 'unclear'],
  // Negations must never read as a request: each of these would otherwise cancel an order.
  ["Don't make it navy.", 'keep'],
  ["Don't go with navy.", 'keep'],
  ["We can't do navy.", 'keep'],
  ["Navy won't work.", 'keep'],
  ['I do not like navy.', 'keep'],
  ['Ignore the navy idea.', 'keep'],
  ['Navy is off the table.', 'keep'],
  ["I don't want to cancel.", 'unclear'],
  ["I don't want to stop the run.", 'unclear'],
  ['Can we afford navy?', 'unclear'],
  ["It's too late to cancel, leave it.", 'unclear'],
  ["You can't cancel it now.", 'unclear'],
  ['Nobody should cancel this.', 'unclear'],
  ['Cancel the cancel.', 'unclear'],
  ['Why not navy', 'unclear'],
  ["Don't you think navy looks better", 'unclear'],
  ['Switch to navy. Actually no.', 'unclear'],
  ['Stop. Never mind.', 'unclear'],
  ['Huwag na navy', 'keep'],
  // Filipino: "just make it navy".
  ['Navy na lang', 'switch'],
  ["If red hasn't started switch to navy", 'switch'],
  ['No, switch to navy.', 'switch'],
  ['Not red, navy.', 'switch'],
  ['Yes, go ahead with navy.', 'switch'],
  ['Please stop.', 'stop'],
  ['Stop the run even if it means no posters.', 'stop'],
];

// Sentences that mean "don't", "not yet", "only if I confirm" or "I take that back".
// None of them may start something that cannot be undone.
const MUST_NOT_ACT = [
  'Stop the switch to navy.',
  'Hold off on the switch to navy.',
  'Keep navy out of it.',
  'Switch from navy to red.',
  'They want navy. I want red.',
  'I want anything but navy.',
  'I refuse to go navy.',
  'I doubt we need navy.',
  'Switch to navy only if the client confirms.',
  "Switch to navy, don't cancel until you hear from me",
  'Use navy next time.',
  "Switch to navy. Don't.",
  'Switch to navy. Hold on.',
  'Switch to navy. Actually red.',
  'Ayoko mag switch to navy',
  'Stop worrying, red is fine.',
  'Cancel the switch.',
  'Stop the cancellation.',
  'Cancel that, keep going.',
  'Cancel my last message.',
  'Cancel nothing.',
  'Cancel only if the client calls.',
  "Stop. Actually don't.",
  'Stop was a mistake, print it.',
  "Don't print a second batch.",
  "Don't print more than 80.",
  'Do not print twice.',
  'Stop, leave it alone.',
  'Switch to navy?',
  'No switch to navy',
  'Anything, but not that',
];

describe('interpret never acts on words it does not fully know', () => {
  it.each(MUST_NOT_ACT)('%j does not switch or stop', (text) => {
    expect(['keep', 'unclear']).toContain(interpret(text).goal);
  });

  it('reads the same words without apostrophes', () => {
    expect(interpret('Dont switch to navy').goal).toBe('keep');
  });

  it('acts on "can you" but asks about "can we"', () => {
    expect(interpret('Can you switch to navy?').goal).toBe('switch');
    expect(interpret('Can we switch to navy?').goal).toBe('unclear');
    expect(interpret('Could we cancel it?').goal).toBe('unclear');
  });

  it('reads an explicit change back to red', () => {
    expect(interpret('Change navy back to red.').goal).toBe('keep');
  });

  it.each([BRIEF, 'Make it navy.', 'Stop, even if we miss the deadline.', 'Keep red after all.'])(
    'asks when %j is followed by something it does not know',
    (text) => {
      expect(interpret(`${text} Unless Sam says otherwise.`).goal).toBe('unclear');
    },
  );
});

describe('interpret', () => {
  it.each(cases)('reads %j as %s', (text, goal) => {
    expect(interpret(text).goal).toBe(goal);
  });

  it('keeps the one-run limit and the condition from the brief message', () => {
    const { conditions } = interpret(BRIEF);
    expect(conditions).toContain('Keep red if the press has started');
    expect(conditions).toContain('One run only');
  });

  it('notes when stopping matters more than the deadline', () => {
    expect(interpret('Stop, even if we miss the deadline.').conditions).toContain(
      'Stopping matters more than the deadline',
    );
  });
});
