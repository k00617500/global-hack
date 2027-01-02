/**
 * The chat's agent step. The model may ask for one lookup, the app runs it from its own rules, and the model
 * answers with the result. Every tool only reads or simulates: none can place, cancel or change an order.
 */
import type { Fixture } from '../engine/operation.ts';
import { advise } from './advisory.ts';
import { basicOf, fit, INK_NAMES, money, quote, usual } from './catalog.ts';
import { askGuide } from './ask.ts';
import type { Guided, Tool } from './guide.ts';
import { retrieve } from './knowledge.ts';
import { readRevision } from './revise.ts';
import { batches, custom } from './scenario.ts';

export interface Case { readonly product: string; readonly ink: string; readonly revision: string; readonly at: number; readonly press: Fixture; readonly quantity: number; readonly given?: boolean }
export interface Turn { readonly reply: string; readonly told: Guided['told']; readonly used: readonly string[] }

export function runTool(tool: Tool, now: Case, presses: Readonly<Record<string, string>>): { readonly label: string; readonly result: string } {
  const item = basicOf(tool.product ?? now.product);
  // The visitor's count belongs to their item: another item is priced at its own usual run.
  const asked = tool.quantity ?? (item.id === basicOf(now.product).id ? now.quantity : usual(item));
  if (tool.use === 'price') {
    const count = fit(item, asked);
    const q = quote(item, count);
    return { label: 'price calculator', result: `${count} ${item.name.toLowerCase()}: ${money(q.total)} in all, ${money(q.unit)} each plus ${money(q.setup)} setup, about ${q.minutes} minutes on the press.${count === asked ? '' : ` The shop cannot run ${asked}, so this is for ${count}.`}` };
  }
  if (tool.use === 'finishing') {
    const extras = readRevision(`add ${tool.change ?? now.revision}`)?.extras ?? [];
    const a = advise({ extras }, 'printing', asked);
    return { label: 'finishing estimate', result: a.after.length ? `${a.after.join(', ')} on ${asked} pieces: about ${money(a.cost)} and ${a.minutes} minutes, added after the press with no reprint.` : 'No finishing I know was named.' };
  }
  const press = (tool.press && tool.press in presses ? tool.press : now.press) as Fixture;
  const change = tool.change ?? now.revision;
  const ink = INK_NAMES.includes(now.ink) || now.ink.startsWith('#') ? now.ink : 'Teal';
  const s = custom({ product: item.name, quantity: asked, ink, revision: change, at: now.at, press });
  const [mine, blind] = s.lanes;
  return { label: 'press simulation', result: `“${change}” reads as ${s.reading}. When the press outcome is “${presses[press] ?? press}”, Klərvoians prints ${batches(mine!.run)} batch(es) and blind retry prints ${batches(blind!.run)}. ${mine!.run.frames.at(-1)!.decision.reason}` };
}

const countIn = (said: string) => Number(/\b\d{1,5}\b/.exec(said.replace(/(\d),(?=\d{3}\b)/g, '$1'))?.[0]) || undefined;

/** The names people use for what the shop sells, found anywhere in a sentence. */
const SAID: readonly (readonly [RegExp, string])[] = [
  [/\bposters?\b/i, 'poster'], [/\b(t[- ]?shirts?|shirts?|tees?)\b/i, 'tee'], [/\b(totes?( bags?)?)\b/i, 'tote'], [/\bmugs?\b/i, 'mug'],
  [/\bsticker( sheet)?s?\b/i, 'sticker'], [/\b(business )?cards?\b/i, 'cards'], [/\bbanners?\b/i, 'banner'], [/\b(gift ?)?box(es)?\b/i, 'box'],
];
/** "How much for 100?" names nothing, so it is about the visitor's own item. */
const BARE = /^\W*(so |and )?(how much|what(['’]?s| is| would be)? the (price|cost))( (is|are|would|for|of|it|that|this|they|them|be|cost|\d+))*\W*$/i;
function priceFor(said: string, now: Case, presses: Readonly<Record<string, string>>) {
  if (!/\b(how much|price|cost|quote)\b/i.test(said) || /\b(laminat\w*|matte|gloss|fold\w*|eyelets?|packag\w*|deliver\w*|shipping)\b/i.test(said)) return undefined;
  const product = SAID.find(([pattern]) => pattern.test(said))?.[1];
  if (!product && !BARE.test(said)) return undefined;
  const count = countIn(said);
  return runTool({ use: 'price', ...(product ? { product } : {}), ...(count ? { quantity: count } : {}) }, now, presses);
}

/** One message: fetch the notes that fit, ask, run a tool if asked for, and ask once more with its result. */
export async function converse(said: string, facts: string, now: Case, presses: Readonly<Record<string, string>>, ask: typeof askGuide = askGuide): Promise<Turn | undefined> {
  const notes = retrieve(`${said} ${basicOf(now.product).name}`);
  // A price is never left to the model's arithmetic: the shop's figure is worked out first and sent along.
  const priced = priceFor(said, now, presses);
  const known = [facts, ...(priced ? [`Tool result: ${priced.result} Use these figures exactly and never calculate a price yourself.`] : []), ...notes.map((n) => `Knowledge: ${n.text}`)].join('\n').slice(0, 5200);
  const ids = Object.keys(presses);
  const first = await ask(said, known, ids);
  if (!first) return undefined;
  // Once the order is known, a late change ("make it 160", "totes instead") must not rewrite it.
  const { product: _p, quantity: _q, ...kept } = first.told;
  const told: Guided['told'] = now.given && first.told.revision !== undefined ? kept : first.told;
  const used = [...(priced ? [priced.label] : []), ...retrieve(said, 2).map((n) => n.title)];
  if (!first.tool) return { reply: first.reply || priced?.result || '', told, used };
  // The tool runs on the case as this very message leaves it.
  const after = { ...now, quantity: told.product ? usual(basicOf(told.product)) : now.quantity, ...told, press: (told.press as Fixture | undefined) ?? now.press };
  const done = runTool(first.tool, after, presses);
  // The same figure the model was already given needs no second question.
  if (done.result === priced?.result && first.reply) return { reply: first.reply, told, used };
  // A second question that fails still leaves the figure, which is the app's own.
  const second = await ask(said, `${known}\nTool result: ${done.result}\nAnswer from this result now and ask for no tool.`.slice(0, 6000), ids).catch(() => undefined);
  return { reply: second?.reply || done.result, told, used: [done.label, ...used] };
}
