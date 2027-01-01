import { describe, expect, it } from 'vitest';
import { preset, script } from '../src/shop/scenario.ts';

describe('the read-aloud story', () => {
  it('is told differently for every scenario', () => {
    const ids = ['started', 'queued', 'rejected', 'race', 'refused', 'pending', 'silent'] as const;
    for (const line of [0, 1, 2, 4]) expect(new Set(ids.map((id) => script(preset(id))[line]!.text)).size).toBe(ids.length);
  });
});
