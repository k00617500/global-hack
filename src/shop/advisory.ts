/**
 * Decision support for a follow-up that is not about the ink: can the run carry on, what would it add,
 * and why. It only advises. A person presses the button, and nothing here orders or stops anything.
 */
import type { Revision } from './revise.ts';
import type { Stage } from './types.ts';

/** Work done to a sheet after it leaves the press: price per piece, minutes per 100 pieces, price per job. */
const AFTER_PRESS: Readonly<Record<string, readonly [number, number, number]>> = {
  lamination: [0.3, 12, 0], 'matte finish': [0.15, 8, 0], 'gloss finish': [0.15, 8, 0], folding: [0.08, 5, 0], eyelets: [0.9, 10, 0],
  'rounded corners': [0.06, 4, 0], packaging: [0.25, 10, 0], delivery: [0, 0, 8],
};
export type Verdict = 'carry-on' | 'adjust' | 'split' | 'closed';
export interface Advice {
  readonly verdict: Verdict;
  /** Work that can be added after printing, and changes that would alter the printed piece. */
  readonly after: readonly string[];
  readonly press: readonly string[];
  readonly cost: number;
  readonly minutes: number;
  readonly title: string;
  readonly say: string;
}

/** What can be said about each change to the printed piece once the press has the job. Never a replacement. */
function late(asked: Revision, quantity: number, press: readonly string[]): string {
  const total = asked.quantity ?? (asked.more ? quantity + asked.more : undefined);
  const parts: string[] = [];
  if (total && total > quantity) parts.push(`Only the extra ${total - quantity} can go on a separate order.`);
  if (total && total < quantity) parts.push('This run cannot be made smaller now.');
  if (asked.extras.includes('rush')) parts.push('Ask the shop to move this same job up. Do not order it again.');
  const other = press.filter((x) => x !== 'rush' && x !== `${asked.quantity} in total` && x !== `${asked.more} more`);
  if (other.length) parts.push(`This run cannot change to ${other.join(', ')}. A batch like that would be an additional order, not a replacement.`);
  return parts.join(' ');
}

/** `rest` means the message also said something that was not read. */
export function advise(asked: Revision, stage: Stage, quantity: number, rest = false): Advice {
  const after = asked.extras.filter((x) => x in AFTER_PRESS);
  const press = [
    asked.quantity ? `${asked.quantity} in total` : '', asked.more ? `${asked.more} more` : '', asked.size ? `size ${asked.size}` : '',
    ...asked.extras.filter((x) => !(x in AFTER_PRESS)),
  ].filter(Boolean);
  // A job that has not printed is finished at the number now asked for.
  const count = stage === 'queued' ? asked.quantity ?? quantity + (asked.more ?? 0) : quantity;
  // Matte or gloss is the kind of lamination when both are asked for, so it is not charged twice.
  const priced = after.includes('lamination') ? after.filter((x) => !x.endsWith(' finish')) : after;
  const cost = Math.round(priced.reduce((s, x) => s + AFTER_PRESS[x]![0] * count + AFTER_PRESS[x]![2], 0) * 100) / 100;
  const minutes = Math.ceil(priced.reduce((s, x) => s + (AFTER_PRESS[x]![1] * count) / 100, 0));
  const extra = after.length ? `${after.join(', ')} (about $${cost.toFixed(2)}${minutes ? ` and ${minutes} min` : ''})` : '';
  const unread = rest ? ' The message also says something I did not read, so check it first.' : '';
  const base = { after, press, cost, minutes };
  if (stage === 'collected' || stage === 'cancelled') return { ...base, verdict: 'closed', title: 'This order is closed', say: 'Nothing can be added to this order now. Place a new one for it.' };
  if (!press.length) {
    const how = stage === 'ready' ? `It is already printed. ${extra} can still be added before it is collected.` : `Keep printing. ${extra} is added after the press, so nothing is reprinted.`;
    return { ...base, verdict: rest ? 'split' : 'carry-on', title: rest ? 'Check the message first' : 'Keep printing', say: `${how} The shop confirms it.${unread}` };
  }
  const added = extra ? ` ${extra} can be added to this one after the press.` : '';
  if (stage === 'queued') return { ...base, verdict: 'adjust', title: 'Change it before it prints', say: `It has not printed yet, so the shop can still take ${press.join(', ')} on the same order.${added}${unread}` };
  // While the press has not answered about this order, nothing else is suggested at all.
  if (stage === 'live') return { ...base, verdict: 'split', title: 'Wait for the press', say: `The press has not confirmed this order yet, so nothing else should be ordered for ${press.join(', ')}.${added}${unread}` };
  return { ...base, verdict: 'split', title: 'Keep this run going', say: `Keep this run going. ${late(asked, quantity, press)}${added}${unread}` };
}
