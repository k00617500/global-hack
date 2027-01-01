import { INK_WORDS } from '../data/inkwords.ts';
import { MODEL, SCORES } from '../data/reader.ts';

/**
 * Two small readers, trained by training/train.py and run here on the device. One counts letter groups, the
 * other is a convolutional network over letters. Together they say how likely a message is a request about
 * the job, in any language they learned. They can only make Klərvoians stop and ask. They never change an order.
 */
export const MEANINGS = ['change', 'keep', 'stop', 'pause', 'go', 'problem', 'talk'] as const;
export type Meaning = (typeof MEANINGS)[number];
const BUCKETS = 4096;
const CHARS = 256;
const DIM = 12;
const FILTERS = 48;
const LONG = 96;

const clean = (text: string) => ` ${text.normalize('NFKC').toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{M}\p{N}']+/gu, ' ').trim()} `;
function fnv(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}
interface Packed { readonly s: number; readonly d: string }
const unpack = ({ s, d }: Packed) => Float32Array.from(atob(d), (c) => ((c.charCodeAt(0) << 24) >> 24) * s);
const load = () => ({ lin: unpack(MODEL.lin), emb: unpack(MODEL.emb), conv: MODEL.conv.map((c) => ({ w: c.w, k: unpack(c.k), b: c.b })), out: unpack(MODEL.out) });
let weights: ReturnType<typeof load> | undefined;
function soft(x: readonly number[]) {
  const top = Math.max(...x);
  const e = x.map((v) => Math.exp(v - top));
  const all = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / all);
}
/** How likely each meaning is. */
export function meaning(text: string): readonly number[] {
  const m = (weights ??= load());
  const letters = [...clean(text.slice(0, 300))];
  const seen = new Set<number>();
  for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= letters.length; i++) seen.add(fnv(letters.slice(i, i + n).join('')) % BUCKETS);
  const size = 1 / Math.sqrt(seen.size);
  const counted = MEANINGS.map((_, c) => { let sum = MODEL.linBias[c]!; for (const b of seen) sum += m.lin[c * BUCKETS + b]! * size; return sum; });
  const codes = Array.from({ length: LONG }, (_, i) => (i < letters.length ? 1 + (fnv(letters[i]!) % (CHARS - 1)) : 0));
  const found = m.conv.flatMap(({ w, k, b }) => Array.from({ length: FILTERS }, (_, f) => {
    let best = 0;
    for (let at = 0; at + w <= LONG; at++) {
      let sum = b[f]!;
      for (let d = 0; d < DIM; d++) for (let j = 0; j < w; j++) sum += k[(f * DIM + d) * w + j]! * m.emb[codes[at + j]! * DIM + d]!;
      if (sum > best) best = sum;
    }
    return best;
  }));
  const wide = found.length;
  const shaped = MEANINGS.map((_, c) => found.reduce((sum, v, i) => sum + v * m.out[c * wide + i]!, MODEL.outBias[c]!));
  const a = soft(counted);
  const b = soft(shaped);
  return a.map((v, i) => (v + b[i]!) / 2);
}
export interface Sense { readonly likely: Meaning; readonly share: number; readonly worry: number; readonly tone: 'calm' | 'unhappy' }
export function sense(text: string): Sense {
  const p = meaning(text);
  const at = p.indexOf(Math.max(...p));
  const worry = 1 - p[4]! - p[6]!;
  return { likely: MEANINGS[at]!, share: p[at]!, worry, tone: p[5]! > 0.5 ? 'unhappy' : 'calm' };
}
/** Whether a message should hold the press until a person has said what they meant. */
export const worrying = (text: string) => /\p{L}{2}|\p{Lo}/u.test(text) && sense(text).worry >= SCORES.cut;

const latin = /^[\p{Script=Latin}' -]+$/u;
/** The shop's inks named in a message, in any of the languages above. */
export function inksNamed(text: string): readonly string[] {
  const words = clean(text);
  return Object.entries(INK_WORDS).filter(([, names]) => names.some((n) => (latin.test(n) ? words.includes(` ${n} `) : words.includes(clean(n).trim())))).map(([ink]) => ink);
}
