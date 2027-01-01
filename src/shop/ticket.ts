import qrcode from 'qrcode-generator';
import { basicOf, PRODUCTS, STAGE_NAMES } from './catalog.ts';
import type { Stage } from './types.ts';

/** What a scanned code shows on a phone that has never opened this shop: the order as it was when shared. */
export interface Ticket {
  readonly id: string; readonly label: string; readonly product: string; readonly quantity: number; readonly ink: string;
  /** The shop's own name for it, which another phone cannot look up. */
  readonly name?: string; readonly stage: Stage; readonly due: number; readonly total: number; readonly at: number;
}
export function encodeTicket(t: Ticket): string {
  const row = [t.id, t.label.slice(0, 40), t.product, t.quantity, t.ink.slice(0, 20), t.stage, Math.round(t.due / 60000), t.total, Math.floor(t.at / 60000), t.name?.slice(0, 24) ?? ''];
  const bytes = new TextEncoder().encode(JSON.stringify(row));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
/** Anyone can write a link, so every field is checked before it is shown. */
export function decodeTicket(code: string): Ticket | undefined {
  if (code.length > 600 || !/^[\w-]+$/.test(code)) return undefined;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)));
    const row: unknown = JSON.parse(text);
    if (!Array.isArray(row) || (row.length !== 9 && row.length !== 10)) return undefined;
    const [id, label, product, quantity, ink, stage, due, total, at, name = ''] = row as unknown[];
    const count = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
    if (typeof id !== 'string' || !/^LT-\d{1,9}$/.test(id) || typeof label !== 'string' || label.length > 40 || typeof name !== 'string' || name.length > 24 || typeof ink !== 'string' || ink.length > 20 ||
      typeof product !== 'string' || !PRODUCTS.some((p) => p.id === product) || typeof stage !== 'string' || !Object.hasOwn(STAGE_NAMES, stage) ||
      !count(quantity, 1e6) || !count(due, 1e9) || !count(total, 1e7) || !count(at, 1e9)) return undefined;
    return { id, label, product, name: name || basicOf(product).name, quantity, ink, stage: stage as Stage, due: due * 60000, total, at: at * 60000 };
  } catch { return undefined; }
}
export const ticketLink = (t: Ticket) => `${location.origin}${location.pathname}#track/${encodeTicket(t)}`;

/** Level H keeps the code readable with about a quarter of it covered, which leaves room for the logo. */
export function qrMatrix(text: string): readonly (readonly boolean[])[] {
  const qr = qrcode(0, 'H');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => qr.isDark(y, x)));
}
/** The square in the middle that is left empty for the logo. */
export const logoBox = (n: number) => {
  const size = Math.floor(n * 0.2) | 1;
  return { from: (n - size) / 2, size };
};
