import { nameOf, threadsFor } from './access.ts';
import { stageOf } from './run.ts';
import type { Db, Person } from './types.ts';
import { ordersFor } from './access.ts';

/** One thing that happened and that this person would want to know. */
export interface News { readonly id: string; readonly at: number; readonly who: string; readonly text: string; readonly order?: string; readonly thread?: string; readonly hot: boolean }
const DULL = /^(Order sent|Assigned|Sold at|Artwork changed|Start called off)/;

/** Built from the shop's own records each time, so every open tab sees the same news at the same moment. */
export function newsFor(db: Db, me: Person): readonly News[] {
  const threads = new Set(threadsFor(db, me));
  const label = (id: string) => db.orders.find((o) => o.id === id)?.label ?? 'Shop floor';
  const chats: News[] = db.messages.filter((m) => threads.has(m.thread) && m.from !== me.id && (m.from !== 'latch' || me.role === 'customer'))
    .map((m) => ({ id: m.id, at: m.at, who: nameOf(db, m.from), text: `${m.text}`, thread: m.thread, hot: me.role !== 'customer' && m.from !== 'latch' && db.people.find((p) => p.id === m.from)?.role === 'customer' }));
  // The invoice message already tells a customer the job is done: one event, one notification.
  const billed = new Set(db.messages.flatMap((m) => (m.invoice ? [m.invoice] : [])));
  const steps: News[] = ordersFor(db, me).flatMap((o) => o.notes.filter((n) => !DULL.test(n.text) && !n.text.includes(`by ${me.name}`) && !n.text.startsWith(me.name) && !(me.role === 'customer' && billed.has(o.id) && n.text.startsWith('Printed and checked')))
    .map((n) => ({ id: `${o.id}${n.at}${n.text}`, at: n.at, who: label(o.id), text: n.text, order: o.id, hot: false })));
  const late: News[] = me.role === 'customer' ? [] : ordersFor(db, me).filter((o) => o.late && !o.late.answer && stageOf(o, Date.now()) === 'printing')
    .map((o) => ({ id: `${o.id}late`, at: o.late!.at, who: nameOf(db, o.customer), text: `Wants to change ${o.label}. Has paper moved?`, order: o.id, hot: true }));
  return [...chats, ...steps, ...late].sort((a, b) => b.at - a.at).slice(0, 60);
}
export const unread = (news: readonly News[], me: Person) => news.filter((n) => n.at > (me.prefs.seen ?? 0)).length;
