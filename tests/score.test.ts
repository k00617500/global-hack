import { describe, expect, it } from 'vitest';
import { BRIEF_CASES, BRIEF_MESSAGE, INSTRUCTION_AT, WORLDS } from '../src/data/worlds.ts';
import { formatClock } from '../src/engine/clock.ts';
import { askFirst } from '../src/engine/baselines.ts';
import { describeLog } from '../src/engine/describe.ts';
import { recoveryAgent } from '../src/engine/policy.ts';
import { compare, doesWorse, optionsFor, scorecard } from '../src/engine/score.ts';
import { simulate } from '../src/engine/simulate.ts';

const options = optionsFor([{ sentAt: INSTRUCTION_AT, text: BRIEF_MESSAGE }]);
const briefWorlds = WORLDS.filter((w) => BRIEF_CASES.includes(w.id));
const totalsFor = (id: string) => scorecard(briefWorlds, options).find((row) => row.id === id)?.totals;

describe('scorecard over the three cases in the brief', () => {
  it('Recovery Agent: no duplicate, no empty doorway, no missed navy, no interruption', () => {
    expect(totalsFor('recovery')).toEqual({ duplicates: 0, noPosters: 0, printedAfterStop: 0, navyMissed: 0, interruptions: 0 });
  });

  it('reordering at once prints twice when red has started', () => {
    expect(totalsFor('reorder')?.duplicates).toBe(1);
  });

  it('asking again misses the print twice, with a 60 second answer', () => {
    expect(totalsFor('ask')).toEqual({ duplicates: 0, noPosters: 2, printedAfterStop: 0, navyMissed: 2, interruptions: 2 });
  });
});

describe('fair scoring', () => {
  const stopOptions = optionsFor([{ sentAt: INSTRUCTION_AT, text: 'Stop, even if we miss the deadline.' }]);
  const queued = WORLDS.find((w) => w.id === 'queued');
  const silent = WORLDS.find((w) => w.id === 'silent');

  it('does not count an obeyed stop as a failure', () => {
    const totals = scorecard(briefWorlds, stopOptions).find((row) => row.id === 'recovery')?.totals;
    expect(totals?.noPosters).toBe(0);
    if (!queued) throw new Error('missing world');
    expect(doesWorse(queued, stopOptions)).toBe(false);
  });

  it('still admits the silent shop case, where cancelling loses the only run', () => {
    if (!silent) throw new Error('missing world');
    expect(doesWorse(silent, options)).toBe(true);
  });

  it('does not charge a miss when navy was asked for too late to get it', () => {
    if (!queued) throw new Error('missing world');
    const late = optionsFor([{ sentAt: 165, text: 'Make it navy.' }]);
    expect(compare(queued, late).every((row) => !row.outcome.navyMissed)).toBe(true);
  });

  it('never rewrites what already happened when a follow-up is added', () => {
    if (!queued) throw new Error('missing world');
    for (const followUpAt of [90, 140, 150, 170]) {
      const first = { sentAt: INSTRUCTION_AT, text: 'Maybe navy?' };
      const alone = simulate(queued, recoveryAgent, optionsFor([first])).log;
      const followed = simulate(queued, recoveryAgent, optionsFor([first, { sentAt: followUpAt, text: BRIEF_MESSAGE }])).log;
      const before = (log: typeof alone) => log.filter((e) => e.at < followUpAt);
      expect(before(followed)).toEqual(before(alone));
    }
  });

  it('drops the scripted yes when the producer has said something else meanwhile', () => {
    if (!queued) throw new Error('missing world');
    const stopped = optionsFor([
      { sentAt: INSTRUCTION_AT, text: BRIEF_MESSAGE },
      { sentAt: 110, text: 'Stop.' },
    ]);
    const { log } = simulate(queued, askFirst, { ...stopped, producerReply: 'Yes, go ahead with navy.' });
    expect(log.filter((e) => e.kind === 'instruction')).toHaveLength(2);
  });
});

describe('the readable log', () => {
  const world = WORLDS.find((w) => w.id === 'started');

  it('marks the late queued reply as ignored', () => {
    if (!world) throw new Error('missing world');
    const lines = describeLog(simulate(world, recoveryAgent, options).log);
    const late = lines.find((l) => l.at === 150 && l.source === 'Shop');
    expect(late?.tone).toBe('ignored');
  });

  it('formats times of day', () => {
    expect(formatClock(78)).toBe('09:01:18');
    expect(formatClock(180)).toBe('09:03:00');
  });
});
