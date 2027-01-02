/**
 * Reads the other things a follow-up asks to change: how many, what size, what to add. It changes
 * nothing. What it finds is shown with buttons, and a person presses one.
 */
import { productOf } from './catalog.ts';
import type { Message, Order } from './types.ts';

export interface Revision { readonly quantity?: number; readonly more?: number; readonly size?: string; readonly extras: readonly string[] }

const UNIT = '(?:copies|copy|pieces?|pcs|prints?|posters?|shirts?|t-?shirts?|tees?|totes?|bags?|mugs?|stickers?|cards?|banners?|units?)';
const SET = [
  new RegExp(`\\b(?:quantity|qty|number of \\w+|change (?:my |the )?order)\\b[^.?!]{0,30}?\\bto (\\d{1,5})\\b`),
  new RegExp(`\\b(?:make (?:it|that)|change (?:it )?to|how about|i (?:need|want)|only|just|need)\\s+(\\d{1,5})\\s*${UNIT}\\b`),
  new RegExp(`\\b(\\d{1,5})\\s*${UNIT}\\s+(?:instead|now|total|in total)\\b`),
  /\b(?:make (?:it|that))\s+(\d{1,5})(?=\s*(?:$|[.!?,]|instead|please|pls|total|with|and|in)\b|\s*$|[.!?,])/,
  /\bfrom \d{1,5} to (\d{1,5})\b/,
  /\b(?:change|reduce|increase|lower|raise|cut|bump)(?: (?:it|that|this|the order))? to (\d{1,5})\b(?!\s*(?:min|hour|day|week|am\b|pm\b|:))/,
  /\b(?:can|could|may) (?:i|we) (?:have|get) (\d{1,5})\b(?!\s*(?:min|hour|day|week|am\b|pm\b|:))/,
];
/** "10 more minutes" is about time, not copies. */
const TIME = '(?!\\s*(?:more\\s+)?(?:min|mins|minutes?|hours?|hrs?|days?|weeks?)\\b)';
const MORE = new RegExp(`\\b(?:add|plus|extra|another)\\s+(\\d{1,4})\\b${TIME}|\\b(\\d{1,4})\\s+(?:more|extra|additional)\\b${TIME}`);
/** A bare count of things is a total, unless it was "more". */
const COUNT = new RegExp(`\\b(\\d{1,5})\\s*${UNIT}\\b`);
const SIZE = /\b(a[0-6]|xxs|xs|xxl|xl|[2-5]xl)\b|\bsize\s+(s|m|l|small|medium|large)\b|\b(bigger|larger|smaller)\b/;
const EXTRAS: readonly (readonly [RegExp, string])[] = [
  [/\bmatte?\b/, 'matte finish'], [/\bgloss(y)?\b/, 'gloss finish'], [/\blaminat\w*/, 'lamination'], [/\b(double|both)[- ]sided?\b|\bon both sides\b/, 'print on both sides'],
  [/\bfold(ed|ing)?\b/, 'folding'], [/\b(eyelets?|grommets?)\b/, 'eyelets'], [/\brounded? corners?\b/, 'rounded corners'], [/\b(gift ?wrap\w*|packag\w+)\b/, 'packaging'],
  [/\b(deliver(y|ed)?|ship(ping)?)\b/, 'delivery'], [/\b(rush|urgent|asap|express)\b/, 'rush'],
];
/** An add-on must be asked for: praising the packaging is not ordering it. */
const REQUEST = /\b(add|with|want|need|can|could|make|please|pls|include|also|possible|how about)\b/;
/** "No lamination" and a question about one are not a request for it. */
const NOT = /\b(no|not|never|don'?t|do not|without)\b|n't\b/;
const ASKING = /^\s*(do|does|are|how much|how long|what|when|where|why)\b/;

/** `item` is what the order is for, so that "make it 50 lanyards" counts like "50 mugs". */
export function readRevision(text: string, item?: string): Revision | null {
  const words = text.toLowerCase().replace(/’/g, "'").replace(/(\d),(?=\d{3}\b)/g, '$1') // "1,000" is a thousand
    .replace(item ? new RegExp(`\\b${item.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(e?s)?\\b`, 'g') : /$^/, 'pieces');
  // "Double it" names no figure: the card asks, and the job waits.
  if (/\b(double|triple|halve|half) (it|that|the (order|quantity|number))\b/.test(words) && !NOT.test(words)) return { extras: [/\bhal/.test(words) ? 'half as many' : 'more copies (say how many)'] };
  if (NOT.test(words)) return null;
  // "When you print, make it 50" starts like a question and is a request.
  if (ASKING.test(words) && !SET.some((p) => p.test(words)) && !MORE.test(words)) return null;
  const set = SET.map((p) => p.exec(words)?.[1]).find(Boolean);
  const plus = MORE.exec(words);
  const count = set || plus ? undefined : COUNT.exec(words)?.[1];
  const more = set ? undefined : Number(plus?.[1] ?? plus?.[2]) || undefined;
  const found = SIZE.exec(words);
  const size = found ? (found[1] ?? found[2] ?? found[3])!.toUpperCase() : undefined;
  const extras = REQUEST.test(words) ? EXTRAS.filter(([p]) => p.test(words)).map(([, name]) => name) : [];
  const quantity = Number(set ?? count) || undefined;
  if (!quantity && !more && !size && !extras.length) return null;
  return { ...(quantity ? { quantity } : {}), ...(more ? { more } : {}), ...(size ? { size } : {}), extras };
}
/** Words a plain finishing request is made of. Anything else in the message may be a second, unread request. */
const PLAIN = /\b(add|with|want|need|can|could|would|like|make|do|get|have|be|you|we|i|i'd|it|them|these|those|this|that|my|me|the|a|an|some|to|and|both|on|in|half|for|all|each|of|your|too|also|as|well|possible|how|about|include|please|pls|hi|hello|ok|okay|thanks|thank|order|job|matte?|gloss(y)?|finish(ing)?|laminat\w*|fold(ed|ing)?|eyelets?|grommets?|rounded?|corners?|gift|wrap\w*|packag\w+|deliver\w*|ship(ping)?)\b/g;
export const onlyFinishing = (text: string): boolean => !/\p{L}|\p{N}/u.test(text.toLowerCase().replace(/’/g, "'").replace(PLAIN, ' '));
export const describe = (r: Revision): string => [
  r.quantity ? `${r.quantity} in total` : '', r.more ? `${r.more} more` : '', r.size ? `size ${r.size}` : '', ...r.extras,
].filter(Boolean).join(', ');

/** Every decision is announced the same way: that it is automatic, what was decided, and why in plain words. */
export const AUTO = 'This is an auto-generated message from Klərvoians.';
export const DECIDED = 'The decision is set as:';
/** Answered changes carry their own wording. Quantity and add-ons are answered apart; the last closes both. */
export const QUANTITY_ANSWERED = 'The quantity change is decided:';
export const EXTRAS_ANSWERED = 'The add-on change is decided:';
export const ANSWERED = 'The change is decided:';
export const notice = (head: string, what: string, why: string) => `${AUTO}\n${head} ${what}\nWhy: ${why}`;
/** Everything the customer has asked of this kind that nobody has answered, oldest first and merged. */
export function openRevision(order: Order, messages: readonly Message[]): (Revision & { readonly at: number; readonly rest?: boolean }) | null {
  let quantity: number | undefined;
  let more: number | undefined;
  let size: string | undefined;
  let extras: readonly string[] = [];
  let at = 0;
  let rest = false;
  for (const m of messages) {
    if (m.thread !== order.id) continue;
    const auto = m.text.startsWith(AUTO);
    const all = (auto && m.text.includes(ANSWERED)) || (m.from === order.customer && !auto && /\b(never ?mind|leave it|keep it( as it (is|was))?)\b/i.test(m.text));
    if (all || (auto && m.text.includes(QUANTITY_ANSWERED))) { quantity = undefined; more = undefined; }
    if (all || (auto && m.text.includes(EXTRAS_ANSWERED))) { size = undefined; extras = []; rest = false; }
    if (auto || m.from !== order.customer) continue;
    const read = readRevision(m.text, productOf(order.product ?? '').name);
    if (!read) continue;
    if (read.quantity || read.more) { quantity = read.quantity; more = read.more; }
    size = read.size ?? size;
    extras = [...new Set([...extras, ...read.extras])];
    at = m.at;
    if (read.extras.length && !read.size && !read.quantity && !read.more) rest ||= !onlyFinishing(m.text);
  }
  if (quantity === order.quantity) quantity = undefined;
  if (!quantity && !more && !size && !extras.length) return null;
  return { ...(quantity ? { quantity } : {}), ...(more ? { more } : {}), ...(size ? { size } : {}), extras, at, ...(rest ? { rest } : {}) };
}
