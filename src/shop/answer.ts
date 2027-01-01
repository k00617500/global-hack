import { nameOf, when } from './access.ts';
import { INK_NAMES, money, productOf, SHOP } from './catalog.ts';
import { nextAuto, pressPlan } from './plan.ts';
import { frameOf, inkNow, runOf, stageOf } from './run.ts';
import type { Db, Order } from './types.ts';

/**
 * Questions a customer may ask in an order's chat, answered at once from that order's own record.
 * Each line is filled in from a stored fact. What the shop has not recorded is never guessed: Klərvoians says so
 * and names the person who can tell.
 */
type Topic = 'state' | 'when' | 'price' | 'ink' | 'amount' | 'where' | 'who' | 'inks' | 'deliver' | 'hours' | 'proof';
const TOPICS: readonly (readonly [Topic, RegExp])[] = [
  ['inks', /\b(what|which) (other )?(inks?|colou?rs?) (do you|are|can)|anong (mga )?kulay|qu[eé] colores/],
  ['deliver', /\b(deliver|delivery|ship|shipping|courier|envios?|env[ií]os?|livr|liefer|ipadala|i-deliver)/],
  ['hours', /\b(open(ing)? (hours|until|at)|what time do you|when do you (open|close)|anong oras|qu[eé] hora|quelle heure)/],
  ['when', /\b(when|how long|eta|ready by|be ready|be done|finish(ed)?|kailan|kelan|cu[aá]ndo|quand|wann|quando|kapan|bila)\b|いつ|언제|什么时候|कब|متى/],
  ['price', /\b(how much|price|cost|total|paid|pay|invoice|magkano|cu[aá]nto|combien|kostet|quanto|berapa)\b|いくら|얼마|多少钱|कितने|كم/],
  ['who', /\b(who|whom|sino|qui[eé]n)\b/],
  ['proof', /\b(twice|double|two (batches|orders)|second order|dalawang beses)\b/],
  ['where', /\b(where|address|pick ?up|collect|saan|d[oó]nde|o[uù] [eê]tes|wo seid|dove)\b/],
  ['amount', /\b(how many|quantity|pieces|ilan|cu[aá]ntos)\b/],
  ['ink', /\b(what|which) (ink|colou?r)\b|anong kulay/],
  ['state', /\b(status|update|progress|printed|printing|started|queue|news|where is my|how is it|is it (done|ready)|tapos na|lista|fertig)\b/],
];
const ASKS = /\?|？|؟|^\s*((?:when|how|what|who|where|which|is|are|do|does|did|can i|any|may)\b|kailan|magkano|saan|sino|ano|cu[aá]n|d[oó]nde|qu)/i;
export const topicOf = (text: string): Topic | undefined => { const words = text.toLowerCase().replace(/’/g, "'"); return ASKS.test(words) ? TOPICS.find(([, r]) => r.test(words))?.[0] : undefined; };
export const isQuestion = (text: string) => ASKS.test(text.trim());

/** The person who can say what the record cannot. */
const keeper = (db: Db, o: Order) => (o.staff ? nameOf(db, o.staff) : db.people.find((p) => p.role === 'shop')?.name ?? 'the shop');
export function answer(db: Db, o: Order, text: string, now: number): string | undefined {
  const topic = topicOf(text);
  const stage = stageOf(o, now);
  const ink = inkNow(o, now);
  if (!topic) return isQuestion(text) ? `That is not in this order’s record, so I will not guess. ${keeper(db, o)} has your question.` : undefined;
  const line = (): string => {
    const run = runOf(o, now);
    if (o.stage === 'live' && run && stage === 'live') return `${frameOf(run).decision.reason} ${run.config.duration > run.now ? `You can change it for ${run.config.duration - run.now} more seconds.` : 'Changes are closed.'}`;
    if (o.hold) return `It is paused${o.hold === 'question' ? ' until you answer my question' : ''}. Nothing prints while it is.`;
    if (stage === 'queued') {
      const next = nextAuto(db, now);
      if (next?.order.id === o.id) return `It is next. The press starts it in about ${next.inSeconds} seconds.`;
      const place = pressPlan(db, { id: '', role: 'shop' }, now).smart.slots.findIndex((s) => s.id === o.id);
      return place >= 0 ? `It is number ${place + 1} in the press queue and has not started.` : 'It is waiting, and the press has not started it.';
    }
    return { live: '', printing: `It is on the press now, in ${ink}.`, ready: 'It is printed, checked and ready to collect.', collected: 'It has been collected.', cancelled: 'It was cancelled before it printed.' }[stage];
  };
  switch (topic) {
    case 'state': return line();
    case 'when': return ['ready', 'collected', 'cancelled'].includes(stage) ? line() : `${line()} It is due ${when(o.due, now)}. I do not have a finish time beyond that.`;
    case 'price': return `${o.quantity} come to ${money(o.total)}. ${o.paid ? 'The record shows it as paid (simulated).' : 'It is due when you collect.'}`;
    case 'ink': return `${stage === 'queued' || stage === 'live' ? 'It is set to print' : 'It is'} in ${ink}.`;
    case 'amount': return `${o.quantity} ${productOf(o.product).name.toLowerCase()}, one batch.`;
    case 'inks': return `We print in ${INK_NAMES.join(', ')}.`;
    case 'who': return o.staff ? `${nameOf(db, o.staff)} is printing it.` : `Nobody is assigned yet. ${keeper(db, o)} can tell you.`;
    case 'proof': return 'One batch is on record for this order. A second one is sent only after the press confirms the first will not print.';
    case 'where': { const shop = db.shop ?? SHOP; return shop.address ? `Collect it at ${shop.name}, ${shop.address}.` : `${shop.name} has not added its address yet. ${keeper(db, o)} has your question.`; }
    case 'deliver': return `There is no delivery on this order’s record, so I cannot promise one. ${keeper(db, o)} has your question.`;
    case 'hours': return `Opening hours are not in the record. ${keeper(db, o)} has your question.`;
  }
}
