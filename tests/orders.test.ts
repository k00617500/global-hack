import { describe, expect, it } from 'vitest';
import { viewOrders } from '../src/engine/orders.ts';
import type { LogEntry, ShopStatus } from '../src/engine/types.ts';

const sent: LogEntry = { kind: 'order_sent', at: 60, ref: 'R17', colour: 'red' };
const status = (value: ShopStatus, asOf: number, at = asOf): LogEntry => ({
  kind: 'shop_status',
  ref: 'R17',
  status: value,
  asOf,
  at,
});
const stateOf = (...entries: LogEntry[]) => viewOrders([sent, ...entries])[0]?.state;

describe('viewOrders', () => {
  it('is unknown until the shop says something', () => {
    expect(stateOf()).toBe('unknown');
  });

  it('ignores an index that predates the order', () => {
    expect(stateOf({ kind: 'index_lookup', at: 76, ref: 'R17', indexedAt: 50, found: false })).toBe('unknown');
  });

  it('does not let a late queued reply undo a newer start', () => {
    expect(stateOf(status('started', 100), status('queued', 72, 150))).toBe('started');
  });

  it('gives the same answer whatever order messages arrive in', () => {
    expect(stateOf(status('queued', 72, 150), status('started', 100, 151))).toBe('started');
  });

  it('keeps the run counted as started even if a newer queued follows', () => {
    expect(stateOf(status('started', 100), status('queued', 105))).toBe('started');
  });

  it('flags contradicting final replies instead of trusting either', () => {
    const [order] = viewOrders([sent, status('rejected', 100), status('started', 110)]);
    expect(order?.state).toBe('conflict');
    expect(order?.everStarted).toBe(true);
  });

  it('flags a queued reply that is newer than a rejection', () => {
    expect(stateOf(status('rejected', 100), status('queued', 110))).toBe('conflict');
  });

  it('uses the latest final reply, not the earliest one, when replies arrive out of order', () => {
    expect(stateOf(status('rejected', 100), status('queued', 110), status('cancelled', 120))).toBe('cancelled');
    expect(stateOf(status('cancelled', 120), status('queued', 110), status('rejected', 100))).toBe('cancelled');
  });

  it('never treats an acknowledgement or a refused cancel as the order being dead', () => {
    expect(stateOf({ kind: 'cancel_ack', at: 90, asOf: 90, ref: 'R17' })).toBe('unknown');
    expect(stateOf({ kind: 'cancel_refused', at: 90, asOf: 90, ref: 'R17' })).toBe('unknown');
  });
});
