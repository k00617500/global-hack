import { describe, expect, it } from 'vitest';
import { preset, script } from '../src/shop/scenario.ts';

describe('the read-aloud story', () => {
  it('is told differently for every scenario', () => {
    const ids = ['started', 'queued', 'rejected', 'race', 'refused', 'pending', 'silent'] as const;
    for (const line of [0, 1, 2, 4]) expect(new Set(ids.map((id) => script(preset(id))[line]!.text)).size).toBe(ids.length);
  });

  it('only mentions a cancel when one was asked for, and never ahead of the replay', () => {
    for (const id of ['started', 'queued', 'rejected', 'race', 'refused', 'pending', 'silent'] as const) {
      const s = preset(id);
      const lines = script(s);
      const asked = s.lanes[0]!.run.log.some((e) => e.text.startsWith('Requested cancellation'));
      expect(lines.some((l) => l.text.includes('asked the shop to cancel'))).toBe(asked);
      expect(lines.map((l) => l.until)).toEqual([...lines.map((l) => l.until)].sort((a, b) => a - b));
    }
    // The twist starts where the turn ends. By then the event it speaks of must be in the log.
    const heard = { started: 'queued as of 09:01:12', queued: 'cancelled as of', rejected: 'rejected as of', race: 'started as of', refused: 'refused', pending: 'ack as of' } as const;
    for (const [id, words] of Object.entries(heard)) {
      const s = preset(id as keyof typeof heard);
      const event = s.lanes[0]!.run.log.find((e) => e.text.toLowerCase().includes(words));
      expect(event, id).toBeDefined();
      expect(script(s)[1]!.until, id).toBeGreaterThanOrEqual(event!.at);
    }
    // Closing time is only spoken of, or reported, once it has come.
    expect(script(preset('silent'))[1]!.until).toBeGreaterThanOrEqual(120);
    expect(script(preset('pending'))[2]!.until).toBeGreaterThanOrEqual(120);
  });
});
