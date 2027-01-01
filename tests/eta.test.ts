import { describe, expect, it, vi } from 'vitest';

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
const { current, sendTestOrder, advance, isTest } = await import('../src/shop/store.ts');
const { etaOf } = await import('../src/shop/eta.ts');

describe('production estimate', () => {
  it('adds up press time, and says nothing is left once printed', () => {
    sendTestOrder();
    const id = current().orders.find(isTest)!.id;
    const order = () => current().orders.find((o) => o.id === id)!;
    const waiting = etaOf(current(), order(), Date.now())!;
    expect(waiting.steps.some((s) => s.label === 'Printing 20')).toBe(true);
    expect(waiting.at).toBeGreaterThan(Date.now());
    for (const o of current().orders.filter((o) => o.stage === 'printing')) advance(o.id, 'printing'); // free the one press
    advance(id, 'queued');
    expect(etaOf(current(), order(), Date.now())!.steps[0]!.label).toBe('Still to print and check');
    advance(id, 'printing');
    expect(etaOf(current(), order(), Date.now())!.headline).toBe('Printed and ready to collect');
  });
});

describe('a live order on the press', () => {
  it('keeps one finish time while the clock moves towards it', async () => {
    const { canonical } = await import('../src/engine/operation.ts');
    const { stageOf } = await import('../src/shop/run.ts');
    const sentAt = 1_000_000_000;
    const order = { ...current().orders[0]!, id: 'LT-LIVE', quantity: 400, stage: 'live' as const, notes: [], live: { sentAt, config: canonical('started'), inputs: [] } };
    expect(stageOf(order, sentAt + 60_000)).toBe('printing');
    const first = etaOf(current(), order, sentAt + 60_000)!.at;
    expect(first).toBeDefined();
    expect(etaOf(current(), order, sentAt + 100_000)!.at).toBe(first);
    expect(etaOf(current(), order, sentAt + 86_400_000)?.at).toBeUndefined();
  });
});
