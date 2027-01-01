import { beforeEach, describe, expect, it, vi } from 'vitest';
import { restoreProfile } from '../src/shop/restore.ts';
import * as store from '../src/shop/store.ts';

const held = new Map<string, string>();
beforeEach(() => {
  held.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v), removeItem: (k: string) => void held.delete(k) });
});

describe('restoring a copy', () => {
  it('brings back every picture, newest first', async () => {
    const designs = Array.from({ length: 8 }, (_, i) => ({ name: `Picture ${i}`, image: 'data:image/png;base64,AAAA', width: 10, height: 10, inks: [], coverage: 0 }));
    const copy = new Blob([JSON.stringify({ person: 'Rae Lim', role: 'customer', designs })]);
    const { person, designs: count } = await restoreProfile(copy);
    expect(count).toBe(8);
    expect(store.current().designs.filter((d) => d.owner === person.id).map((d) => d.name)).toEqual(designs.map((d) => d.name));
  });
});
