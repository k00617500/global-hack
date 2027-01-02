import { contactOf } from './contact.ts';
import { LANGUAGES } from './languages.ts';
import { insight, sum, todays } from '../analytics/insight.ts';
import { chanceStarted } from '../analytics/survival.ts';
import { ordersFor, when } from './access.ts';
import { explain } from './explain.ts';
import { fit, INK_NAMES, money, onSale, productOf, quote, STAGE_NAMES, usual } from './catalog.ts';
import { alertsFor, pressPlan, stockPlans } from './plan.ts';
import { frameOf, runOf, stageOf } from './run.ts';
import type { Db, Order, Person } from './types.ts';

export type View = 'home' | 'new' | 'orders' | 'order' | 'messages' | 'till' | 'products' | 'stock' | 'plan' | 'team' | 'progress' | 'inbox' | 'flow' | 'decide' | 'learning' | 'research' | 'settings' | 'latch';
export interface Step { readonly label: string; readonly view: View; readonly arg?: string }
export interface Reply { readonly text: string; readonly from: string; readonly steps: readonly Step[] }

function orderFacts(o: Order, now: number): string {
  const run = runOf(o, now);
  const head = `${o.id} "${o.label}": ${o.quantity} ${productOf(o.product).name}, ${o.ink}, ${STAGE_NAMES[stageOf(o, now)]}, due ${when(o.due, now)}, ${money(o.total)}`;
  if (!run || o.stage !== 'live') return head;
  const f = frameOf(run);
  return `${head}. Klərvoians: ${f.decision.reason} Attempts: ${f.jobs.map((j) => `${j.artwork} ${j.state}`).join(', ')}. Customer wants: ${f.intent.goal} ${f.intent.preferred}. ${Math.max(0, run.config.duration - run.now)} s left for changes.`;
}
/** What a model may see: this person's own records and, for the team, shop totals. Job titles are included; people's names and PINs are not. */
export function facts(db: Db, me: Person, now: number): string {
  const language = contactOf(me)?.language;
  const lines = [`Role: ${me.role}`, ...(language && language !== 'English' && LANGUAGES.includes(language) ? [`Answer in: ${language}`] : []), ...ordersFor(db, me).slice(0, 14).map((o) => orderFacts(o, now))];
  if (me.role === 'customer') lines.push(`Products: ${onSale().map((p) => `${p.name} from ${money(p.price)}`).join(', ')}`, `Inks: ${INK_NAMES.join(', ')}`, 'Any other item can be ordered as a custom item: New order, then Something else. Its price is an estimate from $5.00 a piece.');
  else {
    const data = insight(now);
    lines.push(`Stock: ${stockPlans(db, now).map((s) => `${s.name} ${s.on} ${s.unit}, ${Math.floor(s.daysLeft)} days, reorder at ${s.reorderAt}`).join('; ')}`);
    if (me.role === 'shop') lines.push(`Last 7 days ${money(sum(data.days.slice(-7).map((d) => d.revenue)), false)}; next 7 forecast ${money(sum(data.forecast?.next.slice(0, 7).map((d) => d.mean) ?? []), false)}; on time ${Math.round(data.onTime * 100)}%; best sellers ${data.mix.slice(0, 3).map((m) => productOf(m.id).name).join(', ')}`);
    const p = pressPlan(db, me, now);
    lines.push(`Press plan: ${p.smart.slots.map((s) => s.id).join(', ') || 'empty'}. Washes ${p.smart.wash} min against ${p.fifo.wash} in arrival order.`);
  }
  return lines.join('\n').slice(0, 5800);
}
const has = (q: string, words: RegExp) => words.test(q);

/** Lookups have exact answers, so they never need a model. */
export function lookup(question: string, db: Db, me: Person, now: number): Reply | undefined {
  const q = question.toLowerCase();
  const mine = ordersFor(db, me);
  const reply = (text: string, ...steps: Step[]): Reply => ({ text, steps, from: 'Your records' });
  const named = mine.find((o) => q.includes(o.id.toLowerCase()) || q.includes(o.id.slice(3))) ?? mine.find((o) => q.includes(o.label.toLowerCase()));
  const deep = has(q, /\b(why|how come|compare|explain|suggest|write|draft|better|idea)\b/) || (has(q, /\bshould\b/) && !has(q, /reorder|restock|first|next/));
  if (deep) return undefined;
  if (named && has(q, /where|status|ready|start|when|print|stage|track|happen/)) {
    const run = runOf(named, now);
    if (named.stage === 'live' && run) {
      const f = frameOf(run);
      return reply(`${f.decision.reason}`, { label: 'Open the order', view: 'order', arg: named.id });
    }
    return reply(`${named.label} is ${STAGE_NAMES[stageOf(named, now)].toLowerCase()}, due ${when(named.due, now)}.`, { label: 'Open the order', view: 'order', arg: named.id });
  }
  const team = me.role !== 'customer';
  if (!(team && has(q, /print|press|plan|queue|stock|reorder|material/)) && has(q, /\b(urgent|attention|alert|late|overdue|today|first|next)\b/) && !has(q, /week|month|forecast/)) {
    const list = alertsFor(db, me, now).slice(0, 3);
    return reply(list.length ? list.map((a) => a.text).join('. ') + '.' : 'Nothing needs you right now.', ...(list[0]?.order ? [{ label: 'Open the first one', view: 'order' as const, arg: list[0].order }] : []));
  }
  if (has(q, /where|my order|orders|status/) && me.role === 'customer') {
    const open = mine.filter((o) => !['collected', 'cancelled'].includes(stageOf(o, now)));
    return reply(open.length ? open.map((o) => `${o.label}: ${STAGE_NAMES[stageOf(o, now)].toLowerCase()}`).join('. ') + '.' : 'You have no open orders.', { label: 'See orders', view: 'orders' });
  }
  if (team && has(q, /stock|reorder|restock|inventory|material|run out|\blow\b/)) {
    const low = stockPlans(db, now).filter((s) => s.status === 'low');
    return reply(low.length ? low.map((s) => `${s.name}: ${s.on} ${s.unit} left, about ${Math.floor(s.daysLeft)} days. Buy ${s.buy}`).join('. ') + '.' : 'Every material is above its reorder point.', { label: 'Open stock', view: 'stock' });
  }
  if (team && has(q, /schedule|queue|plan|press|print|wash/)) {
    const p = pressPlan(db, me, now);
    const saved = p.fifo.wash - p.smart.wash;
    // Said with what each job is, so nobody has to ask what those numbers are.
    const job = (id: string) => { const o = db.orders.find((x) => x.id === id); return o ? `${id} (${o.quantity} × ${productOf(o.product).name.toLowerCase()}, ${o.ink})` : id; };
    return reply(p.smart.slots.length ? `Start with ${job(p.smart.slots[0]!.id)}, then ${p.smart.slots.slice(1, 3).map((s) => job(s.id)).join(' and ') || 'you are done'}. ${saved > 0 ? `This order saves ${saved} minutes of washing.` : ''}`.trim() : 'The queue is empty.', { label: 'Open the plan', view: 'plan' });
  }
  if (me.role === 'shop' && has(q, /sales|revenue|money|forecast|week|sold/)) {
    const data = insight(now);
    const f = data.forecast;
    return reply(`The last 7 days brought ${money(sum(data.days.slice(-7).map((d) => d.revenue)), false)}, and today is at ${money(todays(db.orders, now).revenue, false)}.${f ? ` The next 7 look like ${money(sum(f.next.slice(0, 7).map((d) => d.mean)), false)}, with a typical miss of ${Math.round(f.error * 100)}% a day.` : ''}`, { label: 'Open the dashboard', view: 'home' });
  }
  const product = onSale().find((p) => q.includes(p.name.toLowerCase()) || q.includes(p.id));
  const count = Number(q.match(/\b\d{1,5}\b/)?.[0]);
  if (product && has(q, /price|cost|much|quote/)) {
    const n = fit(product, count || usual(product));
    const c = quote(product, n);
    return reply(`${n} ${product.name.toLowerCase()}${n === 1 ? '' : 's'} come to ${money(c.total)}, setup included${c.off ? `, with ${Math.round(c.off * 100)}% off for volume` : ''}.`, ...(me.role === 'customer' ? [{ label: 'Start this order', view: 'new' as const, arg: `${product.id}*${n}` }] : []));
  }
  return undefined;
}
/** The best a device can do alone when no model is available. */
export function fallback(db: Db, me: Person, now: number, question = '', failure = ''): Reply {
  const known = explain(question, db, me, now);
  if (known) return { from: 'Klərvoians', steps: [], text: known };
  const why = me.prefs.ai ? 'I can’t reach a model right now' : 'You keep answers on this device';
  const can = `I can look up your orders and prices${me.role === 'customer' ? '' : ', stock and the press plan'}.`;
  // A failure already says what went wrong, so it is not said twice.
  return { from: 'Your records', steps: [], text: failure ? `${failure} Meanwhile ${can}` : `${why}, so I can’t answer that one. ${can}` };
}
export function chance(order: Order, now: number): number | undefined {
  const run = runOf(order, now);
  return run && stageOf(order, now) === 'live' ? chanceStarted(insight(now).curve, run.now) : undefined;
}
/** Questions worth asking right now: they follow the person's role and what is open in front of them. */
export function starters(db: Db, me: Person, now: number): readonly string[] {
  const open = ordersFor(db, me).filter((o) => !['collected', 'cancelled'].includes(stageOf(o, now)));
  const held = open.find((o) => o.hold);
  const ready = open.find((o) => stageOf(o, now) === 'ready');
  const low = me.role !== 'customer' && stockPlans(db, now).some((s) => s.status === 'low');
  const out: (string | false | undefined)[] = me.role === 'customer' ? [
    held && `Where is “${held.label}”?`,
    ready && `Is “${ready.label}” ready to collect?`,
    open.length ? 'Where are my orders?' : 'Suggest inks for a winter market',
    'How much are 125 stickers?',
    open.some((o) => o.stage === 'live') && 'Why won’t you just send a second order?',
    'Suggest inks for a winter market',
  ] : me.role === 'shop' ? [
    alertsFor(db, me, now).length > 0 && 'What needs attention today?',
    held && `Where is “${held.label}”?`,
    low && 'Which stock should I reorder?',
    open.some((o) => o.stage === 'queued') && 'Why is the press plan in this order?',
    'How do sales look this week?',
  ] : [
    open.some((o) => o.stage === 'queued') && 'What should I print first?',
    held && `Where is “${held.label}”?`,
    low && 'Which material is low?',
    'Draft a handover note for the next shift',
    'Why group jobs by ink?',
  ];
  return [...new Set(out.filter((q): q is string => Boolean(q)))].slice(0, 4);
}
