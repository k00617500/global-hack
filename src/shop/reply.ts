/** Reading what a visitor types into the scenario chat. No match means the chat asks again, never a guess. */
import { readRequest } from './advise.ts';
import { INK_NAMES, itemId } from './catalog.ts';

export const productSaid = itemId;

export function inkSaid(text: string): string | undefined {
  const words = text.toLowerCase();
  const named = INK_NAMES.filter((n) => new RegExp(`\\b${n.toLowerCase()}\\b`).test(words));
  // "Not teal" names the ink they do not want.
  if (/\b(no|not|never|don'?t|without)\b|n['’]t\b/.test(words)) return undefined;
  const hex = /#[0-9a-f]{6}\b/.exec(words)?.[0];
  if (hex) return hex;
  return named.length === 1 ? named[0] : named.length ? undefined : readRequest(`make it ${words}`)?.ink;
}
export function secondsSaid(text: string): number | undefined {
  const digits = /\d+/.exec(text)?.[0];
  const factor = /\bmin(ute)?s?\b/i.test(text) ? 60 : 1;
  return digits === undefined ? undefined : Math.max(5, Math.min(100, Number(digits) * factor));
}
export function pressSaid<T extends string>(text: string, options: readonly { readonly value: T; readonly label: string }[]): T | undefined {
  const words = text.toLowerCase().trim();
  const hits = options.filter((o) => words === o.value || (words.length > 2 && o.label.toLowerCase().includes(words)));
  return hits.length === 1 ? hits[0]!.value : undefined;
}
