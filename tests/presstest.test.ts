import { beforeAll, describe, expect, it, vi } from 'vitest';

beforeAll(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});

describe('the test print', () => {
  it('sends one order at a time and walks it to collected without a second run', async () => {
    const { advance, arm, autoStart, current, sendTestOrder, isTest } = await import('../src/shop/store.ts');
    const mine = () => current().orders.filter(isTest);
    sendTestOrder();
    sendTestOrder();
    expect(mine()).toHaveLength(1);
    const { id } = mine()[0]!;
    for (const o of current().orders.filter((x) => x.stage === 'printing')) advance(o.id, 'printing');
    vi.useFakeTimers({ now: Date.now() + 600_000 });
    expect(arm(id, 'Theo Park')).toBe(true);
    expect(arm(id, 'Theo Park')).toBe(true);
    vi.advanceTimersByTime(11_000);
    autoStart();
    expect(mine()[0]!.stage).toBe('printing');
    advance(id, 'printing');
    advance(id, 'printing');
    expect(current().messages.filter((m) => m.invoice === id)).toHaveLength(1);
    advance(id, 'ready');
    expect(mine()[0]!.stage).toBe('collected');
    sendTestOrder();
    expect(mine()).toHaveLength(2);
    vi.useRealTimers();
  });
});
