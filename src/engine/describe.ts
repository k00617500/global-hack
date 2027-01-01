// Turns the agent's log into lines a person can read, saying how each message was treated.
import { formatClock } from './clock.ts';
import { historyFromLog } from './mandate.ts';
import { viewOrders } from './orders.ts';
import type { LogEntry } from './types.ts';

export type Source = 'Agent' | 'Producer' | 'Shop' | 'Index';
export type Tone = 'plain' | 'used' | 'ignored' | 'alert';

export interface LogLine {
  readonly at: number;
  readonly source: Source;
  readonly text: string;
  readonly note: string;
  readonly tone: Tone;
}

function line(at: number, source: Source, text: string, note = '', tone: Tone = 'plain'): LogLine {
  return { at, source, text, note, tone };
}

function describeStatus(log: readonly LogEntry[], index: number, entry: Extract<LogEntry, { kind: 'shop_status' }>): LogLine {
  const before = log.slice(0, index);
  const stateOf = (entries: readonly LogEntry[]) => viewOrders(entries).find((o) => o.ref === entry.ref)?.state;
  const state = stateOf(log.slice(0, index + 1));
  const text = `${entry.ref} is ${entry.status}, as of ${formatClock(entry.asOf)}.`;

  const newerKnown = before.some((e) => e.kind === 'shop_status' && e.ref === entry.ref && e.asOf >= entry.asOf);
  if (state === 'conflict') return line(entry.at, 'Shop', text, 'Contradicts an earlier reply', 'alert');
  if (newerKnown && state === stateOf(before)) {
    return line(entry.at, 'Shop', text, 'Ignored: not newer than what I already know', 'ignored');
  }
  return line(entry.at, 'Shop', text, 'Used', 'used');
}

export function describeLog(log: readonly LogEntry[]): readonly LogLine[] {
  const read = historyFromLog(log);
  const deciding = read.filter((item) => item.changed).at(-1);

  return log.map((entry, index) => {
    switch (entry.kind) {
      case 'order_sent':
        return line(entry.at, 'Agent', `Sent order ${entry.ref}: 80 ${entry.colour} posters.`);
      case 'cancel_sent':
        return line(entry.at, 'Agent', `Asked the shop to cancel ${entry.ref}.`);
      case 'question_sent':
        return line(entry.at, 'Agent', `Asked the producer: ${entry.question}`);
      case 'index_lookup': {
        const orderedAt = log.find((e) => e.kind === 'order_sent' && e.ref === entry.ref)?.at ?? 0;
        const stale = entry.indexedAt < orderedAt;
        return line(
          entry.at,
          'Index',
          `${entry.found ? 'Lists' : 'No record of'} ${entry.ref}. Index last updated ${formatClock(entry.indexedAt)}.`,
          stale ? 'No information: older than the order' : 'Not proof of the order’s fate',
          'ignored',
        );
      }
      case 'instruction': {
        const said = `“${entry.text}”`;
        if (!read.find((item) => item.message === entry)?.changed) {
          return line(entry.at, 'Producer', said, 'Not an instruction: changes nothing', 'ignored');
        }
        if (entry !== deciding?.message) return line(entry.at, 'Producer', said, 'Replaced by a later message', 'ignored');
        return deciding.standing.mandate.goal === 'unclear'
          ? line(entry.at, 'Producer', said, 'Unclear: ask, change nothing', 'alert')
          : line(entry.at, 'Producer', said, 'Sets the goal', 'used');
      }
      case 'shop_status':
        return describeStatus(log, index, entry);
      case 'cancel_ack':
        return line(entry.at, 'Shop', `Cancel request for ${entry.ref} received.`, 'Acknowledgement, not a final answer');
      case 'cancel_refused':
        return line(entry.at, 'Shop', `Cancel for ${entry.ref} refused.`, 'Does not mean the order is dead', 'alert');
    }
  });
}
