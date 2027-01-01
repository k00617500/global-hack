import { beforeEach, describe, expect, it, vi } from 'vitest';
import { send } from '../src/shop/chat.ts';
import { current, resetShop } from '../src/shop/store.ts';
import { alertsFor } from '../src/shop/plan.ts';
import { stageOf } from '../src/shop/run.ts';

const latest = (id: string) => current().messages.filter((m) => m.thread === id).at(-1)!;

describe('every follow-up is received', () => {
  beforeEach(() => {
    const disk: Record<string, string> = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => disk[k] ?? null, setItem: (k: string, v: string) => { disk[k] = v; } });
    resetShop(true);
  });
  it('answers a customer whatever state the order is in, and tells the team', () => {
    for (const o of current().orders.filter((x) => !x.live)) {
      send(o.id, o.customer, 'Could you add ten more and change the delivery address');
      expect(latest(o.id).from, `${o.id} ${stageOf(o, Date.now())}`).toBe('latch');
    }
    const owner = current().people.find((p) => p.role === 'shop')!;
    expect(alertsFor(current(), owner, Date.now()).some((a) => a.text.includes('follow-up'))).toBe(true);
  });
  it('holds a waiting job for a shade or a proof', () => {
    const o = current().orders.find((x) => x.stage === 'queued' && !x.live && !x.hold)!;
    send(o.id, o.customer, 'Make it turquoise, show me a proof first');
    expect(current().orders.find((x) => x.id === o.id)!.hold).toBe('question');
  });
});
