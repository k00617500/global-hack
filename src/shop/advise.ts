/**
 * Decision support for a change asked for in an order's thread. It reads the request, looks at how far
 * the job has got, and lays out what can be done and why. It changes nothing: a person presses the key.
 */
import { INK_NAMES, money } from './catalog.ts';
import { inksNamed } from './reader.ts';
import { AUTO, DECIDED, notice } from './revise.ts';
import type { Message, Order, Stage } from './types.ts';

/** Shades people ask for, and the shop ink that is closest. The first match wins, so longer names lead. */
const SHADES: readonly (readonly [RegExp, string])[] = [
  [/\b(hot|neon|bright|shocking) pink\b|\b(fuchsia|fuschia|magenta)\b/, 'Rose'], [/\b(sky|light|baby|powder) blue\b/, 'Sky'], [/\b(royal|dark|deep) blue\b|\bblue\b/, 'Navy'],
  [/\b(emerald|dark green|bottle green|green)\b/, 'Forest'], [/\b(turquoise|aqua|cyan)\b/, 'Teal'], [/\b(maroon|crimson|scarlet|burgundy)\b/, 'Red'],
  [/\b(mustard|yellow|amber)\b/, 'Gold'], [/\b(beige|ivory|off[- ]white|white)\b/, 'Cream'], [/\b(black|grey|gray|charcoal)\b/, 'Graphite'], [/\b(orange|peach|salmon)\b/, 'Coral'],
];
const PREVIEW = /\b(preview|mock ?-?up|proof|sample|show me|see (it|what))\b/;
const NOT = /\b(no|not|never|don'?t|do not|without)\b|n't\b/;
/** Taking a request back settles it. */
const BACK = /\b(keep|leave it|original|never ?mind|stop|cancel)\b/;
const CHANGE = /\b(make|change|switch|turn|swap|use|want|prefer|instead|can (it|we|you)|could (it|we|you)|please|pls)\b/;

export interface Asked { readonly text: string; readonly at: number; readonly from: string; readonly ink?: string; readonly words?: string; readonly preview: boolean }

export function readRequest(text: string): { readonly ink?: string; readonly words?: string; readonly preview: boolean } | null {
  const words = text.toLowerCase().replace(/’/g, "'");
  const preview = PREVIEW.test(words);
  const shade = SHADES.find(([pattern]) => pattern.test(words));
  const named = INK_NAMES.filter((n) => new RegExp(`\\b${n.toLowerCase()}\\b`).test(words));
  // An ink said by name wins over a shade word beside it: "lime green" is Lime.
  const inks = [...new Set(named.length ? named : shade ? [shade[1]] : inksNamed(text))];
  // A "not", two inks or a choice between them can mean the opposite of the keywords, so no ink is offered.
  const unsure = NOT.test(words) || inks.length > 1 || (/\bor\b/.test(words) && shade !== undefined && shade[1] !== inks[0]);
  if (!preview && !(inks.length && CHANGE.test(words))) return null;
  const ink = unsure ? undefined : inks[0];
  const said = ink && !named.length ? shade?.[0].exec(words)?.[0] : undefined;
  return { preview, ...(ink ? { ink } : {}), ...(said ? { words: said } : {}) };
}

/** The customer's latest request that nobody has decided yet. */
export function openRequest(order: Order, messages: readonly Message[]): Asked | null {
  const thread = messages.filter((m) => m.thread === order.id);
  for (let i = thread.length - 1; i >= 0; i--) {
    const m = thread[i]!;
    if (m.text.startsWith('Decision:') || (m.text.startsWith(AUTO) && m.text.includes(DECIDED))) return null;
    // Other automatic notices answer something else, and say nothing about the ink.
    if (m.text.startsWith(AUTO)) continue;
    if (m.from !== order.customer) continue;
    const read = readRequest(m.text);
    if (!read && BACK.test(m.text.toLowerCase())) return null;
    if (!read) continue;
    // Asking for the ink it already has, with nothing held and nothing to show, leaves no decision.
    if (read.ink === order.ink && !order.hold && !read.preview) return null;
    return { ...read, text: m.text, at: m.at, from: m.from };
  }
  return null;
}

export type Key = 'approve' | 'keep' | 'preview' | 'tell';
export interface Advice { readonly verdict: 'open' | 'locked' | 'checking' | 'unclear'; readonly headline: string; readonly reasons: readonly string[]; readonly options: readonly { readonly key: Key; readonly label: string }[] }
const DONE: Readonly<Partial<Record<Stage, string>>> = { ready: 'is already printed', collected: 'has been handed over', cancelled: 'was cancelled' };

export function advise(order: Order, stage: Stage, asked: Asked, mine: boolean, washes?: { readonly now: number; readonly then: number }): Advice {
  const ink = asked.ink;
  const tell = { key: 'tell', label: 'Tell the customer' } as const;
  const keep = { key: 'keep', label: `Keep ${order.ink}` } as const;
  if (stage === 'printing') {
    if (order.late && !order.late.answer) return { verdict: 'checking', headline: 'The press is checking whether paper has moved', reasons: ['Nothing changes until a person there answers.', 'Nothing new is ordered either way.'], options: [] };
    return { verdict: 'locked', headline: `Finish it in ${order.ink}`, reasons: ['It is on the press.', 'Changing it now would mean a second run, and the job would be printed twice.'], options: [mine ? keep : tell] };
  }
  if (stage !== 'queued') return { verdict: 'locked', headline: `It ${DONE[stage] ?? 'is closed'} in ${order.ink}`, reasons: ['The paper has already moved, so this order cannot change.'], options: [mine ? keep : tell] };
  if (!ink) return { verdict: 'unclear', headline: 'Ask which ink they mean', reasons: [`The shop prints ${INK_NAMES.join(', ')}.`, 'Nothing changes on a guess.'], options: mine ? [keep] : [tell] };
  if (ink === order.ink) return { verdict: 'open', headline: `It is already set to ${ink}`, reasons: ['The preview below is what will print.'], options: mine ? [keep] : [{ key: 'preview', label: 'Send the preview' }] };
  const reasons = [
    ...(asked.words ? [`“${asked.words}” is closest to the shop’s ${ink} ink.`] : []),
    'The press has not started, so this changes the same order. No second one is sent.',
    `The total stays ${money(order.total)} and the due date stays.`,
    ...(washes ? [washes.then > washes.now ? `It adds ${washes.then - washes.now} minutes of washing to today’s plan.` : washes.then < washes.now ? `It saves ${washes.now - washes.then} minutes of washing in today’s plan.` : 'Washing time in today’s plan stays the same.'] : []),
  ];
  return mine
    ? { verdict: 'open', headline: `Change to ${ink} if the preview looks right`, reasons, options: [{ key: 'approve', label: `Approve ${ink}` }, keep] }
    : { verdict: 'open', headline: `Send the ${ink} preview and wait for approval`, reasons, options: [{ key: 'preview', label: 'Send the preview' }] };
}

/** What is written into the thread, so the other side is told. A decision notice closes the request. */
export function noteFor(key: Key, order: Order, ink: string | undefined, stage: Stage): string {
  if (key === 'approve') return notice(DECIDED, `print it in ${ink}.`, 'printing had not started, so the same single order could change. It prints once.');
  if (key === 'keep') return notice(DECIDED, `keep ${order.ink}.`, 'the customer chose to keep the original colour, so nothing changes.');
  if (key === 'preview') return `Preview ready in ${ink ?? order.ink}. Open the order to approve it or keep ${order.ink}. Nothing changes until you answer.`;
  if (!ink && stage === 'queued') return `Which ink would you like? We print ${INK_NAMES.join(', ')}. Nothing has changed.`;
  return notice(DECIDED, `it stays ${order.ink}.`, stage === 'printing'
    ? 'the printer already has this job. Changing it now would mean printing it a second time, so you would get, and pay for, two.'
    : 'the job is already printed or closed, and ink on paper cannot be changed.');
}
