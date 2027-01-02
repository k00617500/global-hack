/**
 * What the chat may answer from. Each note is built from the same figures and rules the app runs on, and
 * the few that fit a message are sent with it (retrieval), so a model answers from these, not from memory.
 */
import { advise } from './advisory.ts';
import { INK_NAMES, money, PRODUCTS, quote, usual } from './catalog.ts';

export interface Note { readonly title: string; readonly text: string; readonly keys: string }

const FINISHING = ['lamination', 'matte finish', 'folding', 'eyelets', 'rounded corners', 'packaging', 'delivery'];
const finish = (name: string) => {
  const a = advise({ extras: [name] }, 'printing', 100);
  return `${name} ${money(a.cost)}${a.minutes ? ` and ${a.minutes} min` : ''}`;
};
export const NOTES: readonly Note[] = [
  ...PRODUCTS.map((p): Note => {
    const n = usual(p);
    const q = quote(p, n);
    return { title: `${p.name} price`, keys: `${p.name} ${p.id} price cost how much minimum time long quote`, text: `${p.name}: from ${money(p.price)} each plus ${money(p.setup)} setup, at least ${p.min}. ${n} cost ${money(q.total)} and take about ${q.minutes} minutes on the press.` };
  }),
  { title: 'Bulk discounts', keys: 'discount bulk cheaper price many quantity', text: 'Price per piece drops 5% from 50 pieces, 10% from 100, 16% from 250 and 22% from 500. Setup is charged once.' },
  { title: 'Ink colours', keys: 'ink colour color colors shade hex pink blue green red black white', text: `Shop inks: ${INK_NAMES.join(', ')}. The front-page test also takes any #rrggbb colour.` },
  { title: 'Finishing', keys: 'finishing lamination matte gloss fold folding eyelets grommets rounded corners packaging delivery add extra', text: `Finishing is done after the press, so it never causes a reprint, even while printing. Per 100 pieces: ${FINISHING.map(finish).join('; ')}.` },
  { title: 'Changing a waiting job', keys: 'change revise size layout landscape portrait design logo artwork material shape item instead colour waiting queued before', text: 'Before the press starts, a change of ink, size, layout, design, material, shape or item is possible. The old order is cancelled, and one replacement is sent only once the first is proven dead. A person confirms a change in a real order.' },
  { title: 'Changing after printing starts', keys: 'change printing started late press already size layout design logo material item stop reprint', text: 'Once printing has started, the run is never reordered or replaced. Printed pieces cannot change. Finishing can still be added, and extra copies or a changed batch can only be a separate order the customer chooses.' },
  { title: 'Unclear messages', keys: 'unclear maybe not sure question ask confused', text: 'If a message is unclear, Klərvoians asks a question and orders nothing new until it is answered.' },
  { title: 'Proof before a replacement', keys: 'cancel dead proof confirm refused acknowledge silent reply late double twice duplicate', text: 'A replacement needs proof that every earlier order is dead: a confirmed cancel or a rejection. A lookup, an acknowledgement, a refused cancel or silence proves nothing. Shop messages are ordered by the time the shop wrote them, not when they arrive.' },
  { title: 'This demo', keys: 'demo how works test scenario what is klervoians replay run chat', text: 'Klərvoians watches a print order and handles last-minute changes without printing twice. Here you build a test case (item, ink, change, timing, what the press does), run it, and compare with blindly sending again. Nothing here places a real order.' },
];
const words = (text: string) => (text.toLowerCase().match(/[a-z]{3,}/g) ?? []).map((w) => w.replace(/(?:ing|es|ed|s)$/, '').replace(/e$/, ''));
const STOP = new Set(words('the and you for can are how what with this that have will please make does'));
const INDEX = NOTES.map((note) => ({ note, keys: new Set(words(note.keys)), text: new Set(words(note.text)) }));

/** The notes that fit best. A word found in few notes tells more, and a note's own keywords count double. */
export function retrieve(query: string, most = 4): readonly Note[] {
  const asked = [...new Set(words(query))].filter((w) => !STOP.has(w));
  const rare = new Map(asked.map((w) => [w, Math.log(1 + INDEX.length / (1 + INDEX.filter((d) => d.keys.has(w) || d.text.has(w)).length))]));
  return INDEX.map((d) => ({ note: d.note, score: asked.reduce((s, w) => s + rare.get(w)! * (d.keys.has(w) ? 2 : d.text.has(w) ? 1 : 0), 0) }))
    .filter((d) => d.score > 0).sort((a, b) => b.score - a.score).slice(0, most).map((d) => d.note);
}
