/**
 * The scenario chat's answers: what a model read in a message, checked field by field before any of it is used.
 * It only fills in a test case on the front page. It never places, cancels or changes an order.
 */
import { HEX, INK_NAMES, itemId } from './catalog.ts';

export interface Told { readonly product?: string; readonly ink?: string; readonly revision?: string; readonly at?: number; readonly press?: string; readonly quantity?: number }
export interface Guided { readonly reply: string; readonly told: Told }

/** Where Edit goes back to: the latest moment, up to the current one, from before that line was said. */
export function beforeLine(logs: readonly number[], at: number, line: number): number {
  for (let i = at; i > 0; i--) if (logs[i]! <= line) return i;
  return 0;
}

export function parseGuide(text: string, presses: readonly string[]): Guided | undefined {
  let raw: Record<string, unknown>;
  try {
    // Some models wrap their JSON in a code fence.
    raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Record<string, unknown>;
  } catch { return undefined; }
  const word = (key: string, most: number) => (typeof raw[key] === 'string' ? (raw[key] as string).trim().slice(0, most) : '');
  const said = word('ink', 20).toLowerCase();
  const product = word('product', 80) ? itemId(word('product', 80)) : undefined;
  const ink = HEX.test(said) ? said : INK_NAMES.find((n) => n.toLowerCase() === said);
  const revision = word('change', 200);
  const seconds = typeof raw.seconds === 'number' && Number.isFinite(raw.seconds) ? Math.max(5, Math.min(100, Math.round(raw.seconds))) : undefined;
  const quantity = typeof raw.quantity === 'number' && Number.isFinite(raw.quantity) && raw.quantity >= 1 ? Math.min(10_000, Math.round(raw.quantity)) : undefined;
  const press = presses.find((p) => p === raw.press);
  const told: Told = { ...(product ? { product } : {}), ...(ink ? { ink } : {}), ...(revision ? { revision } : {}), ...(seconds ? { at: seconds } : {}), ...(press ? { press } : {}), ...(quantity ? { quantity } : {}) };
  const reply = word('reply', 500);
  return reply || Object.keys(told).length ? { reply, told } : undefined;
}
